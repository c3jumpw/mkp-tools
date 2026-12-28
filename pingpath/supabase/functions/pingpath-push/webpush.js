/**
 * =========================================================================
 * webpush.js: sends one Web Push message
 * =========================================================================
 * PURPOSE
 *   Encrypts a message for one phone (RFC 8291, aes128gcm), signs it with
 *   this app's key (VAPID, RFC 8292) and posts it to the phone's push
 *   service. Only WebCrypto and fetch, so it runs in Supabase Edge
 *   Functions and in Node tests with no packages.
 *
 * SAFETY
 *   Endpoints come from the browser, so only the four real push services
 *   are allowed. Anything else is refused before a request is made.
 *
 * ORIGIN
 *   Copied from mission/supabase/mission-push/webpush.js on 2026-12-28. The
 *   only change is the Topic, which each message now brings itself.
 * =========================================================================
 */
const te = new TextEncoder();
/** Bytes to base64url and back. */
export const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/** Join byte arrays. */
const cat = (...xs) => { const out = new Uint8Array(xs.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of xs) { out.set(x, i); i += x.length; } return out; };

/** Whether an endpoint belongs to Apple, Google, Mozilla or Microsoft push. */
export function allowed(endpoint) {
  try { const u = new URL(endpoint); return u.protocol === 'https:' && !u.port && (/^(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com)$/.test(u.hostname) || /\.(push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)$/.test(u.hostname)); } catch (e) { return false; }
}

/** Make this app's signing key pair. @returns {{pub:string, jwk:object}} */
export async function makeKeys() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)), jwk: await crypto.subtle.exportKey('jwk', k.privateKey) };
}

/** HKDF with SHA-256. */
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

/** Encrypt text for one subscription. @returns {Uint8Array} the aes128gcm body */
export async function encrypt(text, p256dh, auth) {
  const ua = unb64(p256dh), secret = unb64(auth), salt = crypto.getRandomValues(new Uint8Array(16));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const me = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, me.privateKey, 256));
  const ikm = await hkdf(secret, shared, cat(te.encode('WebPush: info\0'), ua, mine), 32);
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(te.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), mine, body); // record size 4096, key length 65
}

/** The signed Authorization header for one push service. */
export async function vapid(endpoint, keys, subject, now = Date.now()) {
  const part = (o) => b64(te.encode(JSON.stringify(o)));
  const head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject });
  const k = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return 'vapid t=' + head + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, te.encode(head))) + ', k=' + keys.pub;
}

/**
 * Send one message.
 * @param {{endpoint,p256dh,auth}} sub
 * @param {object} msg JSON for the service worker: {title, body, url, tag}; tag is also the Topic, so a newer message replaces a waiting one
 * @returns {number} the push service's status; 0 when it couldn't be tried
 */
export async function send(sub, msg, keys, subject, ttl = 4 * 3600) {
  if (!allowed(sub.endpoint)) return 0;
  try {
    const body = await encrypt(JSON.stringify(msg), sub.p256dh, sub.auth);
    const res = await fetch(sub.endpoint, { method: 'POST', redirect: 'error', headers: { TTL: String(ttl), Urgency: 'high', Topic: msg.tag, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: await vapid(sub.endpoint, keys, subject) }, body });
    await res.body?.cancel();
    return res.status;
  } catch (e) { return 0; }
}
