import { z } from "zod";
import { fromMadrid, localDay, madridMinute } from "./trial-reels";
export const voiceDraft = "Borrador visual · Falta completar la locución de Ales.";
export const sources = ["animation", "clip", "avatar", "camera"] as const;
export const sourceLabels: Record<string, string> = {
  animation: "Animación",
  clip: "Plano de apoyo",
  avatar: "Avatar",
  camera: "A cámara",
};
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const options = z.object({
  enabled: z.boolean(),
  series: z.boolean().optional(),
  count: z.number().int().min(1).max(14),
  topics: z.array(z.string().trim().min(2).max(48)).min(1).max(6),
  mix: z
    .array(z.number().int().min(0).max(100))
    .length(4)
    .refine((a) => a.reduce((x, y) => x + y, 0) === 100),
  times: z
    .array(time)
    .length(2)
    .refine((t) => t[0] >= "06:00" && t[0] < t[1] && t[1] <= "23:30"),
  budget: z.number().int().min(0).max(100),
  minLeads: z.number().int().min(1).max(100),
});
export type Options = z.infer<typeof options>;
export const defaults: Options = {
  enabled: true,
  count: 10,
  topics: ["hombro", "lumbar"],
  mix: [40, 30, 20, 10],
  times: ["13:00", "20:00"],
  budget: 5,
  minLeads: 2,
};
export function config(raw: string) {
  return options.parse({ ...defaults, ...JSON.parse(raw) });
}
export function shift(day: string, n: number) {
  return new Date(Date.parse(day + "T12:00Z") + n * 86400000).toISOString().slice(0, 10);
}
export function mondayAt(now: Date) {
  const today = localDay(now);
  return shift(today, -((new Date(today + "T12:00Z").getUTCDay() + 6) % 7));
}
export const nextWeek = (now: Date) => shift(mondayAt(now), 7);
export function slot(week: string, ordinal: number, settings: Options) {
  // Una al día. Los huecos extra se intercalan lun, mié, vie, dom…
  const days = [0, 1, 2, 3, 4, 5, 6, 0, 2, 4, 6, 1, 3, 5].slice(0, settings.count);
  const times = days
    .map((day, i) => fromMadrid(shift(week, day) + "T" + settings.times[i < 7 ? 1 : 0]))
    .sort();
  return new Date(times[ordinal]);
}
export const editable = ["queued", "rendering", "failed", "ready", "cancelled", "blocked", "expired"];
export const autoUrl = "/fisio/contenido/trial-reels/piloto";
export function stale(d: Date, now = Date.now()) {
  return d.getTime() < now - 90 * 60000;
}
export function eligible(
  job: {
    phase: string;
    due: Date;
    approvedBy: string | null;
    approvedAt: Date | null;
    trialVersion: number;
    video: string | null;
    cover: string | null;
  },
  version: number,
  active: boolean,
  now: number,
) {
  return (
    active &&
    job.phase === "approved" &&
    !!job.approvedBy &&
    !!job.approvedAt &&
    !!job.video &&
    !!job.cover &&
    version === job.trialVersion &&
    job.due.getTime() <= now &&
    !stale(job.due, now)
  );
}
