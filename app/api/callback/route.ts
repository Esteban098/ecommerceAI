import { callbackSchema } from '@/lib/contracts';
import { control,failure } from '@/lib/server';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){try{
 const body=callbackSchema.parse(await request.json());
 return await control(request,{action:'callback',...body});
}catch(error){return failure(error);}}
