import test from "node:test";
import assert from "node:assert/strict";
import { publicationPlan } from "../supabase/functions/ecommerce-control/publication.ts";
const route = (id: string, count: number) => ({
  id,
  workflow: id,
  webhook: `https://n8n.example.com/webhook/${id}`,
  outputs: Array.from({ length: count }, (_, i) => ({
    slot: `image-${i + 1}`,
    brief: `Toma ${i + 1} fiel a la referencia.`,
  })),
});
test("publication image count is defined by the style, not a fixed platform count", () => {
  for (const count of [1, 3, 5, 10, 20]) {
    const plan = publicationPlan(
      [route("opticas", count)],
      "owner",
      "product",
      "job",
    );
    assert.equal(plan.imageCount, count);
    assert.equal(plan.routes[0].outputs.length, count);
    assert.ok(
      plan.routes[0].outputs.every(
        (o) =>
          o.path.startsWith("owner/product/generated/job/") &&
          o.path.endsWith(".png"),
      ),
    );
  }
});
test("a style can combine multiple workflows without filename collisions", () => {
  const plan = publicationPlan(
    [route("portadas", 3), route("detalles", 7)],
    "owner",
    "product",
    "job",
  );
  assert.equal(plan.imageCount, 10);
  assert.equal(plan.routes.length, 2);
  assert.equal(
    new Set(plan.routes.flatMap((r) => r.outputs.map((o) => o.name))).size,
    10,
  );
});
test("invalid or ambiguous workflow plans are rejected before dispatch", () => {
  for (const routes of [
    [],
    [route("duplicado", 1), route("duplicado", 1)],
    [route("unsafe/../", 1)],
    [{ ...route("test", 1), webhook: "http://untrusted.example.com" }],
    [route("test", 101)],
    [
      {
        ...route("test", 1),
        outputs: [
          { slot: "x", brief: "a" },
          { slot: "x", brief: "b" },
        ],
      },
    ],
  ])
    assert.throws(() => publicationPlan(routes, "owner", "product", "job"));
});
