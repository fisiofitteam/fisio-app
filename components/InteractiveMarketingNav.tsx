import Link from "next/link";
import { Magnet, PanelsTopLeft, Rocket } from "lucide-react";
import {
  marketingTabs,
  type MarketingSection,
} from "@/lib/interactive-marketing";

const icons = {
  "lead-magnets": Magnet,
  lanzamientos: Rocket,
  landings: PanelsTopLeft,
};

export function InteractiveMarketingNav({
  active,
  user,
}: {
  active: MarketingSection;
  user: Parameters<typeof marketingTabs>[0];
}) {
  return (
    <header className="space-y-3">
      <p className="text-xl font-semibold tracking-tight">
        Marketing interactivo
      </p>
      <nav
        aria-label="Marketing interactivo"
        className="flex border-b border-neutral-200 sm:gap-1"
      >
        {marketingTabs(user).map(({ key, label, href }) => {
          const Icon = icons[key];
          const selected = key === active;
          return (
            <Link
              key={key}
              href={href}
              aria-current={selected ? "page" : undefined}
              className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap border-b-2 px-1 py-3 text-xs font-medium transition-colors sm:flex-none sm:px-4 sm:py-2 sm:text-sm ${
                selected
                  ? "border-neutral-900 text-neutral-900 dark:border-white dark:text-white"
                  : "border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              }`}
            >
              <Icon size={16} aria-hidden className="hidden sm:block" />
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
