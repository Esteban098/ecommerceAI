import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { listFiles, removeFiles } from "./deletion.ts";
import { publicationPlan } from "./publication.ts";
const projectUrl = Deno.env.get("SUPABASE_URL")!;
const db = createClient(
  projectUrl,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
async function hash(token: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    ),
  )
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
function check(error: unknown) {
  if (error) throw error;
}
Deno.serve(async (request) => {
  if (request.method !== "POST")
    return reply({ error: "Method not allowed" }, 405);
  let reservedId: string | undefined;
  let dispatchAttempted = false;
  try {
    const body = await request.json();
    const action =
      body.action ?? new URL(request.url).searchParams.get("action");
    const bearer =
      request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
    if (action === "context") {
      if (
        !uuid.test(body.target_job || "") ||
        typeof body.job_token !== "string" ||
        !/^[0-9a-f]{64}$/.test(body.job_token)
      )
        return reply({ error: "Unauthorized" }, 401);
      const { data, error } = await db.rpc("get_generation_context", {
        target_job: body.target_job,
        job_token: body.job_token,
      });
      if (error) return reply({ error: "Unauthorized" }, 401);
      return reply(data);
    }

    if (action === "progress") {
      const stages = [
        "workflow_started",
        "context_loaded",
        "analysis_done",
        "images_received",
      ];
      if (
        !uuid.test(body.jobId || "") ||
        !/^[0-9a-f]{64}$/.test(bearer) ||
        !stages.includes(body.stage)
      )
        return reply({ error: "Unauthorized" }, 401);
      const { data: t, error: e } = await db
        .from("generation_tasks")
        .select("id,job_id")
        .eq("id", body.jobId)
        .eq("callback_token_hash", await hash(bearer))
        .eq("status", "processing")
        .maybeSingle();
      check(e);
      if (!t) return reply({ error: "Unauthorized" }, 401);
      const { data: j, error: je } = await db
        .from("generation_jobs")
        .select("integration_context")
        .eq("id", t.job_id)
        .eq("status", "processing")
        .single();
      check(je);
      const { error: ue } = await db
        .from("generation_jobs")
        .update({
          integration_context: {
            ...j.integration_context,
            progress: { stage: body.stage, at: new Date().toISOString() },
          },
        })
        .eq("id", t.job_id)
        .eq("status", "processing");
      check(ue);
      return reply({ ok: true });
    }

    if (action === "callback") {
      if (
        !uuid.test(body.jobId || "") ||
        !["completed", "failed"].includes(body.status) ||
        !/^[0-9a-f]{64}$/.test(bearer)
      )
        return reply({ error: "Unauthorized" }, 401);
      const tokenHash = await hash(bearer);
      const { data: task, error: taskError } = await db
        .from("generation_tasks")
        .select("*")
        .eq("id", body.jobId)
        .eq("callback_token_hash", tokenHash)
        .maybeSingle();
      check(taskError);
      const { data: job, error } = await db
        .from("generation_jobs")
        .select("*")
        .eq("id", task ? task.job_id : body.jobId)
        .maybeSingle();
      check(error);
      if (!job || (!task && job.callback_token_hash !== tokenHash))
        return reply({ error: "Unauthorized" }, 401);
      if (task ? task.status !== "processing" : job.status !== "processing")
        return reply({ status: task?.status ?? job.status });
      const outputs = task?.output_manifest ?? job.integration_context?.outputs;
      if (!Array.isArray(outputs) || !outputs.length)
        return reply({ error: "Unauthorized" }, 401);

      if (
        body.status === "completed" &&
        body.larcher?.version === "LARCHER_V4_MULTIAUTO"
      ) {
        if (!task) return reply({ error: "Task required" }, 400);
        const names = body.larcher.generatedNames;
        if (
          !Array.isArray(names) ||
          names.length < 1 ||
          names.length > 4 ||
          new Set(names).size !== names.length ||
          names.some((name) => typeof name !== "string")
        )
          return reply({ error: "Invalid output selection" }, 400);
        const selected = outputs.filter((output) =>
          names.includes(output.name),
        );
        if (
          selected.length !== names.length ||
          !names.includes(outputs[0].name)
        )
          return reply({ error: "Unknown output" }, 400);
        for (const output of selected) {
          const { data, error } = await db.storage
            .from("product-images")
            .download(output.path);
          check(error);
          if (!data || data.size < 24 || data.size > 8 * 1024 * 1024)
            throw new Error("Missing PNG");
          const bytes = new Uint8Array(await data.slice(0, 24).arrayBuffer());
          const view = new DataView(bytes.buffer);
          if (
            bytes.slice(0, 8).join(",") !== "137,80,78,71,13,10,26,10" ||
            view.getUint32(16) !== 1200 ||
            view.getUint32(20) !== 1200
          )
            throw new Error("Invalid PNG dimensions");
        }
        const { error } = await db.rpc("complete_larcher_publication_task", {
          task_input: task.id,
          names_input: names,
          audit_input: body.larcher,
        });
        check(error);
        return reply({
          ok: true,
          images: selected.length,
          reviewStatus: "Para revisar",
        });
      }

      if (body.status === "completed") {
        for (const output of outputs) {
          const { data, error } = await db.storage
            .from("product-images")
            .download(output.path);
          check(error);
          if (!data || !data.size || data.size > 8 * 1024 * 1024)
            throw new Error("Missing PNG");
          const signature = new Uint8Array(
            await data.slice(0, 8).arrayBuffer(),
          );
          if (signature.join(",") !== "137,80,78,71,13,10,26,10")
            throw new Error("Invalid PNG");
        }
        const { error } = task
          ? await db.rpc("finish_publication_task", {
              task_input: task.id,
              success_input: true,
            })
          : await db.rpc("complete_generation", {
              target_job: job.id,
              expected_paths: outputs.map((output) => output.path),
            });
        check(error);
      } else {
        const message = String(body.error || "El flujo falló.").slice(0, 500);
        const { error } = task
          ? await db.rpc("finish_publication_task", {
              task_input: task.id,
              success_input: false,
              error_input: message,
            })
          : await db
              .from("generation_jobs")
              .update({
                status: "failed",
                error: message,
                finished_at: new Date().toISOString(),
              })
              .eq("id", job.id)
              .eq("status", "processing");
        check(error);
      }
      return reply({ ok: true });
    }
    if (!bearer) return reply({ error: "Iniciá sesión para continuar." }, 401);
    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser(bearer);
    if (authError || !user)
      return reply({ error: "Iniciá sesión para continuar." }, 401);
    if (action === "delete") {
      if (
        !["products", "images"].includes(body.kind) ||
        !Array.isArray(body.ids) ||
        body.ids.length < 1 ||
        body.ids.length > 100 ||
        body.ids.some((id: unknown) => typeof id !== "string" || !uuid.test(id))
      )
        return reply(
          { error: "Selección inválida. Elegí entre 1 y 100 elementos." },
          400,
        );
      const ids = [...new Set(body.ids)] as string[];
      const { data: manifest, error } = await db.rpc("begin_deletion", {
        owner_input: user.id,
        kind_input: body.kind,
        ids_input: ids,
      });
      if (error) {
        const reason = error.message;
        return reply(
          {
            error: reason.includes("DELETE_PROCESSING")
              ? "Hay una generación en curso. Esperá a que termine antes de borrar."
              : reason.includes("DELETE_BUSY")
                ? "Ya hay un borrado en curso. Actualizá e intentá nuevamente."
                : "No se encontró la selección completa o no pertenece a tu cuenta.",
          },
          reason.includes("DELETE_NOT_FOUND") ? 404 : 409,
        );
      }
      try {
        const images = db.storage.from("product-images");
        const exports = db.storage.from("product-exports");
        let paths: string[] = manifest.imagePaths;
        if (body.kind === "products") {
          paths = [];
          for (const id of manifest.productIds)
            paths.push(...(await listFiles(images, `${user.id}/${id}`)));
        }
        const archives: string[] = [];
        for (const id of manifest.jobIds)
          archives.push(...(await listFiles(exports, `${user.id}/${id}`)));
        await removeFiles(images, paths);
        await removeFiles(exports, archives);
        const { error: finishError } = await db.rpc("finish_deletion", {
          owner_input: user.id,
          kind_input: body.kind,
          ids_input: ids,
          products_input: manifest.productIds,
        });
        check(finishError);
        return reply({ deleted: ids.length, kind: body.kind });
      } catch {
        await db
          .from("products")
          .update({ deleting: false })
          .eq("owner_id", user.id)
          .in("id", manifest.productIds);
        return reply(
          {
            error:
              "No se completó el borrado. Puede haberse eliminado parte de los archivos; volvé a intentar para completarlo.",
          },
          500,
        );
      }
    }
    if (action === "export") {
      if (!uuid.test(body.jobId || ""))
        return reply({ error: "Invalid job" }, 400);
      const { data: job } = await db
        .from("generation_jobs")
        .select("id,product_id")
        .eq("id", body.jobId)
        .eq("owner_id", user.id)
        .in("status", ["completed", "failed"])
        .maybeSingle();
      if (!job) return reply({ error: "Job not found" }, 404);
      const { data: product } = await db
        .from("products")
        .select("id")
        .eq("id", job.product_id)
        .eq("deleting", false)
        .maybeSingle();
      if (!product)
        return reply({ error: "El producto se está eliminando." }, 409);
      const part = body.part === undefined ? 1 : Number(body.part);
      if (!Number.isInteger(part) || part < 1 || part > 100)
        return reply({ error: "Parte de ZIP inválida." }, 400);
      const path = `${user.id}/${job.id}/publicacion-${String(part).padStart(2, "0")}.zip`;
      const { data, error } = await db.storage
        .from("product-exports")
        .createSignedUploadUrl(path, { upsert: true });
      check(error);
      return reply({ path, token: data!.token });
    }
    const styleId =
      typeof body.styleId === "string"
        ? body.styleId
        : ["mercadolibre", "catalogo"].includes(body.imageType)
          ? "opticas"
          : "";
    if (action !== "generate" || !uuid.test(body.productId || "") || !styleId)
      return reply(
        { error: "Elegí un producto y un estilo de publicación." },
        400,
      );
    const { data: product, error: productError } = await db
      .from("products")
      .select("id,category")
      .eq("id", body.productId)
      .eq("owner_id", user.id)
      .eq("deleting", false)
      .maybeSingle();
    check(productError);
    if (!product) return reply({ error: "Producto no encontrado." }, 404);
    const { data: style, error: styleError } = await db
      .from("publication_styles")
      .select("*")
      .eq("id", styleId)
      .eq("active", true)
      .maybeSingle();
    check(styleError);
    if (!style) return reply({ error: "Ese estilo no está disponible." }, 400);
    const { data: preference, error: preferenceError } = await db
      .from("publication_style_preferences")
      .select("name")
      .eq("owner_id", user.id)
      .eq("style_id", style.id)
      .maybeSingle();
    check(preferenceError);
    const styleName = preference?.name || style.name;
    const { data: images, error: imagesError } = await db
      .from("product_images")
      .select("path,name")
      .eq("product_id", product.id)
      .eq("owner_id", user.id)
      .eq("kind", "original")
      .order("created_at");
    check(imagesError);
    if (!images?.length)
      return reply({ error: "Cargá al menos una foto original." }, 400);
    const jobId = crypto.randomUUID();
    const plan = publicationPlan(
      style.workflow_routes,
      user.id,
      product.id,
      jobId,
    );
    const imagesSigned = await Promise.all(
      images.map(async (image) => {
        const { data, error } = await db.storage
          .from("product-images")
          .createSignedUrl(image.path, 3600);
        check(error);
        return { name: image.name, url: data!.signedUrl };
      }),
    );
    const deliveries = await Promise.all(
      plan.routes.map(async (route) => {
        const token = Array.from(crypto.getRandomValues(new Uint8Array(32)))
          .map((x) => x.toString(16).padStart(2, "0"))
          .join("");
        const outputs = await Promise.all(
          route.outputs.map(async (output) => {
            const { data, error } = await db.storage
              .from("product-images")
              .createSignedUploadUrl(output.path);
            check(error);
            return {
              ...output,
              uploadUrl: data!.signedUrl,
              contentType: "image/png",
            };
          }),
        );
        return {
          id: crypto.randomUUID(),
          routeKey: route.id,
          workflow: route.workflow,
          webhook: route.webhook,
          token,
          tokenHash: await hash(token),
          context: { images: imagesSigned, outputs },
        };
      }),
    );
    const { error: reserveError } = await db.rpc("reserve_publication", {
      job_input: jobId,
      owner_input: user.id,
      product_input: product.id,
      style_input: style.id,
      tasks_input: deliveries.map(({ webhook, token, ...task }) => task),
    });
    if (reserveError) {
      if (reserveError.code === "23505")
        return reply({ error: "Ya hay una generación en curso." }, 409);
      if (reserveError.message.includes("RATE_LIMIT"))
        return reply({ error: "Límite de 20 publicaciones por hora." }, 429);
      if (reserveError.message.includes("STYLE_PLAN_CHANGED"))
        return reply(
          {
            error:
              "La configuración del estilo cambió. Actualizá e intentá de nuevo.",
          },
          409,
        );
      throw reserveError;
    }
    reservedId = jobId;
    dispatchAttempted = true;
    const results = await Promise.all(
      deliveries.map(async (task) => {
        try {
          const response = await fetch(task.webhook, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              version: 1,
              jobId: task.id,
              publicationId: jobId,
              workflow: task.workflow,
              styleId: style.id,
              context: {
                url: `${projectUrl}/functions/v1/ecommerce-control?action=context`,
                apikey: Deno.env.get("SUPABASE_ANON_KEY"),
                body: { target_job: task.id, job_token: task.token },
              },
              callback: {
                url: `${projectUrl}/functions/v1/ecommerce-control?action=callback`,
                token: task.token,
              },
            }),
            signal: AbortSignal.timeout(12000),
            redirect: "error",
          });
          if (response.ok) return true;
          if ([401, 403, 404, 405, 410, 422, 429].includes(response.status)) {
            const { error } = await db.rpc("finish_publication_task", {
              task_input: task.id,
              success_input: false,
              error_input: `El flujo ${task.routeKey} rechazó la solicitud (${response.status}).`,
            });
            check(error);
          }
          return false;
        } catch {
          return false;
        }
      }),
    );
    return reply(
      {
        jobId,
        styleName,
        expectedImages: plan.imageCount,
        ...(results.every(Boolean)
          ? {}
          : {
              warning:
                "No se confirmó la recepción de todos los flujos. La publicación conserva su reserva para evitar duplicados; revisá su estado antes de reintentar.",
            }),
      },
      202,
    );
  } catch (error) {
    if (reservedId && !dispatchAttempted)
      await db
        .from("generation_jobs")
        .update({
          status: "failed",
          error: "No se pudo preparar la generación.",
          finished_at: new Date().toISOString(),
        })
        .eq("id", reservedId)
        .eq("status", "processing");
    console.error(
      "ecommerce-control request failed",
      error instanceof Error ? error.name : "RequestError",
    );
    return reply({ error: "No se pudo completar la operación." }, 400);
  }
});
