import { getState, json, failure } from "@/lib/launch/server";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return json(await getState());
  } catch (e) {
    return failure(e);
  }
}
