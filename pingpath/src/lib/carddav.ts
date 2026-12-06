/**
 * A small CardDAV client for iCloud Contacts: find the address book, list the
 * cards with their version tags, and fetch the ones that changed.
 * Server-only: it carries the Apple ID and app-specific password.
 */

export const ICLOUD_ROOT = "https://contacts.icloud.com/";

export class DavError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

export type DavAuth = { appleId: string; password: string };

type DavResponse = { href: string; status: number; props: Record<string, string> };

const ALLOWED_HOST = /(^|\.)icloud\.com$/i;

function authHeader({ appleId, password }: DavAuth) {
  return "Basic " + Buffer.from(`${appleId}:${password}`, "utf8").toString("base64");
}

/** A DAV request that follows redirects itself, so the password only ever goes to icloud.com. */
async function dav(
  auth: DavAuth,
  method: string,
  url: string,
  body: string,
  depth: "0" | "1",
  timeoutMs = 25000
): Promise<{ status: number; text: string; url: string }> {
  let target = url;
  for (let hop = 0; hop < 4; hop++) {
    const host = new URL(target).hostname;
    if (!ALLOWED_HOST.test(host)) throw new DavError(`iCloud sent PingPath to an unexpected address (${host}).`);
    let res: Response;
    try {
      res = await fetch(target, {
        method,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          Authorization: authHeader(auth),
          Depth: depth,
          "Content-Type": "application/xml; charset=utf-8",
          Accept: "application/xml, text/xml",
          "User-Agent": "PingPath/1.7 (contacts sync)",
        },
        body,
      });
    } catch {
      throw new DavError("Couldn't reach iCloud. Try again in a minute.");
    }
    if ([301, 302, 307, 308].includes(res.status)) {
      const loc = res.headers.get("location");
      if (!loc) break;
      target = new URL(loc, target).toString();
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      throw new DavError(
        "Apple didn't accept that Apple ID and app-specific password. Check the email, and make a new app-specific password if needed.",
        res.status
      );
    }
    if (res.status === 429 || res.status === 503) {
      throw new DavError("iCloud is busy right now. PingPath will pick up where it stopped next time.", res.status);
    }
    if (res.status !== 207 && !res.ok) throw new DavError(`iCloud returned an error (${res.status}).`, res.status);
    return { status: res.status, text: await res.text(), url: target };
  }
  throw new DavError("iCloud redirected too many times.");
}

/* ------------------------------------------------------------ XML reading */

function decode(s: string): string {
  const cdata = s.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  if (cdata) return cdata[1];
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&amp;/g, "&");
}

const tag = (name: string) =>
  new RegExp(`<(?:[\\w.-]+:)?${name}\\b[^>]*?(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}>)`, "i");
const tagAll = (name: string) =>
  new RegExp(`<(?:[\\w.-]+:)?${name}\\b[^>]*?(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}>)`, "gi");

/** A 207 Multi-Status body → one entry per <response>, with the props that came back 200. */
export function parseMultistatus(xml: string): DavResponse[] {
  const out: DavResponse[] = [];
  for (const m of xml.matchAll(tagAll("response"))) {
    const body = m[1] ?? "";
    const href = decode((body.match(tag("href"))?.[1] ?? "").trim());
    const props: Record<string, string> = {};
    let status = 200;
    const own = body.replace(tagAll("propstat"), "").match(tag("status"))?.[1];
    if (own) status = Number(own.match(/\s(\d{3})\s?/)?.[1] ?? 200);
    for (const ps of body.matchAll(tagAll("propstat"))) {
      const psBody = ps[1] ?? "";
      const st = Number(psBody.match(tag("status"))?.[1]?.match(/\s(\d{3})\s?/)?.[1] ?? 200);
      if (st !== 200) continue;
      const prop = psBody.match(tag("prop"))?.[1] ?? "";
      for (const name of [
        "getetag",
        "address-data",
        "displayname",
        "resourcetype",
        "current-user-principal",
        "addressbook-home-set",
      ]) {
        const v = prop.match(tag(name));
        if (v) props[name] = v[1] ?? "";
      }
    }
    out.push({ href, status, props });
  }
  return out;
}

const innerHref = (v: string | undefined) => (v ? decode((v.match(tag("href"))?.[1] ?? "").trim()) : "");

/* ------------------------------------------------------------ discovery */

/** Finds the person's iCloud address book. Also how PingPath checks a new password works. */
export async function discoverAddressBook(auth: DavAuth): Promise<string> {
  const principalRes = await dav(
    auth,
    "PROPFIND",
    ICLOUD_ROOT,
    `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>`,
    "0"
  );
  const principal = innerHref(parseMultistatus(principalRes.text)[0]?.props["current-user-principal"]);
  if (!principal) throw new DavError("iCloud didn't say where your contacts are.");
  const principalUrl = new URL(principal, principalRes.url).toString();

  const homeRes = await dav(
    auth,
    "PROPFIND",
    principalUrl,
    `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav"><d:prop><card:addressbook-home-set/></d:prop></d:propfind>`,
    "0"
  );
  const home = innerHref(parseMultistatus(homeRes.text)[0]?.props["addressbook-home-set"]);
  if (!home) throw new DavError("iCloud didn't say where your address book is.");
  const homeUrl = new URL(home, homeRes.url).toString();

  const booksRes = await dav(
    auth,
    "PROPFIND",
    homeUrl,
    `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:displayname/></d:prop></d:propfind>`,
    "1"
  );
  const books = parseMultistatus(booksRes.text).filter((r) => /addressbook/i.test(r.props.resourcetype ?? ""));
  if (!books.length) throw new DavError("No address book was found in this iCloud account. Is Contacts turned on in iCloud?");
  // iCloud has one, named "card".
  const book = books.find((b) => /\/card\/?$/.test(b.href)) ?? books[0];
  return new URL(book.href, booksRes.url).toString();
}

/* ------------------------------------------------------------ cards */

/** Every card in the address book with its version tag. */
export async function listCards(auth: DavAuth, bookUrl: string): Promise<{ href: string; etag: string }[]> {
  const res = await dav(
    auth,
    "PROPFIND",
    bookUrl,
    `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:getetag/><d:resourcetype/></d:prop></d:propfind>`,
    "1",
    40000
  );
  const bookPath = new URL(bookUrl).pathname.replace(/\/?$/, "/");
  return parseMultistatus(res.text)
    .filter((r) => r.status === 200 && r.href && r.href.replace(/\/?$/, "/") !== bookPath)
    .filter((r) => !/collection/i.test(r.props.resourcetype ?? ""))
    .map((r) => ({ href: r.href, etag: decode(r.props.getetag ?? "").trim() }));
}

/** The vCards for these cards (hrefs as listCards returned them). */
export async function fetchCards(
  auth: DavAuth,
  bookUrl: string,
  hrefs: string[]
): Promise<{ href: string; etag: string; vcard: string | null }[]> {
  if (!hrefs.length) return [];
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const res = await dav(
    auth,
    "REPORT",
    bookUrl,
    `<?xml version="1.0" encoding="utf-8"?><card:addressbook-multiget xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav"><d:prop><d:getetag/><card:address-data/></d:prop>${hrefs
      .map((h) => `<d:href>${esc(h)}</d:href>`)
      .join("")}</card:addressbook-multiget>`,
    "1",
    40000
  );
  return parseMultistatus(res.text).map((r) => ({
    href: r.href,
    etag: decode(r.props.getetag ?? "").trim(),
    vcard: r.status === 200 && r.props["address-data"] ? decode(r.props["address-data"]) : null,
  }));
}
