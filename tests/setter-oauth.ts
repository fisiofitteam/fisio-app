// Conexión completa simulada. Sin red, sesiones ni base de datos real.
import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest, type NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { encrypt, decrypt } from "../lib/encryption";

test("Conexión de YouTube aislada de las agendas", async (t) => {
  const base = "https://app.example.org",
    callback = base + "/api/google/callback";
  const scope = "https://www.googleapis.com/auth/youtube.force-ssl";
  const original = process.env;
  process.env = {
    ...original,
    VERCEL_ENV: "production",
    GOOGLE_CLIENT_ID: "calendar-only",
    GOOGLE_CLIENT_SECRET: "calendar-secret",
    GOOGLE_REDIRECT_URI: callback,
    ENCRYPTION_KEY: randomBytes(32).toString("hex"),
  };
  t.after(() => {
    process.env = original;
  });
  const owner = "owner1",
    network = "youtube",
    user = { id: owner, role: "ceo", impersonating: false };
  const item = { id: "buf", org: "org", service: network, name: "canal", blocked: false };
  const row = {
    owner,
    revision: 3,
    secret: encrypt("api-buffer"),
    channels: JSON.stringify({ channels: [item], selected: { youtube: item.id, tiktok: "tk" } }),
  };
  const youtubeId = "UC" + "a".repeat(22);
  const credentials = {
    client_id: "111111-testchannel.apps.googleusercontent.com",
    client_secret: "fixture-youtube",
  };
  const config = {
    owner,
    network,
    channel: item.id,
    revision: 1,
    clientSecret: encrypt(JSON.stringify(credentials)),
    refreshSecret: null,
    enabled: false,
  };
  let real = user,
    saved: any = { ...config },
    lose = false;
  const db = {
    bufferConnection: { findUnique: async ({ where }: any) => (where.owner === owner ? row : null) },
    socialSetter: {
      findUnique: async ({ where }: any) => {
        assert.deepEqual(where.owner_network, { owner, network });
        return saved;
      },
      updateMany: async ({ data, where }: any) => {
        assert.deepEqual(where, { owner, network, revision: saved.revision });
        if (lose) return { count: 0 };
        saved = { ...saved, ...data, revision: saved.revision + data.revision.increment };
        return { count: 1 };
      },
    },
    $transaction: async (fn: Function) => fn(db),
  };
  function fake(module: string, exports: object) {
    const path = require.resolve("../lib/" + module);
    const prev = require.cache[path];
    require.cache[path] = { ...prev, loaded: true, exports } as NodeModule;
    t.after(() => {
      if (prev) require.cache[path] = prev;
      else delete require.cache[path];
    });
  }
  fake("prisma", { prisma: db });
  fake("auth", { getActiveProfessional: async () => user, getRealProfessional: async () => real });
  let failure = "",
    challenge = "",
    calls = 0;
  t.mock.method(globalThis, "fetch", async (raw: string, init: RequestInit) => {
    calls++;
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    if (raw === "https://oauth2.googleapis.com/revoke") {
      assert.equal(init.method, "POST");
      assert.equal(new Headers(init.headers).get("Content-Type"), "application/x-www-form-urlencoded");
      assert.deepEqual([...new URLSearchParams(String(init.body))], [["token", "revocar+%&="]]);
      if (failure === "request") throw new Error("revocar+%&=");
      if (failure === "revoked") return Response.json({ error: "invalid_token" }, { status: 400 });
      if (failure === "bad") return Response.json({ error: "revocar+%&=" }, { status: 400 });
      if (failure === "unavailable") return Response.json({ error: "invalid_token" }, { status: 503 });
      return new Response("", { status: 200 });
    }
    if (raw === "https://oauth2.googleapis.com/token") {
      const p = init.body as URLSearchParams;
      assert.equal(p.get("client_id"), credentials.client_id);
      assert.equal(p.get("client_secret"), credentials.client_secret);
      if (failure === "invalid_grant" || failure === "transient")
        return Response.json(
          { error: "invalid_grant", error_description: "refresh-fake" },
          { status: failure === "transient" ? 503 : 400 },
        );
      if (p.get("grant_type") === "refresh_token") {
        assert.equal(p.get("refresh_token"), "refresh-fake");
        if (failure === "expired") return Response.json({ error: "refresh-fake" }, { status: 400 });
        return Response.json({ access_token: "new-access" });
      }
      assert.equal(p.get("grant_type"), "authorization_code");
      assert.equal(p.get("redirect_uri"), callback);
      assert.equal(p.get("code"), "test-code");
      assert.equal(createHash("sha256").update(p.get("code_verifier")!).digest("base64url"), challenge);
      return Response.json({
        access_token: "yt-access",
        refresh_token: failure === "token" ? undefined : "refresh-fake",
        scope: failure === "scope" ? "calendar" : scope,
      });
    }
    const url = new URL(raw);
    if (url.origin === "https://youtube.googleapis.com" && url.pathname === "/youtube/v3/channels") {
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer yt-access");
      assert.equal(url.searchParams.get("mine"), "true");
      if (failure === "disabled")
        return Response.json({ error: { details: [{ reason: "SERVICE_DISABLED" }] } }, { status: 403 });
      return Response.json({ items: [{ id: youtubeId }] });
    }
    assert.equal(raw, "https://api.buffer.com");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer api-buffer");
    const gql = JSON.parse(String(init.body));
    assert.deepEqual(gql.variables, { org: item.org });
    assert.match(gql.query, /serviceId/);
    if (failure === "changed") row.revision++;
    if (failure === "rotated") saved.revision++;
    return Response.json({
      data: {
        channels: [
          {
            ...item,
            isLocked: false,
            isDisconnected: false,
            serviceId: failure === "wrong" ? "UC" + "b".repeat(22) : youtubeId,
          },
        ],
      },
    });
  });
  const { GET } =
    require("../app/api/google/youtube/route") as typeof import("../app/api/google/youtube/route");
  const { youtubeCallback, youtubeAccess, youtubeRevoke, YouTubeRevoked } =
    require("../lib/setter-oauth") as typeof import("../lib/setter-oauth");
  const start = () => GET(new NextRequest(base + "/api/google/youtube"));
  function expectCode(r: NextResponse, code: string) {
    assert.equal(
      r.headers.get("location"),
      base + "/fisio/contenido/buffer?youtube=" + code + "#comentarios",
    );
    assert.match(r.headers.get("set-cookie")!, /Max-Age=0/);
  }
  async function begin() {
    const r = await start();
    const auth = new URL(r.headers.get("location")!);
    assert.equal(auth.origin, "https://accounts.google.com");
    const p = auth.searchParams;
    assert.equal(p.get("scope"), scope);
    assert.equal(p.get("client_id"), credentials.client_id);
    assert.equal(p.get("redirect_uri"), callback);
    assert.ok(!auth.href.includes(credentials.client_secret));
    assert.equal(p.get("include_granted_scopes"), "false");
    assert.equal(p.get("access_type"), "offline");
    assert.equal(p.get("code_challenge_method"), "S256");
    assert.equal(p.has("client_secret"), false);
    challenge = p.get("code_challenge")!;
    const c = r.cookies.get("__Host-fisio-youtube")!;
    assert.ok(c.httpOnly && c.secure && c.sameSite === "lax" && c.maxAge === 600);
    const state = p.get("state")!;
    assert.match(state, /^youtube\./);
    assert.ok(!c.value.includes(state));
    const contents = decrypt(c.value);
    assert.equal(JSON.parse(contents).clientId, credentials.client_id);
    assert.ok(!contents.includes(credentials.client_secret));
    assert.ok(!contents.includes(config.clientSecret));
    return (customState = state, customCookie = c.value) =>
      new NextRequest(callback + "?code=test-code&state=" + customState, {
        headers: { cookie: c.name + "=" + encodeURIComponent(customCookie) },
      });
  }
  await t.test("Sin configuración propia nunca se usan las credenciales de Calendar", async () => {
    saved = null;
    expectCode(await start(), "client");
    const refresh = encrypt("refresh-fake");
    await assert.rejects(youtubeAccess(refresh), /Configura el cliente/);
    for (const bad of [
      null,
      "inválido",
      encrypt("not-json"),
      encrypt(JSON.stringify({ ...credentials, client_secret: "" })),
    ]) {
      saved = { ...config, clientSecret: bad };
      expectCode(await start(), "client");
      await assert.rejects(youtubeAccess(refresh, bad), /Configura el cliente/);
    }
    assert.equal(calls, 0);
    saved = { ...config };
  });
  await t.test("El retorno identifica el mismo cliente, secreto y revisión antes del canje", async () => {
    const back = await begin();
    for (const change of [
      { client_id: "111111-another.apps.googleusercontent.com" },
      { client_secret: "rotated" },
    ]) {
      saved.clientSecret = encrypt(JSON.stringify({ ...credentials, ...change }));
      expectCode(await youtubeCallback(back(), user), "state");
    }
    saved = { ...config, revision: 2 };
    expectCode(await youtubeCallback(back(), user), "state");
    saved = { ...config };
    assert.equal(calls, 0);
  });
  await t.test("Solo CEO real en producción y estado ligado a la sesión", async () => {
    process.env.VERCEL_ENV = "preview";
    expectCode(await start(), "unavailable");
    process.env.VERCEL_ENV = "production";
    real = { ...user, id: "another" };
    expectCode(await start(), "denied");
    real = user;
    const back = await begin();
    expectCode(await youtubeCallback(back("youtube.invalid"), user), "state");
    expectCode(await youtubeCallback(back(undefined, "invalid"), user), "state");
    const state = JSON.parse(decrypt(back().cookies.get("__Host-fisio-youtube")!.value));
    expectCode(
      await youtubeCallback(
        back(undefined, encrypt(JSON.stringify({ ...state, issued: Date.now() - 601000 }))),
        user,
      ),
      "state",
    );
    user.impersonating = true;
    expectCode(await youtubeCallback(back(), user), "denied");
    user.impersonating = false;
    row.revision++;
    expectCode(await youtubeCallback(back(), user), "state");
    assert.equal(calls, 0);
  });
  await t.test("Falla sin guardar ante permisos, canal equivocado o cambios en Buffer", async () => {
    for (const mode of ["disabled", "wrong", "token", "scope", "changed", "rotated"]) {
      failure = mode;
      const back = await begin();
      expectCode(await youtubeCallback(back(), user), ["changed", "rotated"].includes(mode) ? "state" : mode);
      assert.equal(saved.refreshSecret, null);
      assert.equal(saved.clientSecret, config.clientSecret);
      saved = { ...config };
    }
    failure = "";
  });
  await t.test("Vincula sin activar, protege los secretos y renueva el acceso", async () => {
    const back = await begin();
    expectCode(await youtubeCallback(back(), user), "bound");
    assert.equal(saved.channel, item.id);
    assert.equal(saved.youtubeId, youtubeId);
    assert.equal(saved.network, network);
    assert.equal(saved.clientSecret, config.clientSecret);
    assert.equal(saved.enabled, false);
    assert.equal(decrypt(saved.refreshSecret), "refresh-fake");
    assert.equal(await youtubeAccess(saved.refreshSecret, saved.clientSecret), "new-access");
    failure = "expired";
    await assert.rejects(
      youtubeAccess(saved.refreshSecret, saved.clientSecret),
      /^Error: Vuelve a conectar YouTube para renovar el acceso\.$/,
    );
    failure = "";
    expectCode(await youtubeCallback(back(), user), "state");
  });
  await t.test("Solo invalid_grant confirmado en la renovación indica pérdida de acceso", async () => {
    failure = "invalid_grant";
    await assert.rejects(
      youtubeAccess(saved.refreshSecret, saved.clientSecret),
      (e: unknown) => e instanceof YouTubeRevoked && !e.message.includes("refresh-fake"),
    );
    expectCode(await youtubeCallback((await begin())(), user), "token");
    for (const mode of ["expired", "transient"]) {
      failure = mode;
      await assert.rejects(
        youtubeAccess(saved.refreshSecret, saved.clientSecret),
        (e: unknown) =>
          e instanceof Error && !(e instanceof YouTubeRevoked) && !e.message.includes("refresh-fake"),
      );
    }
    failure = "";
  });
  await t.test("Revocación directa e idempotente, sin token en la URL o en los errores", async () => {
    const cipher = encrypt("revocar+%&=");
    const count = calls;
    await youtubeRevoke(cipher);
    failure = "revoked";
    await youtubeRevoke(cipher);
    const safe = /^Error: Google no confirmó la revocación del acceso a YouTube\. Vuelve a intentarlo\.$/;
    for (const mode of ["bad", "request", "unavailable"]) {
      failure = mode;
      await assert.rejects(youtubeRevoke(cipher), safe);
    }
    failure = "";
    await assert.rejects(youtubeRevoke("malformed"), safe);
    process.env.VERCEL_ENV = "preview";
    await assert.rejects(youtubeRevoke(cipher), safe);
    process.env.VERCEL_ENV = "production";
    assert.equal(calls - count, 5);
  });
  await t.test("La reconexión no pisa una edición concurrente", async () => {
    saved.enabled = true;
    lose = true;
    expectCode(await youtubeCallback((await begin())(), user), "state");
    assert.equal(saved.enabled, true);
    lose = false;
    expectCode(await youtubeCallback((await begin())(), user), "bound");
    assert.equal(saved.enabled, false);
    assert.equal(saved.revision, 3);
  });
});
