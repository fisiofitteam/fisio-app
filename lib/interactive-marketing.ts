import type { ActiveProfessional } from "@/lib/auth";
import { canAccessSemaforoPanel } from "@/lib/semaforo/access";

export const MARKETING = "marketing-interactivo";
export const MARKETING_PATH = "/fisio/marketing-interactivo";
export const MAGNETS_PATH = MARKETING_PATH + "/lead-magnets";
export const WOD_PANEL = MAGNETS_PATH + "/adaptador-wod";
export const LAUNCHES_PATH = MARKETING_PATH + "/lanzamientos";
export const LANDINGS_PATH = MARKETING_PATH + "/landings";

export type MarketingSection = "lead-magnets" | "lanzamientos" | "landings";
type MarketingUser = Pick<ActiveProfessional, "role" | "isManager">;

// Keep the same gates as each page. Manager status includes additional roles,
// whereas the Método and Semáforo APIs check the primary role.
export function marketingTabs(user: MarketingUser) {
  const tabs: { key: MarketingSection; label: string; href: string }[] = [];
  if (canAccessSemaforoPanel(user.role)) {
    tabs.push({
      key: "lead-magnets",
      label: "Lead magnets",
      href: MAGNETS_PATH,
    });
  } else if (user.role === "fisio") {
    // A clinician can see the WOD adapter but not the other lead lists.
    tabs.push({ key: "lead-magnets", label: "Lead magnets", href: WOD_PANEL });
  }
  if (user.isManager)
    tabs.push({
      key: "lanzamientos",
      label: "Lanzamientos",
      href: LAUNCHES_PATH,
    });
  if (user.role === "ceo" || user.role === "setter")
    tabs.push({ key: "landings", label: "Landings", href: LANDINGS_PATH });
  return tabs;
}
