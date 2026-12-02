export function validPushToken(token: unknown, platform = "ios"): token is string {
  if (typeof token !== "string") return false;
  if (platform === "android") return /^[a-zA-Z0-9_:\-]{32,4096}$/.test(token);
  return platform === "ios" && /^[a-f0-9]{64,512}$/i.test(token) && token.length % 2 === 0;
}

export function safePushPath(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u0020]/.test(value)) return fallback;
  const url = new URL(value, "https://app.fisiofitteam.com");
  let decoded: string;
  try { decoded = decodeURIComponent(url.pathname); } catch { return fallback; }
  if (/[\\\u0000-\u0020]/.test(decoded) || decoded.startsWith("//")) return fallback;
  return url.origin === "https://app.fisiofitteam.com" && url.pathname.startsWith("/fisio/") ? url.pathname + url.search + url.hash : fallback;
}

// Match the inbox's recipient rules; a role broadcast never widens a direct recipient.
export function teamPushVisible(n: { targetProfessionalId: string | null; targetRole: string | null; type: string }, p: { id: string; role: string; active: boolean; notificationPrefs: unknown }): boolean {
  if (!p.active) return false;
  const prefs = p.notificationPrefs as Record<string, unknown> | null;
  if (prefs?.[n.type] === false) return false;
  if (n.targetProfessionalId) return n.targetProfessionalId === p.id;
  return (p.role === "setter" || p.role === "head_success") && n.targetRole === p.role;
}

export function deliveryRetry(status: number | undefined, attempt: number): number | null {
  if (attempt >= 5) return null;
  return !status || status === 429 || status >= 500 ? Math.min(60, 2 ** attempt) * 60_000 : null;
}
