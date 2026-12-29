import { createPublicKey, verify } from "node:crypto";
// Only this workstation can take a render lease. Never copy a private key to the app.
const machine = createPublicKey({
  type: "spki",
  format: "der",
  key: Buffer.from("MCowBQYDK2VwAyEAhKs1b+NXUl6g0eJ01PIWDBTsG4yK/i8L69nlM66LTh8=", "base64"),
});
export function validSignature(raw: string, signature: string, now = Date.now()) {
  try {
    if (!signature || !verify(null, Buffer.from(raw), machine, Buffer.from(signature, "base64")))
      return false;
    const at = JSON.parse(raw).at;
    return Number.isSafeInteger(at) && Math.abs(now - at) < 120000;
  } catch {
    return false;
  }
}
