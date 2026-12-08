import test from "node:test";
import assert from "node:assert/strict";
import {
  productSchema,
  generationSchema,
  callbackSchema,
} from "../lib/contracts.ts";
const product = {
  sku: "OP101629",
  code: "",
  title: "Óptica derecha",
  description: "Producto",
  notes: "",
  stock: 5,
  category: "opticas",
};
test("stock must be a nonnegative integer; SKU and category are optional", () => {
  assert.ok(productSchema.safeParse(product).success);
  for (const stock of [-1, 1.5, 1000001])
    assert.equal(productSchema.safeParse({ ...product, stock }).success, false);
  assert.equal(productSchema.safeParse({ ...product, sku: " " }).success, true);
  assert.equal(
    productSchema.parse({ ...product, sku: undefined, category: undefined })
      .sku,
    "",
  );
  assert.equal(
    productSchema.parse({ ...product, category: "  Accesorios y Ópticas  " })
      .category,
    "Accesorios y Ópticas",
  );
  assert.equal(productSchema.parse({ ...product, category: "" }).category, "");
  assert.equal(
    productSchema.safeParse({ ...product, sku: "x".repeat(81) }).success,
    false,
  );
});
test("generation only accepts supported styles and valid product identifiers", () => {
  assert.equal(
    generationSchema.safeParse({
      productId: "arbitrary",
      styleId: "opticas",
    }).success,
    false,
  );
  assert.equal(
    generationSchema.safeParse({
      productId: "9e66d478-a9c3-4cbc-a450-e042a2dc0322",
      styleId: "INVALID STYLE",
    }).success,
    false,
  );
});
test("completion callback requires UUID and failure requires a reason", () => {
  assert.equal(
    callbackSchema.safeParse({ jobId: "wrong", status: "completed" }).success,
    false,
  );
  assert.equal(
    callbackSchema.safeParse({
      jobId: "9e66d478-a9c3-4cbc-a450-e042a2dc0322",
      status: "failed",
    }).success,
    false,
  );
});

test("deletion is bounded, typed and deduplicates valid identifiers", async () => {
  const { deletionSchema } = await import("../lib/contracts.ts");
  const id = "9e66d478-a9c3-4cbc-a450-e042a2dc0322";
  assert.deepEqual(deletionSchema.parse({ kind: "products", ids: [id, id] }), {
    kind: "products",
    ids: [id],
  });
  for (const body of [
    { kind: "products", ids: [] },
    { kind: "originals", ids: [id] },
    { kind: "images", ids: ["bad"] },
    { kind: "images", ids: Array(101).fill(id) },
  ])
    assert.equal(deletionSchema.safeParse(body).success, false);
});
