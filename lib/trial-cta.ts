import { defaultCTA, legacyCTA, type Trial } from "./trial-reels";

type Draft = {
  trialId: string;
  trialVersion: number;
  phase: string;
  caption: string;
  due: string | Date;
  approvedAt: string | Date | null;
  error: string;
  produced: string;
  video: string | null;
};

// La pieza y el último párrafo de Instagram deben conservar el mismo cierre de fábrica.
export function followCaption(job: Draft, trial: Trial, avatarTrial: string | null, now: number) {
  const ready = job.phase === "ready";
  if (
    (!ready && job.phase !== "queued") ||
    job.error ||
    job.approvedAt ||
    job.trialId === avatarTrial ||
    job.produced === "avatar" ||
    !(new Date(job.due).getTime() > now) ||
    trial.id !== job.trialId ||
    trial.version !== job.trialVersion ||
    trial.status !== (ready ? "Listo" : "En producción") ||
    trial.asset !== (job.video ?? "") ||
    trial.published ||
    trial.instagram ||
    trial.mediaId ||
    trial.cta !== legacyCTA ||
    !job.caption.endsWith("\n\n" + legacyCTA)
  )
    return null;
  return job.caption.slice(0, -legacyCTA.length) + defaultCTA;
}
