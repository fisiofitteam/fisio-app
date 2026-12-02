import { apnsConfigured, sendPush } from "./apns";
import { fcmConfigured, sendFcmPush } from "./fcm";

export function pushConfigured(platform: string): boolean {
  return platform === "ios" ? apnsConfigured() : platform === "android" ? fcmConfigured() : false;
}
export async function sendNativePush(opts: Parameters<typeof sendPush>[0] & { platform: string }) {
  if (opts.platform === "android") return sendFcmPush(opts);
  if (opts.platform === "ios") return sendPush(opts);
  return { ok: false, status: 400, reason: "UNSUPPORTED_PLATFORM" };
}
