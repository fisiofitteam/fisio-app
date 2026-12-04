import { safeReturnTo } from "@/lib/identity/security";
import { IdentityPage } from "./IdentityPage";
export const dynamic = "force-dynamic";
export const metadata = { title: "Accede a FisioFit", robots: { index: false, follow: false } };
export default function Page({ searchParams }: { searchParams: { returnTo?: string; linkWod?: string; error?: string } }) {
  return <IdentityPage returnTo={safeReturnTo(searchParams.returnTo)} linkWod={searchParams.linkWod === "1"} error={searchParams.error} />;
}
