import JSZip from "jszip";

export type ArchiveEntry = { path: string; url: string };
type Publication = { id: string; product_id: string; created_at: string };
type Product = { id: string; title: string };
type Image = { id: string; job_id: string; name: string; path: string };
export function safeArchiveName(value: string, fallback = "producto") {
  const name = value
    .normalize("NFC")
    .replace(/[\\/<>:"|?*\u0000-\u001f\u007f]/g, "-")
    .replace(/^[. ]+|[. ]+$/g, "")
    .slice(0, 120)
    .replace(/[. ]+$/g, "");
  return !name || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
    ? fallback
    : name;
}
export function archivePaths(
  products: Product[],
  jobs: Publication[],
  images: Image[],
) {
  const folders = new Map<string, string>(),
    used = new Set<string>();
  for (const product of products) {
    const base = safeArchiveName(product.title);
    let folder = base;
    if (used.has(folder.toLowerCase())) folder = `${base} (${product.id})`;
    folders.set(product.id, folder);
    used.add(folder.toLowerCase());
  }
  const byJob = new Map(jobs.map((job) => [job.id, job]));
  const paths = new Set<string>();
  return images.map((image) => {
    const job = byJob.get(image.job_id);
    const folder = job && folders.get(job.product_id);
    if (!job || !folder) throw new Error("Publicación sin producto autorizado");
    const date = /^\d{4}-\d{2}-\d{2}/.exec(job.created_at)?.[0] || "sin-fecha";
    const publication = `publicacion-${date}-${job.id}`;
    const base = safeArchiveName(image.name, "imagen.png");
    let file = base;
    let path = `${folder}/${publication}/${file}`;
    if (paths.has(path.toLowerCase())) {
      file = `${image.id}-${base}`;
      path = `${folder}/${publication}/${file}`;
    }
    if (paths.has(path.toLowerCase()))
      throw new Error("Nombre de archivo duplicado");
    paths.add(path.toLowerCase());
    return { image, archivePath: path };
  });
}
// Process one file at a time and emit bounded ZIP parts instead of holding a full export in memory.
export async function createArchiveParts(
  entries: ArchiveEntry[],
  read: (entry: ArchiveEntry) => Promise<Uint8Array>,
  emit: (part: { bytes: Uint8Array; name: string }) => Promise<void> | void,
  progress: (done: number, total: number) => void = () => {},
  partLimit = 32 * 1024 * 1024,
) {
  if (!entries.length) throw new Error("No hay imágenes para descargar");
  let zip = new JSZip(),
    size = 0,
    count = 0,
    part = 0;
  async function flush() {
    if (!count) return;
    const bytes = await zip.generateAsync({
      type: "uint8array",
      compression: "STORE",
      streamFiles: true,
    });
    await emit({
      bytes,
      name: `publicaciones-IA-${String(++part).padStart(2, "0")}.zip`,
    });
    zip = new JSZip();
    size = 0;
    count = 0;
  }
  for (let i = 0; i < entries.length; i++) {
    const bytes = await read(entries[i]);
    if (!bytes.length || bytes.length > 8 * 1024 * 1024)
      throw new Error("La imagen está vacía o supera los 8 MB");
    if (count && size + bytes.length > partLimit) await flush();
    zip.file(entries[i].path, bytes);
    size += bytes.length;
    count++;
    progress(i + 1, entries.length);
  }
  await flush();
}
