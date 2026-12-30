import { createHash } from "node:crypto";
import { z } from "zod";
import { prisma } from "./prisma";
import { BufferError, graph, type Channel } from "./buffer-transport";

const token = z.string().min(1).max(256);
const target = { id: token, version: z.string().regex(/^[a-f0-9]{64}$/) };
const command = z.discriminatedUnion("op", [
  z.object({ op: z.literal("comments"), after: z.string().min(1).max(4096).optional() }).strict(),
  z.object({ op: z.literal("suggest"), ...target }).strict(),
  z
    .object({
      op: z.literal("reply"),
      ...target,
      text: z
        .string()
        .trim()
        .min(1)
        .max(150)
        .regex(/^[^\u0000-\u001f\u007f]+$/u),
      confirmed: z.literal(true),
    })
    .strict(),
]);

const fields =
  "id channelId organizationId serviceType parentId status text isOwnEngagement author{username} publicUrl publishedAt ... on Comment{isDeleted isHidden postId}";
const inboxQuery =
  "query SocialInbox($input:EngagementInboxByChannelIdsInput!,$after:String){engagementInboxByChannelIds(input:$input,first:25,after:$after){edges{node{" +
  fields +
  "}} pageInfo{endCursor hasNextPage}}}";
const refreshQuery =
  "query SocialComment($input:EngagementByIdInput!){engagementById(input:$input){" + fields + "}}";
const replyMutation =
  "mutation SocialReply($input:ReplyToEngagementInput!){replyToEngagement(input:$input){__typename ... on ReplyToEngagementSuccess{engagement{id status}}}}";
type PublicComment = {
  id: string;
  channelId: string;
  organizationId: string;
  serviceType: string;
  isOwnEngagement: boolean;
  isDeleted: boolean;
  isHidden: boolean;
  status: string;
  text: string | null;
  postId: string;
  parentId: string | null;
  author: { username: string };
  publicUrl: string;
  publishedAt: string | null;
};
type Page = {
  edges: { node: PublicComment }[];
  pageInfo: { endCursor: string | null; hasNextPage: boolean };
};

const digest = (...parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const receipt = (c: PublicComment) => digest(c.serviceType, c.channelId, c.id);
const version = (c: PublicComment) =>
  digest(c.channelId, c.id, c.postId, c.parentId, c.author.username, c.text, c.publishedAt);
const eligible = (channel: Channel, c: PublicComment) =>
  c &&
  c.channelId === channel.id &&
  c.organizationId === channel.org &&
  c.serviceType === channel.service &&
  c.status === "unreplied" &&
  c.isDeleted === false &&
  c.isHidden === false &&
  c.isOwnEngagement === false &&
  !!c.id &&
  typeof c.author?.username === "string" &&
  !!c.text?.trim();
function socialLink(value: string, service: Channel["service"]) {
  try {
    const u = new URL(value);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      (service === "youtube"
        ? ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]
        : ["tiktok.com", "www.tiktok.com", "m.tiktok.com"]
      ).includes(u.hostname)
    )
      return u.href;
  } catch {}
  return null;
}

// Clasificar aquí. Solo las intenciones cerradas, nunca el comentario, el autor,
// el historial, el enlace ni el identificador, pueden entrar en la petición de IA.
const intentions = {
  programa: [
    "Busca ayuda individual. Dile que ahí puede ver cómo trabajamos y hablar directamente con el equipo. Añadimos la dirección al final.",
    "Aquí tienes cómo trabajamos y el botón para hablar con el equipo por WhatsApp en privado.",
  ],
  gracias: ["Agradece el vídeo.", "¡Gracias a ti por verlo! Me alegro de que te sirva 💪🏾"],
  interes: [
    "Pide información sobre el servicio. Aclara si busca el reto o el acompañamiento.",
    "¿Te interesa el reto o quieres saber cómo trabajamos contigo en el programa?",
  ],
  precio: [
    "Pregunta por el precio. Aclara qué opción le interesa. No indiques importes.",
    "¿Preguntas por el reto gratuito o por el programa de acompañamiento?",
  ],
  reto: [
    "Quiere el reto gratuito RECUPERA. Indícale que abra esta dirección en el navegador para apuntarse. Nosotros añadiremos la dirección.",
    "¡Vamos! Para apuntarte, escribe esta dirección en el navegador.",
  ],
} as const;
function intent(text: string) {
  const s = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[¿?¡!,.\s🙏🙌👏🔥💪⚡❤️👍🏻🏼🏽🏾🏿]+/gu, " ")
    .trim();
  if (
    /^(?:recupera|reto recupera|quiero el reto|me apunto al reto|quiero apuntarme al reto|como me apunto al reto|quiero participar en el reto|me pasas el enlace del reto|recupera por favor|recupera porfa|quiero info del reto|info del reto|cuanto cuesta el reto|precio del reto)$/.test(
      s,
    )
  )
    return "reto";
  if (/^(?:gracias|muchas gracias|gracias por el video|mil gracias|me ha servido mucho)$/.test(s))
    return "gracias";
  if (/^(?:precio|cuanto cuesta|cuanto vale|que precio tiene)$/.test(s)) return "precio";
  if (
    /^(?:programa|precio del programa|que precio tiene el programa|cuanto cuesta el programa|me interesa el programa|busco ayuda individual|quiero mas informacion del programa|quiero informacion del programa|como puedo trabajar con vosotros|como puedo trabajar contigo|como contacto con vosotros|como os contacto|trabajais online|como trabajais|quiero hablar con el equipo|quiero una valoracion)$/.test(
      s,
    )
  )
    return "programa";
  if (
    /^(?:info|informacion|me interesa|quiero informacion|como funciona|quiero saber mas|mas info|me pasas info|como me apunto|quiero mas info|me interesa info|podrias darme mas informacion|me podeis dar mas informacion)$/.test(
      s,
    )
  )
    return "interes";
  return null;
}
const kindSchema = z.enum(["reto", "interes", "programa", "precio", "gracias"]);
export async function registrationAvailable() {
  const row = await prisma.landingConfig.findUnique({
    where: { id: "launch-recupera-2027" },
    select: { content: true },
  });
  return !!row && JSON.parse(row.content).registrationOpen === true;
}
export async function manualSuggestion(value: unknown) {
  const kind = kindSchema.safeParse(value);
  if (!kind.success) throw new BufferError("Elige el motivo de la consulta.");
  return propose(kind.data);
}
async function propose(kind: keyof typeof intentions) {
  if (kind === "reto" && !(await registrationAvailable()))
    return {
      source: "estado del reto",
      text: "Ahora mismo las inscripciones de RECUPERA están cerradas. ¡Gracias por el interés! 💪🏾",
    };
  const address =
    kind === "reto"
      ? " app.fisiofitteam.com/reto"
      : kind === "programa"
        ? " app.fisiofitteam.com/metodo"
        : "";
  const [context, base] = intentions[kind];
  const fallback = { text: base + address, source: "plantilla" };
  const secret = process.env.ANTHROPIC_API_KEY;
  if (!secret) return fallback;
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: { "Content-Type": "application/json", "anthropic-version": "2023-06-01", "x-api-key": secret },
      body: JSON.stringify({
        model: "claude-haiku-4-5",
        max_tokens: 110,
        system:
          "Escribe una respuesta pública breve como Ales de FisioFitCross. Español de España, de tú, cercano, directo, sin comillas, etiquetas ni saludos genéricos. Máximo 95 caracteres. Devuelve solo la frase. No pidas datos personales, de salud ni de contacto. No ofrezcas consejos de salud, diagnósticos, resultados, mensajes privados ni enlaces. Nada de suponer que se ha enviado algo o que el reto sigue abierto.",
        messages: [{ role: "user", content: context }],
      }),
    });
    if (!response.ok) return fallback;
    const value = await response.json();
    const text = value?.content?.[0]?.text?.trim();
    if (
      value.stop_reason !== "end_turn" ||
      typeof text !== "string" ||
      text.length < 5 ||
      text.length > 95 ||
      /[\r\n\d@#:\/]|\.com|www|privad|mensaje|\bdm\b|envi|correo|tel[eé]fono|contacto|datos|enlace|perfil|lesi[oó]n|dolor|s[ií]ntoma|diagn[oó]stico|tratamiento|whats|escr[ií]be|cu[eé]ntame/iu.test(
        text,
      )
    )
      return fallback;
    if (kind === "reto" && !/navegador|direcci[oó]n|formulario/i.test(text)) return fallback;
    if (kind === "programa" && !/trabajamos|equipo/i.test(text)) return fallback;
    const copy = text + address;
    return { text: copy, source: "Claude" };
  } catch {
    return fallback;
  }
}

const attempted = "Ya se intentó responder a este comentario. Compruébalo en el canal antes de continuar.";
export async function comments(
  key: string,
  channel: Channel,
  body: unknown,
  beforeSend?: () => Promise<boolean>,
): Promise<object> {
  const validated = command.safeParse(body);
  if (
    !validated.success ||
    !key ||
    !["tiktok", "youtube"].includes(channel?.service) ||
    !channel.id ||
    !channel.org ||
    channel.blocked
  )
    throw new BufferError("Comprueba la conexión del canal y los datos de la solicitud.");
  const op = validated.data;
  if (op.op === "comments") {
    const input = {
      organizationId: channel.org,
      channelIds: [channel.id],
      engagementType: "comment",
      filters: { status: "unreplied" },
    };
    const page = await graph<{ engagementInboxByChannelIds: Page }>(key, inboxQuery, {
      input,
      after: op.after ?? null,
    })
      .then((x) => x.engagementInboxByChannelIds)
      .catch(() => null);
    if (!page?.edges || !page.pageInfo)
      throw new BufferError(
        "No se pudieron leer los comentarios. Revisa el permiso engagements:read en Buffer. En YouTube, actualiza la conexión desde Canales de Buffer.",
      );
    const items = page.edges.map((e) => e.node).filter((c) => eligible(channel, c));
    const locks = items.length
      ? await prisma.bufferReplyLock.findMany({
          where: { id: { in: items.map(receipt) } },
          select: { id: true },
        })
      : [];
    const seen = new Set(locks.map((x) => x.id));
    return {
      items: items.map((c) => ({
        id: c.id,
        version: version(c),
        topLevel: c.parentId === null,
        author: c.author.username,
        text: c.text,
        url: socialLink(c.publicUrl, channel.service),
        kind: intent(c.text!),
        publishedAt: c.publishedAt,
        locked: seen.has(receipt(c)),
        canSuggest: !!intent(c.text!),
      })),
      after: page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null,
    };
  }
  const input = { engagementId: op.id, engagementType: "comment" };
  const c = await graph<{ engagementById: PublicComment }>(key, refreshQuery, { input })
    .then((x) => x.engagementById)
    .catch(() => null);
  if (!c || !eligible(channel, c) || c.id !== op.id || version(c) !== op.version)
    throw new BufferError(
      "No se pudo confirmar que el comentario siga pendiente y sin cambios. Actualiza la bandeja.",
    );
  const id = receipt(c);
  if (op.op === "suggest") {
    if (await prisma.bufferReplyLock.findUnique({ where: { id } })) throw new BufferError(attempted, true);
    const kind = intent(c.text!);
    if (!kind) throw new BufferError("Este comentario requiere revisión personal.");
    return propose(kind);
  }

  if (/fisiofitteam\.com\/reto/i.test(op.text) && !(await registrationAvailable()))
    throw new BufferError("Las inscripciones de RECUPERA están cerradas. Actualiza el borrador.");
  if (beforeSend && (c.parentId !== null || !(await beforeSend())))
    throw new BufferError("Se ha detenido el envío.");
  // Una reserva única antes de cualquier envío. Nunca se libera por un timeout,
  // aunque Buffer todavía muestre el comentario pendiente.
  try {
    await prisma.bufferReplyLock.create({ data: { id } });
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002") throw new BufferError(attempted, true);
    throw new BufferError("No se ha podido reservar la respuesta. No se ha enviado.");
  }
  type Result = { replyToEngagement: { __typename: string; engagement?: { id: string; status: string } } };
  const result = await graph<Result>(key, replyMutation, { input: { ...input, text: op.text } })
    .then((x) => x.replyToEngagement)
    .catch(() => null);
  if (result?.__typename === "LimitReachedError")
    throw new BufferError("Has alcanzado el límite de respuestas. Revisa el comentario en el canal.", true);
  if (result?.__typename === "VoidMutationError")
    throw new BufferError(
      "Buffer ha rechazado la respuesta. Revisa los permisos y el comentario en el canal.",
      true,
    );
  if (result?.__typename !== "ReplyToEngagementSuccess" || result.engagement?.id !== c.id)
    throw new BufferError(
      "Buffer no confirmó el resultado. Revisa la red social. La app no repetirá el envío.",
      true,
    );
  return { accepted: true };
}
