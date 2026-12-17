import { getDb,databaseConfigured } from "@/server/db";
import { apiError,HttpError,uuid } from "@/server/http";

export async function GET(request:Request) {
  try {
    if (!databaseConfigured()) throw new HttpError(404,"Avatar unavailable.");
    const id = uuid(new URL(request.url).searchParams.get("id"));
    const [row] = await (await getDb()).query<{avatar:string}>("SELECT avatar FROM noxtez.profiles WHERE id=$1 AND NOT suspended AND avatar LIKE 'data:image/jpeg;base64,%'",[id]);
    if (!row) throw new HttpError(404,"Avatar unavailable.");
    return new Response(new Uint8Array(Buffer.from(row.avatar.slice(23),"base64")),{headers:{
      "Content-Type":"image/jpeg","X-Content-Type-Options":"nosniff","Cache-Control":"no-store"
    }});
  } catch (error) { return apiError(error); }
}

