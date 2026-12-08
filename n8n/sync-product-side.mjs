// Local export only. This script never calls n8n or publishes a workflow.
import { readFile, writeFile } from "node:fs/promises";
import { productSide } from "./product-side.mjs";
const file = new URL("./workflow.json", import.meta.url);
const workflow = JSON.parse(await readFile(file, "utf8"));
const fn = productSide.toString();
for (const name of [
  "Preparar análisis de referencias",
  "Planificar imágenes del estilo",
  "Preparar PNG y marca",
]) {
  const node = workflow.nodes.find((n) => n.name === name);
  if (!node) throw new Error("Falta nodo " + name);
  let code = node.parameters.jsCode;
  // Replacing a marked block also makes regeneration repeatable.
  code = code.replace(
    /\/\* PRODUCT_SIDE_START \*\/[\s\S]*?\/\* PRODUCT_SIDE_END \*\/\n?/,
    "",
  );
  code = code.replace(
    /^const declared=.*\nconst right=.*\nif\(!right&&!left\).*\nif\(right&&left.*\n/m,
    "const side=productSide(c.product.title,c.product.description);\n",
  );
  code = code.replace(
    /^const declared=.*\nconst r=.*\nconst side=.*\n/m,
    "const sideLabel=productSide(c.product.title,c.product.description);\nconst side=sideLabel==='Ambos'?'ambos lados':sideLabel.toLowerCase();\n",
  );
  code = code.replace(
    /^const declared=.*\nconst right=.*\nconst side=.*\n/m,
    "const side=productSide(c.product.title,c.product.description);\n",
  );
  if (
    name === "Preparar análisis de referencias" &&
    !code.includes("productSide(c.product.title")
  )
    throw new Error("No se pudo sustituir el análisis de lado");
  if (
    name === "Planificar imágenes del estilo" &&
    !code.includes("COMPATIBLE CON AMBOS LADOS")
  ) {
    code = code.replace(
      "prompt:fidelity+t.brief",
      "prompt:fidelity+t.brief+(sideLabel==='Ambos'?(t.slot==='guia-lado'?' Este producto sirve para los dos lados. Indicar claramente COMPATIBLE CON AMBOS LADOS en la guía, con ambos lados identificados.':' La MISMA unidad de referencia es compatible con ambos lados. No duplicarla, no espejarla ni inventar otra óptica.'): '')",
    );
  }
  node.parameters.jsCode =
    `/* PRODUCT_SIDE_START */\n${fn}\n/* PRODUCT_SIDE_END */\n` + code;
  new (Object.getPrototypeOf(async function () {}).constructor)(
    node.parameters.jsCode,
  );
}
await writeFile(file, JSON.stringify(workflow, null, 2) + "\n");
console.log(
  "Exportación LOCAL actualizada. No se modificó el workflow remoto.",
);
