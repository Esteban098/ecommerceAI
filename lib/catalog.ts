export function processedProductIds(
  products: Array<{ id: string; product_images?: Array<{ kind: string }> }>,
  jobs: Array<{ product_id: string; status: string }>,
): Set<string> {
  return new Set([
    ...products
      .filter((p) => p.product_images?.some((i) => i.kind === "generated"))
      .map((p) => p.id),
    ...jobs.filter((j) => j.status === "completed").map((j) => j.product_id),
  ]);
}
export function categoryLabel(name: string) {
  return name === "opticas"
    ? "Ópticas"
    : name === "general"
      ? "General"
      : name || "Sin categoría";
}
