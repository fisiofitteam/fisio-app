import { providers } from "@/lib/identity/config";
import { identityJson } from "@/lib/identity/session";
export const dynamic = "force-dynamic";
export function GET() { return identityJson(providers()); }
