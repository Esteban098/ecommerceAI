import { generationSchema } from '@/lib/contracts';
import { authenticate,assertOrigin,failure,control } from '@/lib/server';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){try{
 assertOrigin(request);await authenticate(request);
 const input=generationSchema.parse(await request.json());
 return await control(request,{action:'generate',...input});
}catch(error){return failure(error);}}
