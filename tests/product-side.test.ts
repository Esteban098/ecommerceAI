import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { productSide } from "../n8n/product-side.mjs";

test("explicit bilateral compatibility accepts Spanish descriptions and overrides a side in the title", () => {
  for (const description of [
    "sirve para los dos lados",
    "compatible con ambos lados",
    "para los 2 lados",
    "derecho e izquierdo",
    "lado derecho y lado izquierdo",
    "izq/der",
    "izquierda o derecha",
  ]) {
    assert.equal(
      productSide("Faro auxiliar derecho", description),
      "Ambos",
      description,
    );
  }
  assert.equal(productSide("Óptica izquierda", ""), "Izquierdo");
  assert.equal(
    productSide("Óptica derecha", "No sirve para los dos lados"),
    "Derecho",
  );
  assert.throws(() => productSide("Óptica", ""), /Indicá/);
  assert.throws(
    () => productSide("Óptica derecha", "La otra óptica es izquierda"),
    /ambiguo/,
  );
});
test("local workflow validates, plans and chooses the Ambos guide using the same side resolver", async () => {
  const workflow = JSON.parse(
    await readFile(new URL("../n8n/workflow.json", import.meta.url), "utf8"),
  );
  const names = [
    "portada",
    "guia-lado",
    "frente",
    "posterior",
    "marca",
    "logo",
  ];
  const origin = "https://vzcqtjiuwamjidqymvlt.supabase.co/storage/v1/";
  const context = {
    product: {
      title: "Faro auxiliar derecho",
      description: "Sirve para los dos lados",
      category: "",
      sku: "",
    },
    images: [0, 1, 2].map((i) => ({ name: `ref-${i}.png`, url: origin + i })),
    outputs: names.map((slot, i) => ({
      name: `00${i + 1}-opticas-${slot}.png`,
      uploadUrl: origin + slot,
    })),
  };
  const classification = {
    choices: [
      {
        message: {
          content: JSON.stringify({
            images: ["frente", "posterior", "vehiculo"].map((role, index) => ({
              index,
              role,
              confidence: 0.99,
              vehicle_count: role === "vehiculo" ? 1 : 0,
              vehicles: role === "vehiculo" ? ["Auto"] : [],
            })),
          }),
        },
      },
    ],
  };
  let plans: Array<any> = [];
  const lookup = (name: string) => ({
    first: () => ({
      json: name === "Leer producto desde Supabase" ? context : classification,
    }),
    all: () => plans,
  });
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const run = (name: string, input: any = {}) => {
    const code = workflow.nodes.find((node: any) => node.name === name)
      .parameters.jsCode;
    return new AsyncFunction("$", "$input", code).call(
      { helpers: { prepareBinaryData: async (buffer: Buffer) => buffer } },
      lookup,
      input,
    );
  };
  await run("Preparar análisis de referencias");
  plans = await run("Planificar imágenes del estilo");
  assert.equal(plans.length, 4);
  assert.match(
    plans.find((plan) => plan.json.slot === "guia-lado").json.prompt,
    /COMPATIBLE CON AMBOS LADOS/,
  );
  assert.ok(
    !plans
      .find((plan) => plan.json.slot === "portada")
      .json.prompt.includes("COMPATIBLE CON AMBOS LADOS"),
  );
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=",
    "base64",
  );
  const result = await run("Preparar PNG y marca", {
    all: () =>
      plans.map(() => ({
        json: { data: [{ b64_json: png.toString("base64") }] },
      })),
  });
  const guide = result.find((item: any) => item.json.slot === "marca");
  assert.equal(guide.json.side, "Ambos");
  assert.deepEqual(
    guide.binary.data,
    await readFile(
      new URL("../n8n/assets/side-guide-ambos.png", import.meta.url),
    ),
  );
});
