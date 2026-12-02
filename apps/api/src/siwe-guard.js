import { parseSiweMessage } from "@worldcoin/minikit-js/siwe";

export function validateSiwePayload(payload, nonce, appOrigin, now = Date.now()) {
  if (!payload || typeof payload.message !== "string" ||
      typeof payload.signature !== "string" || typeof payload.address !== "string" ||
      !/^0x[a-fA-F0-9]{40}$/.test(payload.address) ||
      typeof nonce !== "string" || !/^[a-zA-Z0-9]{8,128}$/.test(nonce) ||
      typeof appOrigin !== "string" || !appOrigin) {
    throw new Error("Malformed SIWE payload");
  }

  const parsed = parseSiweMessage(payload.message);
  const expiry = parsed?.expiration_time ? Date.parse(parsed.expiration_time) : NaN;
  const issuedAt = parsed?.issued_at ? Date.parse(parsed.issued_at) : NaN;
  const notBefore = parsed?.not_before ? Date.parse(parsed.not_before) : NaN;
  const expectedOrigin = new URL(appOrigin).origin;
  const expectedHost = new URL(expectedOrigin).host;

  if (!parsed ||
      parsed.address?.toLowerCase() !== payload.address.toLowerCase() ||
      parsed.domain !== expectedHost ||
      parsed.uri !== expectedOrigin ||
      parsed.version !== "1" ||
      Number(parsed.chain_id) !== 480 ||
      parsed.nonce !== nonce ||
      parsed.statement !== "Sign in to World Chain Farm" ||
      !Number.isFinite(expiry) || expiry <= now ||
      !Number.isFinite(issuedAt) || issuedAt > now + 60_000 ||
      issuedAt < now - 10 * 60_000 ||
      (parsed.not_before && (!Number.isFinite(notBefore) || notBefore > now))) {
    throw new Error("SIWE claims do not match the expected origin, chain, nonce or validity window");
  }

  return parsed;
}
