export type DeloadState = {
  enabled: boolean;
  active: boolean;
  week: number | null;
  programType: string | null;
};

type Period = {
  programType: string | null;
  status: string;
  isReservation: boolean;
  startDate: Date | null;
  endDate: Date | null;
};

type Pause = {
  startDate: Date;
  endDate: Date;
  actualEndDate: Date | null;
  status: string;
};

export type DeloadPatient = {
  programType: string | null;
  deloadRecupera: boolean;
  onboardingStatus: string;
  subscriptionStartDate: Date | null;
  programStartDate: Date | null;
  programEndDate: Date | null;
  renewals: readonly Period[];
  programPauses: readonly Pause[];
};

const DAY = 86_400_000;

// Periods and pauses are stored as civil dates. Do not shift them a day
// back for patients west of Greenwich or apply timezone offsets twice.
function day(date: Date): number {
  return Math.floor(date.getTime() / DAY);
}

function stageStart(patient: DeloadPatient, today: number): number | null {
  const fallback = patient.subscriptionStartDate ?? patient.programStartDate;
  if (!patient.renewals.length) {
    // Legacy profiles may have no period history. Account creation is not a program start.
    if (!fallback || (patient.programEndDate && day(patient.programEndDate) <= today)) return null;
    return day(fallback);
  }

  // Never start from a future, preparatory or reservation period. An expired
  // active row cannot become eligible again through the legacy fallback.
  const history = patient.renewals
    .filter(p => !p.isReservation && (p.status === "active" || p.status === "finished"))
    .map(p => ({
      ...p,
      start: p.startDate ? day(p.startDate) : p.status === "active" && fallback ? day(fallback) : null,
    }))
    .filter((p): p is typeof p & { start: number } => p.start !== null && p.start <= today)
    .sort((a, b) => b.start - a.start);
  const current = history.find(p => p.status === "active" && (!p.endDate || today < day(p.endDate)));
  if (!current || (current.programType && current.programType !== patient.programType)) return null;

  // A contiguous renewal of the same program keeps the four-week rhythm.
  let start = current.start;
  for (const p of history) {
    if (p.start >= current.start) continue;
    if (p.programType !== patient.programType || !p.endDate || day(p.endDate) < start) break;
    start = p.start;
  }
  return start;
}

/** today is the patient's local calendar date encoded as UTC midnight. */
export function computeDeloadState(patient: DeloadPatient | null, today: Date): DeloadState {
  const programType = patient?.programType ?? null;
  const enabled = programType === "CONSOLIDA" || (programType === "RECUPERA" && !!patient?.deloadRecupera);
  const idle: DeloadState = { enabled, active: false, week: null, programType };
  if (!patient || (programType !== "CONSOLIDA" && programType !== "RECUPERA")) return idle;
  if (patient.onboardingStatus !== "active" && patient.onboardingStatus !== "paused") return idle;

  const now = day(today);
  const start = stageStart(patient, now);
  if (start === null || start > now) return idle;

  // Union of pause intervals [start, actual return) clipped to this stage.
  // daysExtended rounds to whole weeks for session scheduling, not elapsed time.
  let cursor = start;
  let elapsed = 0;
  let paused = patient.onboardingStatus === "paused";
  const pauses = patient.programPauses
    .filter(p => p.status !== "cancelled")
    .map(p => ({ from: day(p.startDate), until: day(p.actualEndDate ?? p.endDate) }))
    .sort((a, b) => a.from - b.from);
  for (const { from, until } of pauses) {
    if (from > now) break;
    if (until <= cursor || until <= from) continue;
    if (until > now) paused = true;
    elapsed += Math.max(0, from - cursor);
    cursor = Math.min(now, until);
  }
  const week = Math.floor((elapsed + now - cursor) / 7) + 1;
  return { enabled, active: enabled && !paused && week % 4 === 0, week, programType };
}
