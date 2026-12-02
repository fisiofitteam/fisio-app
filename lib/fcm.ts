import { getVercelOidcToken } from "@vercel/oidc";
import type { ApnsResult } from "./apns";

type Message = { token: string; title: string; body: string; data?: Record<string, string>; collapseId?: string };
let cached: { fingerprint: string; token: string; until: number } | undefined;
export function fcmConfigured(): boolean {
  return ["FCM_PROJECT_ID", "FCM_CLIENT_EMAIL", "FCM_WORKLOAD_IDENTITY_PROVIDER"].every(k => !!process.env[k]);
}

// Fixed Google endpoints: credentials can never select an arbitrary recipient host.
export async function sendFcmPush(opts: Message): Promise<ApnsResult> {
  if (!fcmConfigured()) return { ok: false, reason: "FCM_NOT_CONFIGURED" };
  const project = process.env.FCM_PROJECT_ID!, email = process.env.FCM_CLIENT_EMAIL!, provider = process.env.FCM_WORKLOAD_IDENTITY_PROVIDER!;
  if (!/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(project) || !/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(email) || !/^projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/.test(provider)) return { ok: false, status: 400, reason: "FCM_INVALID_CONFIG" };
  const fingerprint = JSON.stringify([project, email, provider]);
  const payload = JSON.stringify({ message: {
    token: opts.token,
    notification: { title: opts.title, body: opts.body },
    data: opts.data ?? {},
    android: { priority: "high", ttl: "3600s", restricted_package_name: "com.fisiofitteam.app", notification: { channel_id: "fisiofit_alerts", icon: "ic_notification", sound: "default", ...(opts.collapseId ? { tag: opts.collapseId } : {}) } },
  } });
  if (Buffer.byteLength(payload) > 4096) return { ok: false, status: 413, reason: "PayloadTooLarge" };
  try {
    if (!cached || cached.fingerprint !== fingerprint || cached.until <= Date.now()) {
      // Vercel supplies a rotating identity for this request. Google verifies the
      // production-only trust policy; no persistent private key is stored here.
      let identity: string;
      try { identity = await getVercelOidcToken(); }
      catch { return { ok: false, reason: "FCM_IDENTITY_UNAVAILABLE" }; }
      const exchange = await fetch("https://sts.googleapis.com/v1/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:token-exchange", audience: `//iam.googleapis.com/${provider}`, scope: "https://www.googleapis.com/auth/cloud-platform", requested_token_type: "urn:ietf:params:oauth:token-type:access_token", subject_token_type: "urn:ietf:params:oauth:token-type:jwt", subject_token: identity }), signal: AbortSignal.timeout(5000), cache: "no-store" });
      if (!exchange.ok) return { ok: false, status: exchange.status, reason: "FCM_IDENTITY_EXCHANGE_ERROR" };
      const federated = await exchange.json();
      if (typeof federated.access_token !== "string" || !federated.access_token) return { ok: false, reason: "FCM_AUTH_RESPONSE_INVALID" };
      const auth = await fetch(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${email}:generateAccessToken`, { method: "POST", headers: { Authorization: `Bearer ${federated.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ scope: ["https://www.googleapis.com/auth/firebase.messaging"], lifetime: "3600s" }), signal: AbortSignal.timeout(5000), cache: "no-store" });
      if (!auth.ok) return { ok: false, status: auth.status, reason: "FCM_AUTH_ERROR" };
      const result = await auth.json();
      const expires = Date.parse(result.expireTime);
      if (typeof result.accessToken !== "string" || !result.accessToken || !Number.isFinite(expires) || expires <= Date.now()) return { ok: false, reason: "FCM_AUTH_RESPONSE_INVALID" };
      cached = { fingerprint, token: result.accessToken, until: Math.min(Date.now() + 3600_000, expires) - 60_000 };
    }
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, { method: "POST", headers: { Authorization: `Bearer ${cached.token}`, "Content-Type": "application/json" }, body: payload, signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (response.ok) return { ok: true, status: response.status };
    if (response.status === 401) cached = undefined;
    const result = await response.json().catch(() => null);
    const code = result?.error?.details?.find((d: { "@type"?: string }) => d["@type"] === "type.googleapis.com/google.firebase.fcm.v1.FcmError")?.errorCode;
    if (code === "UNREGISTERED") return { ok: false, status: 410, reason: "Unregistered" };
    // Error messages may contain tokens or private values; keep only allowlisted codes.
    const reason = typeof code === "string" && /^[A-Z_]{1,60}$/.test(code) ? `FCM_${code}` : `FCM_HTTP_${response.status}`;
    return { ok: false, status: response.status, reason };
  } catch { return { ok: false, reason: "FCM_CONNECTION_ERROR" }; }
}
