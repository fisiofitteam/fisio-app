import crypto from "node:crypto";
import http2 from "node:http2";
export type ApnsResult = { ok: boolean; status?: number; reason?: string };
let cached: { fingerprint: string; jwt: string; until: number } | undefined;
export function apnsConfigured(): boolean {
  return ["APNS_TEAM_ID", "APNS_KEY_ID", "APNS_PRIVATE_KEY", "APNS_BUNDLE_ID"].every(k => !!process.env[k]);
}
export function signApnsJwt(teamId: string, keyId: string, pem: string, now: number): string {
  const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const content = `${enc({ alg: "ES256", kid: keyId })}.${enc({ iss: teamId, iat: now })}`;
  const signature = crypto.sign("sha256", Buffer.from(content), { key: pem.replace(/\\n/g, "\n"), dsaEncoding: "ieee-p1363" });
  return `${content}.${signature.toString("base64url")}`;
}
function jwt(): string {
  const { APNS_TEAM_ID: team, APNS_KEY_ID: key, APNS_PRIVATE_KEY: pem } = process.env;
  if (!team || !key || !pem) throw new Error("APNS_NOT_CONFIGURED");
  const fingerprint = crypto.createHash("sha256").update(team + key + pem).digest("hex");
  const now = Math.floor(Date.now() / 1000);
  if (cached?.fingerprint === fingerprint && cached.until > now) return cached.jwt;
  const value = signApnsJwt(team, key, pem, now);
  cached = { fingerprint, jwt: value, until: now + 3000 };
  return value;
}
// TestFlight and App Store use production APNs; sandbox is only for development builds.
export async function sendPush(opts: { token: string; title: string; body: string; data?: Record<string, string>; sound?: string; collapseId?: string }): Promise<ApnsResult> {
  if (!apnsConfigured()) return { ok: false, reason: "APNS_NOT_CONFIGURED" };
  let auth: string;
  try { auth = jwt(); } catch { return { ok: false, reason: "APNS_INVALID_KEY" }; }
  const payload = JSON.stringify({ ...opts.data, aps: { alert: { title: opts.title, body: opts.body }, sound: opts.sound ?? "default" } });
  if (Buffer.byteLength(payload) > 4096) return { ok: false, status: 413, reason: "PayloadTooLarge" };
  return new Promise(resolve => {
    const client = http2.connect(process.env.APNS_USE_SANDBOX === "true" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com");
    let settled = false;
    const done = (result: ApnsResult) => { if (settled) return; settled = true; clearTimeout(timer); client.destroy(); resolve(result); };
    const timer = setTimeout(() => done({ ok: false, reason: "APNS_TIMEOUT" }), 5000);
    client.on("error", () => done({ ok: false, reason: "APNS_CONNECTION_ERROR" }));
    try {
      const req = client.request({ ":method": "POST", ":path": `/3/device/${opts.token}`, "apns-topic": process.env.APNS_BUNDLE_ID!, "apns-push-type": "alert", "apns-priority": "10", "apns-expiration": String(Math.floor(Date.now() / 1000) + 3600), ...(opts.collapseId ? { "apns-collapse-id": opts.collapseId } : {}), authorization: `bearer ${auth}`, "content-type": "application/json" });
      let status = 0, body = "";
      req.setEncoding("utf8");
      req.on("response", h => { status = Number(h[":status"] || 0); });
      req.on("data", chunk => { if (body.length < 4096) body += chunk; });
      req.on("error", () => done({ ok: false, reason: "APNS_REQUEST_ERROR" }));
      req.on("end", () => {
        let reason = `HTTP_${status}`;
        try { const r = JSON.parse(body)?.reason; if (typeof r === "string" && /^[A-Za-z]+$/.test(r)) reason = r; } catch {}
        done(status === 200 ? { ok: true, status } : { ok: false, status, reason });
      });
      req.end(payload);
    } catch { done({ ok: false, reason: "APNS_REQUEST_ERROR" }); }
  });
}
