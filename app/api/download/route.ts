import JSZip from "jszip";
import { z } from "zod";
import { control, authenticate, failure } from "@/lib/server";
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
      .select("sku")
      .eq("id", job.product_id)
      .single();
    if (productError || !product) throw new Error("Product not found");
    const { data: images, error: imagesError } = await db
      .from("product_images")
      .select("*")
      .eq("job_id", jobId)
      .order("name");
    if (imagesError || !images?.length) throw new Error("No images available");
    const sku =
      product.sku.replace(/[^a-zA-Z0-9_-]/g, "_") ||
      `producto-${job.product_id.slice(0, 8)}`;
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
      const name = `${sku}-publicacion-${String(part).padStart(2, "0")}.zip`;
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
      zip.file(`${sku}/${image.name}`, await data.arrayBuffer());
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
