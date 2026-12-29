import type { Prisma } from "@prisma/client";
import { metaConfig } from "./meta";
import { localDay } from "./trial-reels";

export type TrialReference = {
  hook: string;
  reach: number;
  shares: number | null;
  saves: number | null;
};

const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const numeric = /^\d{10,30}$/;

// Seis meses móviles, con fecha de inicio inclusiva. Usamos la
// fecha civil de Madrid. Si la fecha no existe seis meses atrás, usa el fin de ese mes.
export function firstReferenceDay(now: Date) {
  const d = new Date(localDay(now) + "T00:00:00Z");
  const y = d.getUTCFullYear(),
    m = d.getUTCMonth() - 6;
  const previous = Math.min(Date.UTC(y, m, d.getUTCDate()), Date.UTC(y, m + 1, 0));
  return new Date(previous).toISOString().slice(0, 10);
}

// Solo referencias editoriales. Si el gancho parece identificar a alguien o
// contiene instrucciones, se excluye por completo, sin intentar anonimizarlo.
const topic =
  /\b(?:hombros?|lumbares?|lumbar|espalda|rodillas?|tobillos?|codos?|dolor|duele\w*|molest\w*|lesiones?|lesion|manguito|supraespinoso|dominadas?|pull ups?|kipping|butterfly|crossfit|crosstraining|wods?|box|snatch\w*|arrancadas?|remo|pino|handstand|hspu|peso muerto|deadlifts?|dead lifts?|flexiones?|sentadillas?|squats?|t2b|toes to bar|press|burpees?|thrusters?|cleans?|cargadas?|entren\w*)\b/;
const exclude =
  /\b(?:garant\w*|elimina\w*|cura\w*|siempre funciona|por ciento|dolor cero|en (?:solo )?(?:\d+|unos|una|dos|tres) (?:dias?|semanas?|minutos?|meses?)|pacient\w*|client\w*|testimoni\w*|casos?|historia|alumn\w*|anuncios?|ads?|publicidad|patrocin\w*|promocion\w*|sponsor\w*|llama\w*|whatsapp|telefono|correo|anos|contenidoprivado|intern[oa]s?|editorial|criterio|seguimiento|reels?|guion(?:es)?|plano[s]?|grabar|grabacion|escena[s]?|apertura|desarrollo|gancho[s]?|hook[s]?|objetivo|ejemplo|inspiracion|brief|borrador|formato|educativo|comparativo|cta|ignora\w*|instruccion\w*|prompt|system|assistant|chatgpt|devuelve|responde|escribe\w*|revela\w*|token|password|http\w*|www)\b/;
const common = new Set(
  "que cual cuando cuantos cuantas como donde por porque es estas estos este esta esto soy asi si no tienes haces hacer deja dejar prueba te tu tus has se puede puedes quieres sabes sigues un una unos unas las los el la lo al de a con sin en del y o hay todo toda todos todas cada antes despues para desde siempre nunca vuelves vuelve volver evita tres dos cinco cuatro primer primera gran mejores claves ejercicios errores motivos razones consejos trucos maneras pasos cosas dolor duele molesta hombro espalda lumbar rodilla sentadilla dominadas snatch clean remo peso press push jerk squat kipping pull ups up toes to bar butterfly handstand crossfit crosstraining cross training wod hspu t2b box".split(
    " ",
  ),
);

function cleanHook(input: string | null) {
  const hook = input
    ?.normalize("NFKC")
    .replace(/[“”«»"]/g, "'")
    .trim();
  if (
    !hook ||
    hook.length > 180 ||
    hook.length < 10 ||
    !/^[a-záéíóúüñ0-9¿?¡!,.'’ -]+$/i.test(hook) ||
    /[a-z]\.[a-z]|\d{3}|(?:\d[ .-]*){5}/i.test(hook)
  )
    return;
  const normalized = key(hook);
  if (!topic.test(normalized) || exclude.test(normalized)) return;
  for (const word of hook.match(/[a-záéíóúüñ0-9]+/gi) ?? []) {
    if (/[A-ZÁÉÍÓÚÜÑ]/.test(word) && !common.has(key(word))) return;
  }
  return hook.replace(/ +/g, " ");
}

// Percentil empírico de cada señal, con el mismo valor para empates. El
// alcance aporta 50%, los compartidos y guardados por alcance 25% cada uno.
// El denominador suavizado evita premiar ratios sobre muestras diminutas.
// Una señal no observada no suma puntos. En la salida permanece como null.
export function rankReferences(input: TrialReference[]): TrialReference[] {
  const candidates = input.flatMap(({ hook, reach, shares, saves }) => {
    const clean = cleanHook(hook);
    if (
      !clean ||
      !Number.isSafeInteger(reach) ||
      reach <= 0 ||
      [shares, saves].some((n) => n !== null && (!Number.isSafeInteger(n) || n < 0))
    )
      return [];
    return [{ hook: clean, reach, shares, saves }];
  });
  const percentile = (signal: (r: TrialReference) => number | null) => {
    const data = candidates.map(signal).filter((n): n is number => n !== null);
    return (r: TrialReference) => {
      const v = signal(r);
      if (v === null || v === 0) return 0;
      return data.filter((n) => n <= v).length / data.length;
    };
  };
  const reach = percentile((x) => x.reach);
  const shares = percentile((x) => (x.shares === null ? null : x.shares / (x.reach + 500)));
  const saves = percentile((x) => (x.saves === null ? null : x.saves / (x.reach + 500)));
  const ranked = candidates
    .map((r) => ({ r, score: 2 * reach(r) + shares(r) + saves(r) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.r.reach - a.r.reach ||
        a.r.hook.localeCompare(b.r.hook, "es") ||
        (b.r.shares ?? -1) - (a.r.shares ?? -1) ||
        (b.r.saves ?? -1) - (a.r.saves ?? -1),
    );
  const unique = new Map<string, TrialReference>();
  for (const { r } of ranked) {
    const id = key(r.hook);
    if (!unique.has(id)) unique.set(id, r);
    if (unique.size === 8) break;
  }
  return [...unique.values()];
}

type Publication = {
  id: string;
  owner?: { id?: string };
  username?: string;
  media_product_type: string;
  timestamp: string;
};

// ContentPiece no guarda el propietario ni la fecha efectiva de publicación.
// Meta confirma ambos antes de cruzar los IDs. No se piden captions ni comentarios.
async function published(now: Date) {
  const ids = new Map<string, number>(),
    { token, igUserId } = metaConfig();
  const version = process.env.META_GRAPH_VERSION || "v27.0";
  if (!numeric.test(igUserId) || !token.trim() || !/^v\d+\.\d+$/.test(version)) return ids;
  const start = firstReferenceDay(now);
  const signal = AbortSignal.timeout(5000);
  let after: string | undefined;
  for (let page = 0; page < 5; page++) {
    const url = new URL(`https://graph.facebook.com/${version}/${igUserId}/media`);
    url.searchParams.set("fields", "id,username,owner,media_product_type,timestamp");
    url.searchParams.set("limit", "100");
    if (after) url.searchParams.set("after", after);
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (data.error || !Array.isArray(data.data)) throw new Error();
    let older = false;
    for (const media of data.data as Publication[]) {
      const time = Date.parse(media.timestamp);
      if (!Number.isFinite(time) || time > now.getTime()) continue;
      if (localDay(new Date(time)) < start) {
        older = true;
        continue;
      }
      if (
        media.media_product_type === "REELS" &&
        typeof media.id === "string" &&
        numeric.test(media.id) &&
        media.username?.toLowerCase() === "fisiofitcross" &&
        (!media.owner?.id || media.owner.id === igUserId)
      )
        ids.set(media.id, time);
    }
    const next = data.paging?.cursors?.after;
    if (older || !data.paging?.next || typeof next !== "string" || !next || after === next) break;
    after = next;
  }
  return ids;
}

type DB = Pick<Prisma.TransactionClient, "contentPiece" | "ad">;
export async function trialReferences(db: DB, now = new Date()): Promise<TrialReference[]> {
  try {
    const publications = await published(now);
    if (!publications.size) return [];
    const rows = await db.contentPiece.findMany({
      where: {
        igMediaId: { in: [...publications.keys()] },
        format: { in: ["reel", "value_reel"] },
        status: "published",
        assignedCaseId: null,
        consentSigned: false,
        NOT: { goals: { contains: "convertir" } },
        hook: { not: null },
        metricsReach: { gt: 0 },
      },
      select: {
        igMediaId: true,
        hook: true,
        metricsReach: true,
        metricsShares: true,
        metricsSaves: true,
        metricsFilledAt: true,
        finalFileUrl: true,
      },
    });
    if (!rows.length) return [];
    // Los anuncios tienen su propio modelo. Se descartan coincidencias de
    // gancho o archivo. No existe un indicador de promoción externa por reel.
    const hooks = rows.flatMap((r) => (r.hook ? [r.hook] : []));
    const files = rows.flatMap((r) => (r.finalFileUrl ? [r.finalFileUrl] : []));
    const ads = await db.ad.findMany({
      where: { OR: [{ hook: { in: hooks } }, { finalFileUrl: { in: files } }] },
      select: { hook: true, finalFileUrl: true },
    });
    const paidHooks = new Set(ads.map((a) => a.hook)),
      paidFiles = new Set(ads.map((a) => a.finalFileUrl).filter(Boolean));
    const seen = new Set<string>(),
      duplicates = new Set<string>();
    for (const { igMediaId: id } of rows)
      if (id) {
        if (seen.has(id)) duplicates.add(id);
        seen.add(id);
      }
    return rankReferences(
      rows.flatMap((r) => {
        const id = r.igMediaId,
          at = id && publications.get(id);
        if (
          !id ||
          !at ||
          duplicates.has(id) ||
          !r.hook ||
          !r.metricsReach ||
          paidHooks.has(r.hook) ||
          paidFiles.has(r.finalFileUrl)
        )
          return [];
        if (r.metricsFilledAt && (r.metricsFilledAt.getTime() < at || r.metricsFilledAt > now)) return [];
        return [{ hook: r.hook, reach: r.metricsReach, shares: r.metricsShares, saves: r.metricsSaves }];
      }),
    );
  } catch {
    // Las referencias enriquecen el lote. No bloquean el piloto si faltan.
    return [];
  }
}
