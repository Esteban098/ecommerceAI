import { createClient } from "@supabase/supabase-js";
export async function authenticate(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) throw new Error("UNAUTHORIZED");
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    },
  );
  const {
    data: { user },
    error,
  } = await db.auth.getUser(token);
  if (error || !user) throw new Error("UNAUTHORIZED");
  return { db, user };
}
export function failure(error: unknown) {
  const unauthorized =
    error instanceof Error && error.message === "UNAUTHORIZED";
  console.error(
    unauthorized
      ? "Unauthorized request"
      : error instanceof Error
        ? error.message
        : "Request failed",
  );
  return Response.json(
    {
      error: unauthorized
        ? "Iniciá sesión para continuar."
        : "No pudimos completar la operación. Revisá la configuración o intentá nuevamente.",
    },
    { status: unauthorized ? 401 : 400 },
  );
}
export function assertOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    throw new Error("Invalid origin");
}

export async function control(request:Request,body:unknown){
 const response=await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/ecommerce-control`,{method:'POST',headers:{'Content-Type':'application/json',apikey:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,Authorization:request.headers.get('authorization')||''},body:JSON.stringify(body),signal:AbortSignal.timeout(50000),redirect:'error'});
 return new Response(response.body,{status:response.status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});
}
