export type WorkflowRoute = {
  id: string;
  workflow: string;
  webhook: string;
  outputs: Array<{ slot: string; brief: string }>;
};
export function publicationPlan(
  value: unknown,
  owner: string,
  product: string,
  job: string,
) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 10)
    throw new Error("El estilo debe definir entre 1 y 10 flujos.");
  const routes = value as WorkflowRoute[];
  const ids = new Set<string>();
  let index = 0;
  const result = routes.map((route) => {
    if (
      !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(route.id) ||
      ids.has(route.id) ||
      typeof route.workflow !== "string" ||
      !route.workflow ||
      typeof route.webhook !== "string" ||
      !route.webhook.startsWith("https://") ||
      !Array.isArray(route.outputs) ||
      !route.outputs.length
    )
      throw new Error("Configuración de estilo inválida.");
    ids.add(route.id);
    const slots = new Set<string>();
    return {
      ...route,
      outputs: route.outputs.map((output) => {
        if (
          !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(output.slot) ||
          slots.has(output.slot) ||
          typeof output.brief !== "string" ||
          !output.brief.trim()
        )
          throw new Error("Plan de imágenes inválido.");
        slots.add(output.slot);
        index++;
        const name = `${String(index).padStart(3, "0")}-${route.id}-${output.slot}.png`;
        return {
          name,
          path: `${owner}/${product}/generated/${job}/${name}`,
          brief: output.brief,
        };
      }),
    };
  });
  if (index > 100)
    throw new Error(
      "El estilo supera el límite de 100 imágenes por publicación.",
    );
  return { routes: result, imageCount: index };
}
