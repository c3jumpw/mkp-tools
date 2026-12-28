// The alert sender's encryption, opened again the way a phone does.
import test from "node:test";
import assert from "node:assert/strict";
import { allowed, b64, encrypt, makeKeys, vapid } from "../../supabase/functions/pingpath-push/webpush.js";

const te = new TextEncoder();
const join = (...xs) => Uint8Array.from(xs.flatMap((x) => [...x]));
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}

test("a phone can open what the sender encrypts", async () => {
  const phone = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", phone.publicKey));
  const secret = crypto.getRandomValues(new Uint8Array(16));
  const body = await encrypt("José 🎂", b64(pub), b64(secret));
  const [salt, sender, sealed] = [body.slice(0, 16), body.slice(21, 86), body.slice(86)];
  const senderKey = await crypto.subtle.importKey("raw", sender, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: senderKey }, phone.privateKey, 256));
  const ikm = await hkdf(secret, shared, join(te.encode("WebPush: info\0"), pub, sender), 32);
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["decrypt"]);
  const iv = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const open = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, sealed));
  assert.equal(new TextDecoder().decode(open.slice(0, -1)), "José 🎂");
});

test("the signature checks out against the public key", async () => {
  const keys = await makeKeys();
  const [, jwt, pub] = (await vapid("https://web.push.apple.com/abc", keys, "https://pingpath.mkcworkspace.com")).match(/^vapid t=(.+), k=(.+)$/);
  const [h, p, s] = jwt.split(".");
  const raw = (x) => Uint8Array.from(Buffer.from(x, "base64url"));
  const k = await crypto.subtle.importKey("raw", raw(pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, raw(s), te.encode(`${h}.${p}`)));
  assert.equal(JSON.parse(Buffer.from(p, "base64url")).aud, "https://web.push.apple.com");
});

test("only real push services are ever contacted", () => {
  for (const ok of ["https://fcm.googleapis.com/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x"]) assert.ok(allowed(ok));
  for (const no of ["http://fcm.googleapis.com/x", "https://example.com/x", "https://fcm.googleapis.com.example.com/x", "https://web.push.apple.com:8443/x", "nope"]) assert.ok(!allowed(no));
});
