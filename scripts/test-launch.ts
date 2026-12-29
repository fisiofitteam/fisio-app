import assert from "node:assert/strict";
import Module from "node:module";
import { NextRequest } from "next/server";
import { createHash, scryptSync } from "node:crypto";
import { calendarDays } from "../components/launch/whatsappMessages";
import {
  ACTIVITIES,
  type Answers,
  NO_CLASS_QUESTION,
  answerText,
  CLASS_DATE,
  DEFAULT_CONFIG,
  CAMPAIGN,
  SEEN_COOKIE,
  AUDIENCE_END,
  isOpen,
  validateAnswers,
  videoSource,
  configSchema,
} from "../lib/launch/contracts";
// Exercise actual route handlers with an isolated in-memory store. No live records or mail.
globalThis.fetch = async () => {
  throw Error("Network disabled in launch tests");
};
const RealDate = Date;
let clock = RealDate.parse("2027-01-04T10:00:00+01:00");
class ClockDate extends RealDate {
  constructor(value?: any) {
    super(value === undefined ? clock : value);
  }
  static now() {
    return clock;
  }
}
globalThis.Date = ClockDate as DateConstructor;
const at = (date: string) => {
  clock = RealDate.parse(date);
};
const jar = new Map<string, string>();
let requestHeaders = new Headers();
const rates = new Map<string, any>();
const messages: any[] = [];
let serial = 0;
let actor: any = null;
let patientIdentity: any = null;
let wodIdentity: any = null;
const rows: Record<string, Map<string, any>> = Object.fromEntries(
  [
    "launchAccount",
    "launchSession",
    "launchEnrollment",
    "launchResponse",
    "patient",
    "publicWodProfile",
  ].map((k) => [k, new Map()]),
);
function matches(row: any, where: any): boolean {
  return Object.entries(where || {}).every(([key, v]: [string, any]) => {
    if (v === undefined) return true;
    if (key.includes("_")) return matches(row, v);
    if (v && typeof v === "object" && !(v instanceof RealDate)) {
      if ("equals" in v)
        return v.mode === "insensitive"
          ? row[key]?.toLowerCase() === v.equals.toLowerCase()
          : row[key] === v.equals;
      if ("gt" in v) return row[key] > v.gt;
      if ("lte" in v) return row[key] <= v.lte;
      if ("lt" in v) return row[key] < v.lt;
    }
    return row[key] === v;
  });
}
const unique: Record<string, string[][]> = {
  launchAccount: [["email"], ["patientId"], ["wodProfileId"], ["resetHash"]],
  launchSession: [["tokenHash"]],
  launchEnrollment: [["campaignId", "accountId"]],
  launchResponse: [["enrollmentId", "activityId"]],
};
function checkUnique(model: string, data: any, id?: string) {
  for (const row of rows[model].values())
    if (
      row.id !== id &&
      (unique[model] || []).some((keys) =>
        keys.every((k) => data[k] != null && data[k] === row[k]),
      )
    )
      throw Object.assign(Error("unique"), { code: "P2002" });
}
function expand(model: string, row: any, include: any): any {
  if (!row) return null;
  const result = { ...row };
  if (include?.account)
    result.account = { ...rows.launchAccount.get(row.accountId) };
  if (include?.responses)
    result.responses = [...rows.launchResponse.values()]
      .filter((r) => r.enrollmentId === row.id)
      .map((r) => ({ ...r }));
  return result;
}
const db: any = {};
for (const model of Object.keys(rows))
  db[model] = {
    create: async ({ data }: any) => {
      checkUnique(model, data);
      const row = {
        id: `${model}-${++serial}`,
        createdAt: new ClockDate(),
        updatedAt: new ClockDate(),
        passwordHash: null,
        patientId: null,
        wodProfileId: null,
        resetHash: null,
        resetExpiresAt: null,
        welcomeCompletedAt: null,
        whatsappClicked: false,
        fromLanding: false,
        completedAt: null,
        ...data,
      };
      rows[model].set(row.id, row);
      return { ...row };
    },
    findUnique: async ({ where, include }: any) =>
      expand(
        model,
        [...rows[model].values()].find((r) => matches(r, where)),
        include,
      ),
    findFirst: async ({ where, include }: any) =>
      expand(
        model,
        [...rows[model].values()].find((r) => matches(r, where)),
        include,
      ),
    findMany: async ({ where, select, include, skip = 0, take = 1000 }: any) =>
      [...rows[model].values()]
        .filter((r) => matches(r, where))
        .slice(skip, skip + take)
        .map((r) => expand(model, r, include || select)),
    count: async ({ where }: any) =>
      [...rows[model].values()].filter((r) => matches(r, where)).length,
    update: async ({ where, data }: any) => {
      const row = [...rows[model].values()].find((r) => matches(r, where));
      assert(row);
      checkUnique(model, { ...row, ...data }, row.id);
      Object.assign(row, data);
      return { ...row };
    },
    updateMany: async ({ where, data }: any) => {
      const list = [...rows[model].values()].filter((r) => matches(r, where));
      for (const row of list) {
        checkUnique(model, { ...row, ...data }, row.id);
        Object.assign(row, data);
      }
      return { count: list.length };
    },
    deleteMany: async ({ where }: any) => {
      const list = [...rows[model].values()].filter((r) => matches(r, where));
      for (const row of list) rows[model].delete(row.id);
      return { count: list.length };
    },
  };
const counters = new Map<
  string,
  { campaignId: string; views: number; visitors: number }
>();
db.launchAudience = {
  findUnique: async ({ where }: any) => counters.get(where.campaignId) ?? null,
  upsert: async ({ where, create, update }: any) => {
    const row = counters.get(where.campaignId);
    if (!row) {
      counters.set(where.campaignId, create);
      return create;
    }
    row.views += update.views.increment;
    row.visitors += update.visitors.increment;
    return row;
  },
};
db.launchEnrollment.upsert = async ({ where, create, update }: any) => {
  const row = await db.launchEnrollment.findUnique({ where });
  return row
    ? db.launchEnrollment.update({ where: { id: row.id }, data: update })
    : db.launchEnrollment.create({ data: create });
};
let config = {
  ...DEFAULT_CONFIG,
  activityVideos: { ...DEFAULT_CONFIG.activityVideos },
};
const messageRows = new Map<string, { id: string; content: string }>();
db.landingConfig = {
  findUnique: async ({ where }: any) =>
    where.id === "launch-recupera-2027"
      ? { content: JSON.stringify(config) }
      : (messageRows.get(where.id) ?? null),
  findMany: async ({ where }: any) =>
    [...messageRows.values()].filter((row) =>
      row.id.startsWith(where.id.startsWith),
    ),
  create: async ({ data }: any) => {
    assert(data.id.includes(":whatsapp:"));
    if (messageRows.has(data.id))
      throw Object.assign(Error("unique"), { code: "P2002" });
    messageRows.set(data.id, { ...data });
    return { ...data };
  },
  updateMany: async ({ where, data }: any) => {
    const row = messageRows.get(where.id);
    if (!row || row.content !== where.content) return { count: 0 };
    messageRows.set(row.id, { ...row, ...data });
    return { count: 1 };
  },
  upsert: async ({ create }: any) => {
    assert.equal(create.id, "launch-recupera-2027");
    config = JSON.parse(create.content);
    return {};
  },
};
db.publicWodRateLimit = {
  upsert: async ({ where, create }: any) => {
    const row = rates.get(where.key);
    if (row) {
      row.count++;
      return row;
    }
    rates.set(where.key, create);
    return create;
  },
  deleteMany: async () => ({ count: 0 }),
};
let tail = Promise.resolve();
db.$transaction = (fn: any) => {
  const run = tail.then(() => fn(db));
  tail = run.catch(() => {});
  return run;
};
const original = (Module as any)._load;
(Module as any)._load = function (name: string, ...args: any[]) {
  if (name === "next/headers")
    return {
      headers: () => requestHeaders,
      cookies: () => ({
        get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined),
        has: (k: string) => jar.has(k),
        set: (k: string, v: string) => jar.set(k, v),
      }),
    };
  if (name.endsWith("/lib/prisma") || name.endsWith("/lib/prisma.ts"))
    return { prisma: db };
  if (name.endsWith("/lib/auth") || name.endsWith("/lib/auth.ts"))
    return {
      getSessionUser: async () =>
        patientIdentity ? { kind: "patient", patient: patientIdentity } : null,
      getActiveProfessional: async () => actor,
      hasAnyRole: (u: any, rs: string[]) => rs.includes(u.role),
      verifyPassword: (password: string, hash: string) => {
        const [salt, value] = hash.split(":");
        return scryptSync(password, salt, 64).toString("hex") === value;
      },
    };
  if (name.endsWith("/launch/email") || name.endsWith("/launch/email.ts"))
    return {
      sendLaunchReset: async (email: string, key: string) => {
        messages.push({ email, key });
        return true;
      },
    };
  if (name === "resend") throw Error("Live mail forbidden");
  return original.call(this, name, ...args);
};
const origin = "https://app.fisiofitteam.com";
const req = (
  path: string,
  data?: any,
  method = "POST",
  requestOrigin = origin,
) =>
  new NextRequest(origin + path, {
    method,
    headers: {
      origin: requestOrigin,
      "content-type": "application/json",
      "x-real-ip": "127.0.0.1",
    },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
async function main() {
  const access = await import("../app/api/reto-recupera/access/route");
  const activity = await import("../app/api/reto-recupera/activity/route");
  const { countLandingView } = await import("../lib/launch/visits");
  const report = await import("../app/api/launch-admin/metrics/route");
  const { defaultReading, buildMetrics } =
    await import("../lib/launch/metrics");
  const stats = (b: any = {}) =>
    report.POST(req("/api/launch-admin/metrics", b));
  const session = await import("../app/api/reto-recupera/route");
  const admin = await import("../app/api/launch-admin/route");
  const whatsapp = await import("../app/api/launch-admin/whatsapp/route");
  const server = await import("../lib/launch/server");
  const passwords = await import("../lib/public-wod/passwords");
  const { middleware } = await import("../middleware");
  const postAccess = (data: any, requestOrigin = origin) =>
    access.POST(req("/api/reto-recupera/access", data, "POST", requestOrigin));
  const postActivity = (data: any) =>
    activity.POST(req("/api/reto-recupera/activity", data));
  const signup = {
    action: "register",
    name: "Atleta Uno",
    email: "ONE@EXAMPLE.TEST",
    password: "Una frase de prueba 2027",
    consent: true,
  };
  assert.equal((await postAccess(signup)).status, 403, "Closed registration");
  function loadDocument(
    extra: Record<string, string> = {},
    method = "GET",
    enrolled = false,
  ) {
    const res = middleware(
      new NextRequest(origin + "/reto-recupera/registro", {
        method,
        headers: {
          accept: "text/html,application/xhtml+xml",
          "user-agent": "Mozilla/5.0 (iPhone) Instagram 390.0",
          "sec-fetch-dest": "document",
          "x-recupera-document": "1",
          ...extra,
        },
      }),
    );
    requestHeaders = new Headers({
      "x-recupera-document":
        res.headers.get("x-middleware-request-x-recupera-document") || "",
    });
    return countLandingView(config.registrationOpen, enrolled);
  }
  assert.equal(await loadDocument(), false);
  assert.equal(counters.size, 0, "Closed registration");
  assert.equal((await stats()).status, 401);
  const { whatsappUrl: _, ...oldConfig } = config;
  assert.equal(configSchema.parse(oldConfig).whatsappUrl, "");
  const invitation =
    "https://chat.whatsapp.com/ExampleGroupInvite2027?mode=ac_t";
  assert.equal(
    configSchema.parse({ ...config, whatsappUrl: invitation }).whatsappUrl,
    invitation,
  );
  for (const bad of [
    "https://chat.whatsapp.com.example.test/fake",
    "https://chat.whatsapp.com@other.test/ExampleGroupInvite2027",
    "https://wa.me/123",
    "javascript:alert(1)",
    "https://chat.whatsapp.com/",
  ]) {
    assert(!configSchema.safeParse({ ...config, whatsappUrl: bad }).success);
  }
  config.whatsappUrl = invitation;
  assert.equal((await postActivity({ action: "whatsapp" })).status, 401);
  config.registrationOpen = true;
  actor = { role: "ceo", isManager: true };
  assert.equal(await loadDocument(), false);
  assert.equal(counters.size, 0, "Team excluded");
  actor = null;
  for (const [k, v] of [
    ["rsc", "1"],
    ["next-router-prefetch", "1"],
    ["x-middleware-prefetch", "1"],
    ["purpose", "prefetch"],
    ["sec-purpose", "prefetch;prerender"],
    ["user-agent", "facebookexternalhit/1.1"],
    ["user-agent", "WhatsApp/2.0"],
    ["user-agent", "Googlebot/2.1"],
    ["user-agent", "meta-externalagent/1.1"],
    ["sec-fetch-dest", "image"],
    ["accept", "text/x-component"],
  ])
    assert.equal(await loadDocument({ [k]: v }), false, k + " " + v);
  assert.equal(await loadDocument({}, "HEAD"), false);
  assert.equal(await loadDocument({}, "POST"), false);
  assert.equal(counters.size, 0, "No automatic or internal traffic");
  assert.equal(await loadDocument(), true);
  assert.equal(jar.size, 0, "No visitor token issued");
  assert.deepEqual(counters.get(CAMPAIGN), {
    campaignId: CAMPAIGN,
    views: 1,
    visitors: 1,
  });
  jar.set(SEEN_COOKIE, "1");
  assert.equal(await loadDocument(), false);
  assert.equal(await loadDocument(), false);
  assert.deepEqual(counters.get(CAMPAIGN), {
    campaignId: CAMPAIGN,
    views: 3,
    visitors: 1,
  });
  jar.clear();
  jar.set("ff-recupera-2027-choice", "v1.no");
  assert.equal(await loadDocument(), false, "No marker after previous refusal");
  jar.clear();
  assert.equal(
    await loadDocument({ "sec-fetch-dest": "" }),
    true,
    "Browser without fetch metadata",
  );
  assert.deepEqual(counters.get(CAMPAIGN), {
    campaignId: CAMPAIGN,
    views: 5,
    visitors: 2,
  });
  const realUpsert = db.launchAudience.upsert;
  db.launchAudience.upsert = async () => {
    throw Error("offline");
  };
  const warn = console.warn;
  let warnings = 0;
  try {
    console.warn = () => {
      warnings++;
    };
    assert.equal(
      await loadDocument(),
      false,
      "Counter failure does not break landing",
    );
    assert.equal(warnings, 1);
  } finally {
    db.launchAudience.upsert = realUpsert;
    console.warn = warn;
  }
  counters.set("different-campaign", {
    campaignId: "different-campaign",
    views: 40,
    visitors: 30,
  });

  assert.equal((await postAccess(signup, "https://attacker.test")).status, 403);
  assert.equal((await postAccess({ ...signup, consent: false })).status, 400);
  assert.equal(
    (await postAccess({ ...signup, password: "short" })).status,
    400,
  );
  assert.equal((await postActivity({ action: "welcome" })).status, 401);
  let anon = await (await session.GET()).json();
  assert(!anon.enrolled);
  assert(!JSON.stringify(anon).includes(invitation));
  assert(
    anon.activities.every(
      (a: any) => !a.questions.length && !a.video && !a.response,
    ),
  );
  assert.equal((await postAccess({ ...signup, landing: true })).status, 201);
  assert.equal([...rows.launchEnrollment.values()][0].fromLanding, true);
  assert.equal(await loadDocument({}, "GET", true), false);
  assert.deepEqual(
    counters.get(CAMPAIGN),
    { campaignId: CAMPAIGN, views: 5, visitors: 2 },
    "Neither signup nor subsequent confirmation opens change the audience",
  );
  const keyOne = jar.get(server.COOKIE)!;
  const accountOne = [...rows.launchAccount.values()][0];
  assert.equal(accountOne.email, "one@example.test");
  assert.notEqual(accountOne.passwordHash, signup.password);
  let state = await (await session.GET()).json();
  assert(state.enrolled);
  assert.equal(state.whatsappUrl, invitation);
  config.whatsappUrl = "";
  assert.equal((await postActivity({ action: "whatsapp" })).status, 409);
  config.whatsappUrl = invitation;
  for (let i = 0; i < 2; i++)
    assert.equal((await postActivity({ action: "whatsapp" })).status, 200);
  assert.equal(
    (await session.GET().then((r) => r.json())).welcomeCompleted,
    false,
  );
  assert(state.activities.every((a: any) => a.locked));
  assert(!JSON.stringify(state).includes(accountOne.passwordHash));
  assert(!JSON.stringify(state).includes(keyOne));
  assert.equal((await postActivity({ action: "welcome" })).status, 200);
  assert((await (await session.GET()).json()).welcomeCompleted);
  const save = {
    action: "save",
    activityId: ACTIVITIES[0].id,
    answers: { movement: "Snatch" },
    step: 0,
    revision: 0,
    complete: false,
  };
  assert.equal((await postActivity(save)).status, 423);
  assert.equal(
    (await postActivity({ ...save, now: "2027-01-15", preview: true })).status,
    400,
    "No client clock/preview bypass",
  );
  at("2027-01-10T22:59:59.999Z");
  assert.equal((await postActivity(save)).status, 423);
  at("2027-01-10T23:00:00.000Z");
  assert.equal(
    (await postActivity(save)).status,
    200,
    "Opens at Madrid midnight",
  );
  state = await (await session.GET()).json();
  assert(!state.activities[0].locked);
  assert.equal(state.activities[0].response.answers.movement, "Snatch");
  assert.equal(state.activities[0].response.revision, 1);
  assert(state.activities[1].locked);
  assert.equal(
    (await postActivity(save)).status,
    409,
    "Stale first save does not overwrite",
  );
  assert.equal(
    (await postActivity({ ...save, revision: 1, complete: true })).status,
    400,
    "Incomplete submission rejected",
  );
  assert.equal(
    (
      await postActivity({
        ...save,
        revision: 1,
        answers: { tried: ["Todavía nada", "Masaje"] },
      })
    ).status,
    400,
    "Exclusive option enforced",
  );
  assert.equal(
    (
      await postActivity({
        ...save,
        revision: 1,
        answers: {
          obstacles: [
            "Saber por dónde empezar",
            "Adaptar el WOD",
            "Volver a probarlo sin miedo",
            "Saber cuándo avanzar",
          ],
        },
      })
    ).status,
    400,
    "Selection cap enforced",
  );
  assert.equal(
    (await postActivity({ ...save, revision: 1, answers: { madeUp: "x" } }))
      .status,
    400,
  );
  const full = Object.fromEntries(
    ACTIVITIES[0].questions.map((q) => [
      q.id,
      q.type === "multi" ? [q.options![0]] : q.options![0],
    ]),
  );
  const completed = await postActivity({
    ...save,
    answers: full,
    revision: 1,
    step: 5,
    complete: true,
  });
  assert.equal(completed.status, 200);
  assert((await completed.json()).response.completedAt);
  assert.equal(
    (
      await postActivity({
        ...save,
        answers: full,
        revision: 1,
        complete: true,
      })
    ).status,
    409,
  );
  // Two simultaneous saves on one revision: exactly one wins.
  const concurrent = await Promise.all([
    postActivity({ ...save, revision: 2 }),
    postActivity({ ...save, revision: 2 }),
  ]);
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 409]);
  assert.equal(
    (await (await session.GET()).json()).activities[0].response.completedAt,
    null,
    "Editing removes completed status",
  );
  jar.clear();
  rates.clear();
  assert.equal(
    (
      await postAccess({
        ...signup,
        email: "two@example.test",
        name: "Atleta Dos",
      })
    ).status,
    201,
  );
  const keyTwo = jar.get(server.COOKIE)!;
  state = await (await session.GET()).json();
  assert(
    !state.activities[0].response,
    "Separate participant cannot see answers",
  );
  assert.equal(
    (await postActivity({ ...save, revision: 3 })).status,
    409,
    "Cannot update another participant response",
  );
  jar.set(server.COOKIE, keyOne);
  assert.equal(
    (await (await session.GET()).json()).activities[0].response.answers
      .movement,
    "Snatch",
  );
  at("2027-01-13T23:00:00Z");
  state = await (await session.GET()).json();
  assert(
    state.activities.every((a: any) => !a.locked),
    "Late joiners retain earlier activities",
  );
  assert(!state.classOpen);
  config.liveUrl = "https://example.test/live";
  at("2027-01-14T18:29:59Z");
  assert.equal((await (await session.GET()).json()).liveUrl, "");
  at("2027-01-14T18:30:00Z");
  assert.equal((await (await session.GET()).json()).liveUrl, config.liveUrl);
  const putMessage = (body: unknown, from = origin) =>
    whatsapp.PUT(req("/api/launch-admin/whatsapp", body, "PUT", from));
  const welcome = {
    id: "welcome",
    title: "Bienvenida editada",
    text: "¡Hola, equipo! 👋\n\n*Nos vemos el jueves*",
    revision: 0,
  };
  assert.equal((await whatsapp.GET()).status, 401);
  assert.equal((await putMessage(welcome)).status, 401);
  assert.equal(
    (await admin.GET(req("/api/launch-admin", undefined, "GET"))).status,
    401,
  );
  actor = { role: "setter", isManager: false };
  assert.equal((await whatsapp.GET()).status, 403);
  assert.equal((await putMessage(welcome)).status, 403);
  assert.equal((await stats()).status, 403);
  assert.equal(
    (await admin.GET(req("/api/launch-admin", undefined, "GET"))).status,
    403,
  );
  assert.equal(
    (await admin.PUT(req("/api/launch-admin", config, "PUT"))).status,
    403,
  );
  actor = { id: "manager", role: "head_success", isManager: true };
  assert.equal(
    (await putMessage(welcome, "https://other.example")).status,
    403,
  );
  const poll = {
    question: "¿Qué cambiarías primero?",
    options: ["Peso", "Recorrido", "Repeticiones", "Movimiento"],
  };
  const coach = { ...welcome, id: "coach", title: "Encuesta", poll };
  const schedule = { date: "2027-01-15", time: "13:45" };
  const custom = {
    id: "custom-6ca26b74-c838-44e1-aa94-e73342beb1f3",
    title: "Después de la clase",
    text: "¿Qué os lleváis de la clase de ayer?",
    revision: 0,
    schedule,
  };
  for (const invalid of [
    { ...welcome, id: "launch-recupera-2027" },
    { ...welcome, title: "" },
    { ...welcome, text: "  \n " },
    { ...welcome, revision: -1 },
    { ...welcome, poll },
    { ...welcome, id: "coach" },
    { ...coach, poll: { ...poll, question: " " } },
    { ...coach, poll: { ...poll, options: poll.options.slice(1) } },
    { ...coach, poll: { ...poll, options: ["A", "B", "C", ""] } },
    { ...coach, schedule: null },
    { ...custom, id: "custom-invalid" },
    { ...custom, poll },
    { ...custom, schedule: undefined },
    { ...custom, schedule: null },
    { ...custom, schedule: { time: schedule.time } },
    { ...custom, schedule: { date: schedule.date } },
    { ...custom, schedule: { ...schedule, date: "2027-02-29" } },
    { ...custom, schedule: { ...schedule, date: "2027-13-01" } },
    { ...custom, schedule: { ...schedule, time: "24:00" } },
    { ...custom, schedule: { ...schedule, time: "13:60" } },
  ])
    assert.equal((await putMessage(invalid)).status, 400);
  assert.deepEqual(await (await whatsapp.GET()).json(), { overrides: {} });
  const first = (await (await putMessage(welcome)).json()).message;
  assert.deepEqual(first, {
    title: welcome.title,
    text: welcome.text,
    revision: 1,
  });
  assert.equal((await putMessage(welcome)).status, 409);
  const savedPoll = (await (await putMessage(coach)).json()).message;
  assert.deepEqual(savedPoll, { ...first, title: coach.title, poll });
  // Two editors using the same revision cannot overwrite each other.
  const edits = await Promise.all(
    ["Versión A", "Versión B"].map((text) =>
      putMessage({ ...welcome, text, revision: 1 }),
    ),
  );
  assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
  const winner = (await edits.find((r) => r.ok)!.json()).message;
  assert.equal(winner.revision, 2);
  assert.equal(winner.text, edits[0].ok ? "Versión A" : "Versión B");
  assert.equal((await putMessage({ ...welcome, revision: 1 })).status, 409);
  assert.equal(
    (await admin.PUT(req("/api/launch-admin", config, "PUT"))).status,
    200,
  );
  const savedMessages = await whatsapp.GET();
  assert.match(savedMessages.headers.get("cache-control") || "", /no-store/);
  assert.deepEqual(await savedMessages.json(), {
    overrides: { welcome: winner, coach: savedPoll },
  });
  assert.equal(messageRows.size, 2);
  // A new message can coexist with older edits that have no schedule.
  const creates = await Promise.all([putMessage(custom), putMessage(custom)]);
  assert.equal(creates.filter((r) => r.ok).length, 1);
  assert.equal(creates.find((r) => !r.ok)!.status, 409);
  const created = (await creates.find((r) => r.ok)!.json()).message;
  assert.deepEqual(created, {
    title: custom.title,
    text: custom.text,
    revision: 1,
    schedule,
  });
  assert.deepEqual(await (await whatsapp.GET()).json(), {
    overrides: { welcome: winner, coach: savedPoll, [custom.id]: created },
  });
  const pinned = { ...winner, schedule: null };
  const scheduledPoll = { ...savedPoll, schedule };
  const moved = {
    ...created,
    text: "¿Qué habéis podido aplicar ya en el box?",
    schedule: { date: "2027-01-16", time: "09:30" },
  };
  const rescheduled = await Promise.all([
    putMessage({ id: "welcome", ...pinned }),
    putMessage({ id: "coach", ...scheduledPoll }),
    putMessage({ id: custom.id, ...moved }),
  ]);
  assert(rescheduled.every((r) => r.ok));
  assert.equal((await putMessage({ id: custom.id, ...created })).status, 409);
  assert.deepEqual(await (await whatsapp.GET()).json(), {
    overrides: {
      welcome: { ...pinned, revision: 3 },
      coach: { ...scheduledPoll, revision: 2 },
      [custom.id]: { ...moved, revision: 2 },
    },
  });
  assert.equal(messageRows.size, 3);
  // The calendar follows the new dates and retains the template time on old edits.
  const calendar = calendarDays({
    welcome: pinned,
    coach: scheduledPoll,
    "starting-point": first,
    [custom.id]: {
      ...created,
      schedule: { date: "2027-01-14", time: "15:30" },
    },
  });
  assert.deepEqual(
    calendar.map((d) => d.key),
    [
      "welcome",
      "2027-01-10",
      "2027-01-11",
      "2027-01-12",
      "2027-01-13",
      "2027-01-14",
      "2027-01-15",
    ],
  );
  assert.equal(calendar[2].messages[0].schedule?.time, "08:30");
  assert.equal(calendar[2].messages[0].text, first.text);
  assert.deepEqual(
    calendar[5].messages.map((m) => m.id),
    ["class-preview", custom.id, "summary", "live"],
  );
  assert.deepEqual(calendar[6].messages[0].poll, poll);
  const legacyEdit = await putMessage({ ...coach, revision: 2 });
  assert.deepEqual((await legacyEdit.json()).message.schedule, schedule);
  const publicState = await (await session.GET()).json();
  assert.equal(publicState.whatsappUrl, invitation);
  assert(!JSON.stringify(publicState).includes(winner.text));
  assert(!JSON.stringify(publicState).includes(poll.question));
  assert(!JSON.stringify(publicState).includes(moved.text));
  const subset = await (
    await admin.GET(req("/api/launch-admin?config=1", undefined, "GET"))
  ).json();
  assert.deepEqual(Object.keys(subset), ["config"]);
  assert.deepEqual(subset.config, config);
  assert.equal(
    (await stats({ reading: { ...defaultReading, field: "passwordHash" } }))
      .status,
    400,
  );
  assert.equal(
    (
      await report.POST(
        req("/api/launch-admin/metrics", {}, "POST", "https://other.example"),
      )
    ).status,
    403,
  );
  const before = await (await stats()).json();
  assert.equal(before.total, 2);
  assert.equal(before.landing, 1);
  assert.equal(before.whatsapp, 1);
  assert.equal(before.welcome, 1);
  assert.equal(before.visitors, 2);
  assert.equal(before.views, 5);
  assert(!("converted" in before));
  assert.equal(before.started, 1);
  assert.equal(before.activities[0].completed, 0);
  assert.equal(before.reading, null);
  assert.equal(before.activities[0].questions.length, 0);
  const partial = await (await stats({ reading: defaultReading })).json();
  assert.equal(
    partial.activities[0].questions[0].answered,
    0,
    "Draft excluded",
  );
  for (const secret of [
    keyOne,
    SEEN_COOKIE,
    accountOne.email,
    accountOne.name,
    invitation,
    "answersJson",
    "passwordHash",
  ])
    assert(!JSON.stringify(partial).includes(secret));

  assert.equal(
    (await (await admin.GET(req("/api/launch-admin", undefined, "GET"))).json())
      .whatsappClicks,
    1,
  );
  assert.equal(
    (await admin.GET(req("/api/launch-admin", undefined, "GET"))).status,
    200,
  );
  const enrollment = [...rows.launchEnrollment.values()].find(
    (r) => r.accountId === accountOne.id,
  )!;
  const detail = await (
    await admin.GET(
      req("/api/launch-admin?id=" + enrollment.id, undefined, "GET"),
    )
  ).json();
  assert.equal(detail.responses[0].answers.movement, "Snatch");
  assert(!JSON.stringify(detail).includes("passwordHash"));
  const alien = await db.launchEnrollment.create({
    data: { campaignId: "other-campaign", accountId: accountOne.id },
  });
  assert.equal(
    (await admin.GET(req("/api/launch-admin?id=" + alien.id, undefined, "GET")))
      .status,
    404,
    "Campaign boundary",
  );
  await db.launchResponse.create({
    data: {
      enrollmentId: alien.id,
      activityId: ACTIVITIES[2].id,
      completedAt: new Date(),
      answersJson: JSON.stringify({ classQuestion: "Alien campaign" }),
    },
  });
  const classData = await (await stats({ reading: defaultReading })).json();
  assert.equal(classData.total, 2);
  assert.equal(classData.reading.total, 0);
  assert.equal(classData.activities[2].started, 0);
  actor = null;
  jar.clear();
  rates.clear();
  assert.equal(
    (
      await postAccess({
        action: "login",
        email: signup.email,
        password: "wrong",
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await postAccess({
        action: "login",
        email: signup.email,
        password: signup.password,
      })
    ).status,
    200,
  );
  await postAccess({ action: "logout" });
  jar.set(server.COOKIE, keyOne);
  assert.equal(
    (await server.getIdentity())?.account?.id,
    accountOne.id,
    "Other device session survives logout",
  );
  process.env.RESEND_API_KEY = "mock";
  assert.equal(
    (await postAccess({ action: "request-reset", email: signup.email })).status,
    200,
  );
  const reset = messages[0];
  assert(reset);
  assert.equal(
    (
      await postAccess({
        action: "reset",
        key: reset.key,
        password: "Mi nueva frase 2027",
      })
    ).status,
    200,
  );
  assert.equal(
    await server.getIdentity(),
    null,
    "Password reset revokes all challenge sessions",
  );
  assert.equal(
    (
      await postAccess({
        action: "reset",
        key: reset.key,
        password: "Mi nueva frase 2027",
      })
    ).status,
    400,
  );
  // Reuse a WOD account's password without creating a second credential or patient access.
  jar.clear();
  rates.clear();
  const wod = await db.publicWodProfile.create({
    data: {
      loginEmail: "wod@example.test",
      name: "WOD Atleta",
      passwordHash: await passwords.hashPassword(signup.password),
    },
  });
  assert.equal(
    (await postAccess({ ...signup, email: "wod@example.test" })).status,
    409,
  );
  assert.equal(
    (
      await postAccess({
        action: "login",
        email: "wod@example.test",
        password: signup.password,
      })
    ).status,
    200,
  );
  let linked = await server.getIdentity();
  assert.equal(linked?.account?.wodProfileId, wod.id);
  assert.equal(linked?.account?.passwordHash, null);
  assert(!jar.has("fisio-session"), "No paid patient session is minted");
  assert(!(await server.getState()).enrolled);
  assert.equal(
    (await postAccess({ action: "enroll", consent: true })).status,
    200,
  );
  assert((await server.getState()).enrolled);
  // Existing signed-in patient can enroll directly; no password duplication.
  jar.clear();
  rates.clear();
  patientIdentity = {
    id: "patient-one",
    email: "patient@example.test",
    fullName: "Paciente",
  };
  assert.equal(
    (await postAccess({ action: "enroll", consent: true })).status,
    200,
  );
  linked = await server.getIdentity();
  assert.equal(linked?.account?.patientId, "patient-one");
  assert.equal(linked?.account?.passwordHash, null);
  patientIdentity = null;
  // A repeat enrollment must not change its original source.
  jar.clear();
  const landingCount = () =>
    [...rows.launchEnrollment.values()].filter((r) => r.fromLanding).length;
  const previousLanding = landingCount();
  assert.equal(
    (
      await postAccess({
        action: "login",
        email: "wod@example.test",
        password: signup.password,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await postAccess({
        action: "enroll",
        consent: true,
        landing: true,
        measure: true,
      })
    ).status,
    200,
  );
  assert.equal(landingCount(), previousLanding);
  jar.clear();
  rates.clear();
  assert.equal(
    (
      await postAccess({
        ...signup,
        email: "nometric@example.test",
        landing: true,
      })
    ).status,
    201,
  );
  assert.equal(
    landingCount(),
    previousLanding + 1,
    "Signup counted independently of any marker",
  );
  const sample = Array.from({ length: 105 }, (_, i) => ({
    whatsappClicked: i % 2 === 0,
    fromLanding: i < 90,
    welcomeCompletedAt: i < 85 ? new Date() : null,
    responses: [
      {
        activityId: ACTIVITIES[0].id,
        completedAt: i === 104 ? null : new Date(),
        answersJson: JSON.stringify({
          ...full,
          movement: i % 2 === 0 ? "Snatch" : "Dominadas",
          obstacles: ["Adaptar el WOD", "Saber por dónde empezar"],
          movementOther: "Discarded",
        }),
      },
      {
        activityId: ACTIVITIES[1].id,
        completedAt: i < 51 ? new Date() : null,
        answersJson: JSON.stringify({
          situation: "Situación " + i,
          miss: i % 2 ? ["Otra cosa", "Sentir que no avanzo"] : "Otra cosa",
          missOther: "Otro texto",
        }),
      },
      {
        activityId: ACTIVITIES[2].id,
        completedAt: i < 49 ? new Date() : null,
        answersJson: JSON.stringify({
          classQuestion:
            "¿Cuándo subo el peso si me duele? " +
            i +
            " test@example.test +34 666 111 000",
        }),
      },
    ],
  }));
  const counts = buildMetrics(sample, 100, 137, new Date(), {
    ...defaultReading,
    movement: "Dominadas",
    topic: "Dolor y molestias",
    search: "cuando",
    page: 1,
  });
  assert.equal(counts.views, 137);
  assert.equal(counts.visitors, 100);
  assert.equal(counts.landing, 90);
  assert.equal(counts.group, 52);
  assert.equal(counts.total, 105);
  assert.equal(counts.activities[0].completed, 104);
  assert.equal(counts.allDone, 49);
  assert.equal(counts.activities[0].submissions, 52);
  const multi = counts.activities[0].questions.find(
    (q) => q.id === "obstacles",
  )!;
  assert.equal(multi.answered, 52);
  assert.deepEqual(
    multi.options.slice(0, 2).map((o) => o.count),
    [52, 52],
  );
  assert.equal(counts.reading?.matched, 24);
  assert.equal(counts.reading?.items.length, 8);
  assert.equal(counts.reading?.page, 1);
  assert(
    counts.reading?.topics.some(
      (t) => t.label === "Peso y carga" && t.count === 24,
    ),
  );
  assert(!JSON.stringify(counts).includes("test@example.test"));
  assert(!JSON.stringify(counts).includes("666 111"));
  assert.equal(
    buildMetrics(sample, 0, 0, new Date(), {
      ...defaultReading,
      field: "movementOther",
    }).reading?.total,
    0,
  );
  assert.equal(
    buildMetrics(sample, 0, 0, new Date(), {
      ...defaultReading,
      field: "missOther",
    }).reading?.total,
    51,
  );
  assert(
    buildMetrics([], 0, 0, new RealDate("2026-12-01")).activities.every(
      (a) => a.locked,
    ),
  );
  for (const path of [
    "/reto-recupera/registro",
    "/reto-recupera/registro/og",
  ]) {
    const response = middleware(req(path, undefined, "GET"));
    assert.equal(response.headers.get("x-middleware-next"), "1");
    assert.match(response.headers.get("cache-control") || "", /no-store/);
  }
  assert.equal(
    middleware(req("/reto-recupera/preview/registro", undefined, "GET")).status,
    307,
  );
  assert.equal(
    middleware(req("/api/reto-recupera/activity", save)).headers.get(
      "x-middleware-next",
    ),
    "1",
  );
  assert.equal(
    middleware(req("/api/launch-admin", undefined, "GET")).status,
    307,
  );
  assert.equal(
    middleware(req("/reto-recupera/preview", undefined, "GET")).status,
    307,
  );
  for (const a of ACTIVITIES) {
    assert(!isOpen(a.date, new RealDate(RealDate.parse(a.date) - 1)));
    assert(isOpen(a.date, new RealDate(a.date)));
  }
  assert.throws(() =>
    validateAnswers(ACTIVITIES[0], { ...full, movement: "Otro" }, true),
  );
  const goals = ACTIVITIES[2];
  const tuesday = ACTIVITIES[1];
  const [moments, miss, feeling, outside, situation] = tuesday.questions;
  assert.equal(situation.type, "text");
  assert.equal(
    situation.title,
    "¿Cómo dirías que te sientes respecto a tu dolor, lesión o situación actual?",
  );
  assert.equal(situation.hint, undefined);
  const written =
    "Me cuesta disfrutar del entreno porque estoy pendiente del hombro.";
  const everything = validateAnswers(
    tuesday,
    {
      moments: [moments.options![0]],
      miss: miss.options,
      missOther: "No poder entrenar con mi grupo",
      feeling: feeling.options,
      feelingOther: "Nostalgia",
      outside: [outside.exclusive],
      situation: written,
    },
    true,
  );
  const block = buildMetrics(
    [
      {
        fromLanding: false,
        whatsappClicked: false,
        welcomeCompletedAt: new Date(),
        responses: [
          {
            activityId: tuesday.id,
            answersJson: JSON.stringify(everything),
            completedAt: new Date(),
          },
        ],
      },
    ],
    1,
    1,
    new Date(),
    { ...defaultReading, field: "situation" },
  );
  assert.deepEqual(block.reading?.items, [written]);
  const previous = validateAnswers(
    tuesday,
    { miss: "Sentir que no avanzo", feeling: "Frustración" },
    false,
  );
  assert.deepEqual(previous, {
    miss: ["Sentir que no avanzo"],
    feeling: ["Frustración"],
  });
  assert.throws(() =>
    validateAnswers(tuesday, { miss: "Respuesta desconocida" }, false),
  );
  for (const q of [miss, feeling]) {
    assert.equal(q.type, "multi");
    assert.equal(q.max, undefined);
    assert.equal(q.exclusive, undefined);
    assert.equal(
      answerText(everything, q.id),
      q
        .options!.map((option) =>
          option === q.other ? everything[q.id + "Other"] : option,
        )
        .join(", "),
    );
    const stats = block.activities[1].questions.find(
      (item) => item.id === q.id,
    )!;
    assert(
      stats.multi &&
        stats.answered === 1 &&
        stats.options.every((item) => item.count === 1),
    );
  }
  assert.deepEqual(
    ACTIVITIES.map((a) => a.questions.length),
    [6, 5, 5],
  );
  // Every option must survive validation and display, including custom text.
  for (const activity of ACTIVITIES) {
    for (const q of activity.questions) {
      if (q.type === "text") continue;
      const options = q.options!;
      assert.equal(new Set(options).size, options.length);
      if (q.other) assert(options.includes(q.other));
      const only = { ...activity, questions: [q] };
      for (const option of options) {
        const answer: Answers = {
          [q.id]: q.type === "multi" ? [option] : option,
        };
        if (option === q.other) {
          assert.throws(() => validateAnswers(only, answer, true));
          answer[q.id + "Other"] = "Una respuesta propia";
        }
        assert.equal(
          answerText(validateAnswers(only, answer, true), q.id),
          option === q.other ? "Una respuesta propia" : option,
        );
      }
      if (q.exclusive) {
        assert(options.includes(q.exclusive));
        assert.throws(() =>
          validateAnswers(only, { [q.id]: [options[0], q.exclusive] }, true),
        );
      }
    }
  }
  assert.deepEqual(
    goals.questions.map((q) => q.type),
    ["single", "text", "single", "text", "single"],
  );
  const baseGoals = {
    setting: goals.questions[0].options![3],
    future: "Compartir el WOD del sábado",
    meaning: goals.questions[2].other!,
    meaningOther: "Volver a entrenar con mi hermana",
    firstWin: "Colgarme con confianza",
  };
  const myQuestion = {
    ...baseGoals,
    classQuestion: goals.questions[4].other!,
    classQuestionOther: "¿Cómo adapto las dominadas?",
  };
  assert.equal(
    answerText(validateAnswers(goals, myQuestion, true), "meaning"),
    baseGoals.meaningOther,
  );
  assert.throws(() =>
    validateAnswers(goals, { ...myQuestion, classQuestionOther: "  " }, true),
  );
  assert.throws(() =>
    validateAnswers(goals, { ...myQuestion, firstWin: "" }, true),
  );
  const preset = goals.questions[4].options![1];
  const noQuestion = validateAnswers(
    goals,
    { ...baseGoals, classQuestion: NO_CLASS_QUESTION },
    true,
  );
  const selectedQuestion = validateAnswers(
    goals,
    { ...baseGoals, classQuestion: preset },
    true,
  );
  const cases = [myQuestion, noQuestion, selectedQuestion].map((answers) => ({
    fromLanding: false,
    whatsappClicked: false,
    welcomeCompletedAt: new Date(),
    responses: [
      {
        activityId: goals.id,
        answersJson: JSON.stringify(answers),
        completedAt: new Date(),
      },
    ],
  }));
  const inbox = buildMetrics(cases, 3, 3, new Date(), defaultReading);
  assert.deepEqual(inbox.reading?.items, [
    myQuestion.classQuestionOther,
    preset,
  ]);
  assert.equal(inbox.activities[2].questions[4].answered, 3);
  assert.equal(
    answerText({ ...myQuestion, classQuestion: preset }, "classQuestion"),
    preset,
  );
  assert.equal(
    answerText(
      { tried: ["Descanso", "Otros"], triedOther: "Otra opción" },
      "tried",
    ),
    "Descanso, Otra opción",
  );
  assert.equal(
    videoSource("https://drive.google.com/file/d/synthetic-video-id-2027/view")
      ?.url,
    "https://drive.google.com/file/d/synthetic-video-id-2027/preview",
  );
  assert.equal(videoSource("javascript:alert(1)"), null);
  assert.equal(
    videoSource("https://youtube.com.evil.test/watch?v=hAkJzBVsvkc"),
    null,
  );
  assert.equal(
    videoSource("https://youtu.be/hAkJzBVsvkc")?.url,
    "https://www.youtube-nocookie.com/embed/hAkJzBVsvkc",
  );
  assert.throws(() =>
    configSchema.parse({ ...config, liveUrl: "javascript:alert(1)" }),
  );
  at(AUDIENCE_END);
  assert.equal(await loadDocument(), false);
  assert.deepEqual(counters.get(CAMPAIGN), {
    campaignId: CAMPAIGN,
    views: 5,
    visitors: 2,
  });
  console.log(
    "Launch: aggregate views, deduplication, source attribution, bot filtering, movement filters, class topics, pagination, aggregate privacy, account reuse, consent, session isolation/reset, release boundaries, catch-up, validation, concurrent saves, summary privacy and staff permissions passed.",
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    globalThis.Date = RealDate;
    (Module as any)._load = original;
  });
