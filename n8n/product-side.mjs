// Embedded verbatim in the three workflow Code nodes by sync-product-side.mjs.
// Explicit bilateral compatibility overrides a side mentioned only in the title.
export function productSide(title = "", description = "") {
  let text = `${title} ${description}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const bilateral =
    /\b(?:ambos|ambas|(?:los\s+|las\s+)?(?:dos|2))\s+(?:lados|laterales)\b/;
  const negatedBoth =
    /\bno\s+(?:(?:es|sirve|aplica|funciona|compatible|apto|para|en)\s+)*(?:ambos|ambas|(?:los\s+|las\s+)?(?:dos|2))\s+(?:lados|laterales)\b/g;
  text = text.replace(negatedBoth, "");
  const right = /\b(?:derech[oa]s?|der)\b/.test(text);
  const left = /\b(?:izquierd[oa]s?|izq)\b/.test(text);
  const joined =
    /\b(?:derech[oa]s?|der)\s*(?:e|y|o|\/)\s*(?:el\s+)?(?:lado\s+)?(?:izquierd[oa]s?|izq)\b|\b(?:izquierd[oa]s?|izq)\s*(?:e|y|o|\/)\s*(?:el\s+)?(?:lado\s+)?(?:derech[oa]s?|der)\b/.test(
      text,
    );
  if (bilateral.test(text) || joined) return "Ambos";
  if (right && left)
    throw new Error(
      "El lado es ambiguo. Indicá derecha, izquierda o que sirve para los dos lados.",
    );
  if (right) return "Derecho";
  if (left) return "Izquierdo";
  throw new Error(
    "Indicá derecha, izquierda o sirve para los dos lados en el título o descripción.",
  );
}
