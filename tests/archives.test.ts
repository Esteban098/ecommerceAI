import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {
  archivePaths,
  createArchiveParts,
  safeArchiveName,
} from "../lib/archives.ts";
import { bulkDownloadSchema } from "../lib/contracts.ts";

test("bulk ZIP preserves product and publication folders, even for matching titles and filenames", async () => {
  const products = [
    { id: "product-1", title: "Óptica / derecha" },
    { id: "product-2", title: "Óptica / derecha" },
  ];
  const jobs = [
    { id: "job-1", product_id: "product-1", created_at: "2026-12-08" },
    { id: "job-2", product_id: "product-1", created_at: "2026-12-08" },
    { id: "job-3", product_id: "product-2", created_at: "2026-12-08" },
  ];
  const images = jobs.flatMap((job) =>
    [0, 1].map((i) => ({
      id: `${job.id}-${i}`,
      job_id: job.id,
      name: "../foto.png",
      path: `${job.id}-${i}`,
    })),
  );
  const plan = archivePaths(products, jobs, images);
  assert.equal(new Set(plan.map((item) => item.archivePath)).size, 6);
  assert.ok(
    plan.some((item) =>
      item.archivePath.startsWith("Óptica - derecha (product-2)/"),
    ),
  );
  assert.ok(
    plan.every(
      (item) =>
        !item.archivePath
          .split("/")
          .some((part) => part === ".." || part === ""),
    ),
  );
  const payload = new TextEncoder().encode("example image");
  const parts: Array<Uint8Array> = [];
  await createArchiveParts(
    plan.map((item) => ({ path: item.archivePath, url: "unused" })),
    async () => payload,
    (part) => {
      parts.push(part.bytes);
    },
  );
  assert.equal(parts.length, 1);
  const zip = await JSZip.loadAsync(parts[0]);
  const files = Object.values(zip.files).filter((file) => !file.dir);
  assert.equal(files.length, 6);
  for (const file of files)
    assert.equal(await file.async("string"), "example image");
});
test("large bulk exports are split without losing or overwriting files; missing images fail visibly", async () => {
  const entries = [1, 2, 3].map((i) => ({
    path: `Producto/publicacion/foto-${i}.png`,
    url: String(i),
  }));
  const parts: Array<{ bytes: Uint8Array; name: string }> = [];
  await createArchiveParts(
    entries,
    async () => new Uint8Array([1, 2, 3]),
    (part) => {
      parts.push(part);
    },
    () => {},
    5,
  );
  assert.equal(parts.length, 3);
  assert.equal(new Set(parts.map((part) => part.name)).size, 3);
  let total = 0;
  for (const part of parts) {
    const zip = await JSZip.loadAsync(part.bytes);
    total += Object.values(zip.files).filter((file) => !file.dir).length;
  }
  assert.equal(total, 3);
  await assert.rejects(
    createArchiveParts(
      entries,
      async () => {
        throw new Error("missing image");
      },
      () => {},
    ),
    /missing image/,
  );
  await assert.rejects(
    createArchiveParts(
      [],
      async () => new Uint8Array(),
      () => {},
    ),
    /No hay imágenes/,
  );
});
test("download selections are bounded UUIDs, deduplicated, and archive names are portable", () => {
  const id = "9e66d478-a9c3-4cbc-a450-e042a2dc0322";
  assert.deepEqual(bulkDownloadSchema.parse({ jobIds: [id, id] }), {
    jobIds: [id],
  });
  for (const jobIds of [[], ["not-a-job"], Array(101).fill(id)])
    assert.equal(bulkDownloadSchema.safeParse({ jobIds }).success, false);
  assert.ok(!/[\\/]/.test(safeArchiveName("..\\..//")));
  assert.notEqual(safeArchiveName("..\\..//"), "..");
  assert.equal(safeArchiveName("CON"), "producto");
  assert.equal(safeArchiveName(".."), "producto");
});
