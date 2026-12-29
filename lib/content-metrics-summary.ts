// Weeks in the content calendar use UTC dates as civil dates. Only "today"
// depends on the viewer's business time zone, never on the server's TZ.
const DAY = 86_400_000;
const madrid = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const spanish = new Intl.DateTimeFormat("es-ES", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function parseDay(raw?: string): number | undefined {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return;
  const time = Date.parse(raw + "T00:00:00Z");
  if (Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === raw) return time;
}

function previousQuarterEnd(end: number) {
  const d = new Date(end);
  const y = d.getUTCFullYear(),
    m = d.getUTCMonth() - 3;
  return Math.min(Date.UTC(y, m, d.getUTCDate()), Date.UTC(y, m + 1, 0));
}

export function metricPeriod(range?: string, from?: string, to?: string, now = new Date()) {
  const today = Date.parse(madrid.format(now) + "T00:00:00Z");
  const d = new Date(today);
  const y = d.getUTCFullYear(),
    m = d.getUTCMonth();
  const startDay = parseDay(from),
    endDay = parseDay(to);
  let start = Date.UTC(y, m, 1);
  let end = Date.UTC(y, m + 1, 0);
  let previous = Date.UTC(y, m - 1, 1);
  let selected = "month",
    label = "Este mes";

  if (range === "week") {
    start = today - ((d.getUTCDay() + 6) % 7) * DAY;
    end = start + 6 * DAY;
    previous = start - 7 * DAY;
    selected = range;
    label = "Esta semana";
  } else if (range === "quarter") {
    end = today;
    start = previousQuarterEnd(end) + DAY;
    previous = previousQuarterEnd(start - DAY) + DAY;
    selected = range;
    label = "Últimos 3 meses";
  } else if (range === "custom" && startDay != null && endDay != null && startDay <= endDay) {
    start = startDay;
    end = endDay;
    previous = start - (end - start + DAY);
    selected = range;
    label = spanish.format(start) + " – " + spanish.format(end);
  }

  return {
    range: selected,
    label,
    start,
    end,
    previous,
    // At most six days of the first matching week can precede the period.
    weekStart: { gte: new Date(previous - 6 * DAY), lt: new Date(end + DAY) },
  };
}

type MetricFields = {
  metricsReach: number | null;
  metricsSaves: number | null;
  metricsShares: number | null;
  metricsComments: number | null;
  metricsDmKeyword: number | null;
  metricsConversions: number | null;
};

type Piece = MetricFields & {
  id: string;
  format: string;
  hook: string | null;
  status: string;
  dayOfWeek: number;
  week: {
    id: string;
    startDate: Date;
    year: number;
    weekNumber: number;
    centralTheme: string;
    bodyZone: string;
    weekType: string;
    kpiName: string | null;
    kpiTarget: number | null;
  };
};

function summary(pieces: Piece[], field: keyof MetricFields) {
  let total = 0,
    count = 0;
  for (const piece of pieces) {
    const value = piece[field];
    if (value == null) continue;
    total += value;
    count++;
  }
  return {
    total: count ? total : null,
    count,
    average: count ? Math.round((total * 100) / count) / 100 : null,
  };
}

function aggregate(pieces: Piece[]) {
  return {
    reach: summary(pieces, "metricsReach"),
    saves: summary(pieces, "metricsSaves"),
    shares: summary(pieces, "metricsShares"),
    comments: summary(pieces, "metricsComments"),
    dmKeyword: summary(pieces, "metricsDmKeyword"),
    conversions: summary(pieces, "metricsConversions"),
  };
}

type Aggregate = ReturnType<typeof aggregate>;
type Metric = keyof Aggregate;

function project<T>(a: Aggregate, f: (metric: Aggregate[Metric], key: Metric) => T) {
  const result = {} as Record<Metric, T>;
  for (const key of Object.keys(a) as Metric[]) result[key] = f(a[key], key);
  return result;
}

function groups(pieces: Piece[], key: (p: Piece) => string) {
  const rows = new Map<string, Piece[]>();
  for (const p of pieces) {
    const id = key(p);
    if (!rows.has(id)) rows.set(id, []);
    rows.get(id)!.push(p);
  }
  return Array.from(rows.values());
}

function weekResult(pieces: Piece[], fullWeek: boolean) {
  const w = pieces[0].week;
  const name = w.kpiName?.toLowerCase() ?? "";
  const totals = aggregate(pieces);
  // A rate or a multi-metric KPI is not directly comparable with a raw count.
  const key = /%|\bpor\b|\/|\+|tasa|media/.test(name)
    ? undefined
    : name.includes("dm")
      ? "dmKeyword"
      : name.includes("alcance")
        ? "reach"
        : name.includes("guardad")
          ? "saves"
          : name.includes("compartid")
            ? "shares"
            : name.includes("comentario")
              ? "comments"
              : /conversi[oó]n|venta/.test(name)
                ? "conversions"
                : undefined;
  const metric = key ? totals[key] : undefined;
  const kpiActual = metric?.total ?? null;
  let kpiStatus: "above" | "met" | "below" | "unknown" = "unknown";
  if (fullWeek && metric?.count === pieces.length && w.kpiTarget != null && kpiActual != null) {
    kpiStatus =
      kpiActual > w.kpiTarget && kpiActual >= w.kpiTarget * 1.1
        ? "above"
        : kpiActual >= w.kpiTarget
          ? "met"
          : "below";
  }
  return {
    id: w.id,
    label: `W${w.weekNumber}/${w.year}`,
    theme: w.centralTheme,
    weekType: w.weekType,
    kpiName: w.kpiName,
    kpiTarget: w.kpiTarget,
    kpiActual,
    kpiStatus,
  };
}

// The query has already narrowed format, body zone and week type.
// Build all reports from the same publication cohort, including partial weeks.
export function contentMetrics(
  pieces: Piece[],
  period: ReturnType<typeof metricPeriod>,
  hasFormatFilter = false,
) {
  const current: Piece[] = [],
    previous: Piece[] = [];
  for (const p of pieces) {
    if (p.status !== "published" || p.dayOfWeek < 1 || p.dayOfWeek > 7) continue;
    const day = Math.floor(p.week.startDate.getTime() / DAY) * DAY + (p.dayOfWeek - 1) * DAY;
    if (day >= period.start && day <= period.end) current.push(p);
    else if (day >= period.previous && day < period.start) previous.push(p);
  }
  const metrics = aggregate(current),
    prior = aggregate(previous);
  const totals = project(metrics, (s) => s.total);
  const coverage = project(metrics, (s) => s.count);
  const deltas = project(metrics, (s, key) => {
    const before = prior[key];
    // Do not compare incomplete periods or invent a percentage off a zero base.
    if (s.count !== current.length || before.count !== previous.length || s.total == null || !before.total)
      return null;
    return Math.round((100 * (s.total - before.total)) / before.total);
  });

  const formatRows = groups(current, (p) => p.format)
    .map((rows) => {
      const s = aggregate(rows);
      return {
        format: rows[0].format,
        count: rows.length,
        avgReach: s.reach.average,
        avgSaves: s.saves.average,
        avgComments: s.comments.average,
        avgDmKeyword: s.dmKeyword.average,
        avgConversions: s.conversions.average,
      };
    })
    .sort((a, b) => (b.avgDmKeyword ?? -1) - (a.avgDmKeyword ?? -1));

  const zoneRows = groups(current, (p) => p.week.bodyZone).map((rows) => {
    const s = aggregate(rows);
    return {
      zone: rows[0].week.bodyZone,
      count: rows.length,
      avgReach: s.reach.average,
      avgSaves: s.saves.average,
      totalDmKeyword: s.dmKeyword.total,
      totalConversions: s.conversions.total,
    };
  });

  const topHooks = current
    .filter(
      (p) =>
        p.hook?.trim() && (p.metricsReach != null || p.metricsSaves != null || p.metricsDmKeyword != null),
    )
    .map((p) => ({
      pieceId: p.id,
      hook: p.hook!,
      format: p.format,
      bodyZone: p.week.bodyZone,
      weekTheme: p.week.centralTheme,
      reach: p.metricsReach,
      saves: p.metricsSaves,
      dmKeyword: p.metricsDmKeyword,
      conversions: p.metricsConversions,
      score: Math.round(
        (p.metricsReach ?? 0) * 0.3 + (p.metricsSaves ?? 0) * 0.3 + (p.metricsDmKeyword ?? 0) * 50,
      ),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const weeklyComparison = groups(current, (p) => p.week.id)
    .sort((a, b) => b[0].week.startDate.getTime() - a[0].week.startDate.getTime())
    .map((rows) => {
      const monday = Math.floor(rows[0].week.startDate.getTime() / DAY) * DAY;
      const fullWeek = !hasFormatFilter && monday >= period.start && monday + 6 * DAY <= period.end;
      return weekResult(rows, fullWeek);
    });

  return {
    piecesCount: current.length,
    totals,
    coverage,
    deltas,
    formatRows,
    zoneRows,
    topHooks,
    weeklyComparison,
  };
}

export type ContentMetrics = ReturnType<typeof contentMetrics>;
