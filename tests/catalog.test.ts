import test from "node:test";
import assert from "node:assert/strict";
import { processedProductIds, categoryLabel } from "../lib/catalog.ts";
test("processed products include generated partial results and completed history, not failed attempts", () => {
  const products = [
    { id: "partial", product_images: [{ kind: "generated" }] },
    { id: "new", product_images: [{ kind: "original" }] },
    { id: "history", product_images: [] },
    { id: "failed", product_images: [] },
  ];
  const jobs = [
    { product_id: "history", status: "completed" },
    { product_id: "history", status: "processing" },
    { product_id: "failed", status: "failed" },
  ];
  assert.deepEqual([...processedProductIds(products, jobs)].sort(), [
    "history",
    "partial",
  ]);
  assert.equal(categoryLabel(""), "Sin categoría");
  assert.equal(categoryLabel("Accesorios"), "Accesorios");
});
