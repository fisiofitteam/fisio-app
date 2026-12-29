import { dueAt, followsPerThousand, type Trial } from "./trial-reels";

export type TrialComparison = {
  winner: Trial;
  other: Trial;
  metric: "follows" | "interactions";
  rate: number;
  otherRate: number;
  reason: string;
};

const count = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
const decimal = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function eligible(row: Trial, now: number) {
  const { follows, reach72 } = row.m;
  return (
    row.status === "Publicado" &&
    !row.repeat &&
    row.decision !== "Descartar" &&
    dueAt(row.published, 72) <= now &&
    count(reach72) &&
    reach72 >= 500 &&
    (follows == null || (count(follows) && follows <= reach72))
  );
}

// Comparamos dos publicaciones del mismo experimento, nunca dos cortes de una
// misma publicación. Los mínimos son filtros editoriales, no una prueba estadística.
export function trialComparisons(rows: Trial[], now = Date.now()): TrialComparison[] {
  const groups = new Map<string, Trial[]>();
  for (const row of rows) {
    if (!row.batch.trim()) continue;
    const group = groups.get(row.batch) ?? [];
    group.push(row);
    groups.set(row.batch, group);
  }
  const result: TrialComparison[] = [];
  for (const group of groups.values()) {
    if (group.length !== 2 || !group.every((row) => eligible(row, now))) continue;
    const [a, b] = group;
    if (
      a.id === b.id ||
      (a.mediaId && a.mediaId === b.mediaId) ||
      !norm(a.hook) ||
      !norm(b.hook) ||
      norm(a.hook) === norm(b.hook) ||
      !a.body.trim() ||
      a.theme !== b.theme ||
      a.body !== b.body ||
      a.cta !== b.cta ||
      a.format !== b.format ||
      a.kind !== b.kind ||
      a.visual !== b.visual ||
      JSON.stringify(a.scenes) !== JSON.stringify(b.scenes)
    )
      continue;

    // Un cero cuenta. Solo consultamos la señal secundaria si falta alguno
    // de los dos datos, y siempre aplicamos el mismo indicador a ambas piezas.
    const direct = a.m.follows != null && b.m.follows != null;
    if (!direct && !group.every(({ m }) => count(m.shares) && count(m.saves))) continue;
    const scored = group
      .map((row) => {
        const n = direct ? row.m.follows! : row.m.shares! + row.m.saves!;
        const rate = direct ? followsPerThousand(row)! : (1000 * n) / row.m.reach72!;
        return { row, rate, n };
      })
      .sort((x, y) => y.rate - x.rate);
    const [first, second] = scored;
    if (first.n < (direct ? 3 : 5) || first.rate * 5 < second.rate * 6) continue;

    const measure = direct ? "seguidores" : "guardados y compartidos";
    const reason =
      (direct ? "" : "Faltan datos de seguidores. ") +
      `${first.row.code} obtuvo ${decimal.format(first.rate)} ${measure} por cada 1.000 cuentas alcanzadas a las 72 h, frente a ${decimal.format(second.rate)} de ${second.row.code}.`;
    result.push({
      winner: first.row,
      other: second.row,
      metric: direct ? "follows" : "interactions",
      rate: first.rate,
      otherRate: second.rate,
      reason,
    });
  }
  // Las dos métricas tienen escalas distintas. Las interacciones solo sirven
  // para explorar cuando quedan huecos sin evidencia de captación.
  return result.sort(
    (a, b) =>
      Number(a.metric !== "follows") - Number(b.metric !== "follows") ||
      b.rate - a.rate ||
      Date.parse(b.winner.published) - Date.parse(a.winner.published),
  );
}
