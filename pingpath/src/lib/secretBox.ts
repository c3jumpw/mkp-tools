/**
 * Encrypts small secrets (the iCloud app-specific password) before they go
 * into the database, with a key only PingPath's server has: the Vercel
 * environment variable ICLOUD_SECRET_KEY. Server-only.
 *
 * AES-256-GCM, a fresh 12-byte IV each time, and the owner's user id as
 * associated data, so a value copied onto another account's row won't open.
 * Stored as "v1.<iv>.<tag>.<ciphertext>" (base64url).
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

export class SecretKeyError extends Error {}

function key(): Buffer {
  const secret = process.env.ICLOUD_SECRET_KEY ?? "";
  if (secret.length < 24) {
    throw new SecretKeyError(
      "PingPath's server isn't set up to store this password securely yet (ICLOUD_SECRET_KEY is missing or too short)."
    );
  }
  return Buffer.from(hkdfSync("sha256", secret, "pingpath-icloud", "app-password-v1", 32));
}

/** True when the server has a key to encrypt with. */
export function secretKeyReady(): boolean {
  return (process.env.ICLOUD_SECRET_KEY ?? "").length >= 24;
}

export function sealSecret(plain: string, owner: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(owner, "utf8"));
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), ct].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function openSecret(sealed: string, owner: string): string {
  const [version, iv, tag, ct] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !ct) throw new SecretKeyError("The saved password isn't in a format PingPath can read.");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    decipher.setAAD(Buffer.from(owner, "utf8"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
  } catch (e) {
    if (e instanceof SecretKeyError) throw e;
    throw new SecretKeyError("PingPath couldn't unlock the saved password (the server key changed).");
  }
}
