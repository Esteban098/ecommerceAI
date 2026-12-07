import { deletionSchema } from "@/lib/contracts";
import { assertOrigin, authenticate, control, failure } from "@/lib/server";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) {
  try {
    assertOrigin(request);
    await authenticate(request);
    const body = deletionSchema.parse(await request.json());
    return await control(request, { action: "delete", ...body });
  } catch (error) {
    return failure(error);
  }
}
