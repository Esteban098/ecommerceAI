import JSZip from "jszip";
import { z } from "zod";
import { control, authenticate, failure, assertOrigin } from "@/lib/server";
import { bulkDownloadSchema } from "@/lib/contracts";
import { archivePaths, safeArchiveName } from "@/lib/archives";
export const runtime = "nodejs";
export const maxDuration = 60;
const partLimit = 32 * 1024 * 1024;
export async function GET(request: Request) {
  try {
    const { db } = await authenticate(request);
    const jobId = z
      .uuid()
      .parse(new URL(request.url).searchParams.get("jobId"));
    const { data: job, error } = await db
      .from("generation_jobs")
      .select("id,owner_id,product_id,status")
      .eq("id", jobId)
      .in("status", ["completed", "failed"])
      .single();
    if (error || !job) throw new Error("Publication not found");
    const { data: product, error: productError } = await db
      .from("products")
      .select("sku,title")
      .eq("id", job.product_id)
      .single();
    if (productError || !product) throw new Error("Product not found");
    const { data: images, error: imagesError } = await db
      .from("product_images")
      .select("*")
      .eq("job_id", jobId)
      .order("name");
    if (imagesError || !images?.length) throw new Error("No images available");
    const productFolder = safeArchiveName(
      product.title,
      `producto-${job.product_id.slice(0, 8)}`,
    );
    const downloads: Array<{ url: string; name: string }> = [];
    let zip = new JSZip(),
      size = 0,
      files = 0;
    async function savePart() {
      if (!files) return;
      const part = downloads.length + 1;
      const authorization = await control(request, {
        action: "export",
        jobId,
        part,
      });
      if (!authorization.ok) throw new Error("Export not authorized");
      const { path, token } = await authorization.json();
      const bytes = await zip.generateAsync({ type: "uint8array" });
      const storage = db.storage.from("product-exports");
      const { error: uploadError } = await storage.uploadToSignedUrl(
        path,
        token,
        bytes,
        { contentType: "application/zip" },
      );
      if (uploadError) throw uploadError;
      const name = `${productFolder}-publicacion-${String(part).padStart(2, "0")}.zip`;
      const { data, error } = await storage.createSignedUrl(path, 300, {
        download: name,
      });
      if (error) throw error;
      downloads.push({ url: data.signedUrl, name });
      zip = new JSZip();
      size = 0;
      files = 0;
    }
    for (const image of images) {
      const { data, error } = await db.storage
        .from("product-images")
        .download(image.path);
      if (error || !data) throw new Error("Download failed");
      if (size + data.size > partLimit && files) await savePart();
      zip.file(
        `${productFolder}/${safeArchiveName(image.name, "imagen.png")}`,
        await data.arrayBuffer(),
      );
      size += data.size;
      files++;
    }
    await savePart();
    return Response.json(
      { url: downloads[0].url, downloads },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}

// The browser builds bounded ZIPs from authorized signed URLs. Large selections do not
// travel back through a Vercel function as a single binary response.
export async function POST(request: Request) {
  try {
    assertOrigin(request);
    const { db, user } = await authenticate(request);
    const { jobIds } = bulkDownloadSchema.parse(await request.json());
    const { data: jobs, error: jobError } = await db
      .from("generation_jobs")
      .select("id,product_id,created_at")
      .eq("owner_id", user.id)
      .in("id", jobIds)
      .in("status", ["completed", "failed"])
      .order("created_at");
    if (jobError || jobs?.length !== jobIds.length)
      throw new Error("Publicaciones no disponibles");
    const productIds = [...new Set(jobs.map((job) => job.product_id))];
    const { data: products, error: productError } = await db
      .from("products")
      .select("id,title")
      .eq("owner_id", user.id)
      .eq("deleting", false)
      .in("id", productIds)
      .order("id");
    if (productError || products?.length !== productIds.length)
      throw new Error("Productos no disponibles");
    const images: Array<{
      id: string;
      job_id: string;
      name: string;
      path: string;
    }> = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db
        .from("product_images")
        .select("id,job_id,name,path")
        .eq("owner_id", user.id)
        .eq("kind", "generated")
        .in("job_id", jobIds)
        .order("id")
        .range(offset, offset + 999);
      if (error) throw error;
      images.push(...(data || []));
      if (images.length > 10000)
        throw new Error("Demasiadas imágenes para una descarga");
      if (!data || data.length < 1000) break;
    }
    if (jobIds.some((id) => !images.some((image) => image.job_id === id)))
      throw new Error("Una publicación ya no tiene imágenes");
    const plan = archivePaths(products, jobs, images);
    const files: Array<{ path: string; url: string }> = [];
    for (let offset = 0; offset < plan.length; offset += 500) {
      const batch = plan.slice(offset, offset + 500);
      const { data, error } = await db.storage
        .from("product-images")
        .createSignedUrls(
          batch.map((item) => item.image.path),
          3600,
        );
      if (
        error ||
        data?.length !== batch.length ||
        data.some((file) => !file.signedUrl || file.error)
      )
        throw new Error("No se pudieron autorizar las imágenes");
      data.forEach((file, i) => {
        if (!file.signedUrl) throw new Error("Imagen no disponible");
        files.push({ path: batch[i].archivePath, url: file.signedUrl });
      });
    }
    return Response.json(
      { files, publications: jobs.length },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
