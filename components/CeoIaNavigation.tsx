"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ceoIaSections } from "@/lib/ceo-ia-navigation";

export function CeoIaNavigation({ isFounder }: { isFounder: boolean }) {
  const pathname = usePathname();
  const visible = ceoIaSections.filter(s => !s.founderOnly || isFounder);
  const link = (s: typeof ceoIaSections[number]) => <Link key={s.href} href={s.href} prefetch={false} aria-current={pathname === s.href ? "page" : undefined}
    className={"rounded-lg px-3 py-2 text-sm font-medium transition-colors " + (pathname === s.href ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100")}>
    {s.label}
  </Link>;
  return <nav aria-label="Secciones de CEO IA" className="border-b border-neutral-200 pb-3 mb-6">
    <div className="flex flex-wrap items-center gap-1">{visible.filter(s => s.primary).map(link)}</div>
    <details key={pathname} open={visible.some(s => !s.primary && s.href === pathname)} className="mt-2">
      <summary className="cursor-pointer rounded-lg px-3 py-2 text-xs text-neutral-500 w-fit">Equipo, memoria e histórico</summary>
      <div className="grid sm:grid-cols-3 gap-1 mt-2 rounded-xl bg-neutral-50 p-2">{visible.filter(s => !s.primary).map(link)}</div>
    </details>
  </nav>;
}
