import { createHmac } from "node:crypto";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function decodeBase32(value) {
  if (typeof value !== "string" || !/^[A-Z2-7]+=*$/i.test(value) || value.length < 16) {
    throw new Error("ADMIN_TOTP_SECRET must be a valid Base32 secret of at least 16 characters");
  }
  const normalized = value.toUpperCase().replace(/=+$/, "");
  let bits = "";
  for (const char of normalized) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error("Invalid Base32 secret");
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) {
    bytes.push(parseInt(bits.slice(offset, offset + 8), 2));
  }
  return Buffer.from(bytes);
}

export function totpStepAt(now = Date.now(), periodSeconds = 30) {
  return Math.floor(now / 1000 / periodSeconds);
}

export function generateTotp(secret, step) {
  const key = decodeBase32(secret);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function verifyTotp(code, secret, now = Date.now(), window = 1) {
  if (typeof code !== "string" || !/^\\d{6}$/.test(code)) return null;
  const currentStep = totpStepAt(now);
  for (let step = currentStep - window; step <= currentStep + window; step += 1) {
    if (step >= 0 && generateTotp(secret, step) === code) return step;
  }
  return null;
}
