import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
// OWASP scrypt alternative: N=2^15, r=8, p=3; 32 MiB per derivation.
const derive = (password: string, salt: string) => new Promise<Buffer>((resolve, reject) => {
  scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, key) => err ? reject(err) : resolve(key));
});
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt-v1$${salt}$${(await derive(password, salt)).toString("hex")}`;
}
export async function verifyPassword(password: string, encoded: string | null) {
  const parts = encoded?.split("$");
  const valid = parts?.length === 3 && parts[0] === "scrypt-v1" && /^[a-f0-9]{32}$/.test(parts[1]) && /^[a-f0-9]{128}$/.test(parts[2]);
  const actual = await derive(password, valid ? parts![1] : "0".repeat(32));
  const expected = Buffer.from(valid ? parts![2] : "0".repeat(128), "hex");
  return timingSafeEqual(actual, expected) && !!valid;
}
