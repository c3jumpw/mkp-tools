/**
 * Facebook profiles are kept as the short part of the address: a username
 * ("jordan.ellis.5"), or the number for people who never picked one.
 */
export function cleanFacebook(input: string | null | undefined): string | null {
  let s = (input ?? "").trim().replace(/^@/, "");
  if (!s) return null;
  if (/[/?]|facebook\.com|fb\.com/i.test(s)) {
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    } catch {
      return null;
    }
    if (!/(^|\.)(facebook|fb)\.com$/i.test(url.hostname)) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "profile.php") s = url.searchParams.get("id") ?? "";
    // /people/Jordan-Ellis/1000123 is how Facebook writes someone with no username.
    else if (parts[0] === "people") s = parts[2] ?? "";
    // The app's Share button gives /share/abc123/.
    else if (parts[0] === "share" && parts[1]) return /^[A-Za-z0-9]+$/.test(parts[1]) ? `share/${parts[1]}` : null;
    else s = parts[0] ?? "";
  }
  return /^[A-Za-z0-9.]{3,80}$/.test(s) ? s : null;
}

export function facebookProfileUrl(handle: string): string {
  return /^\d+$/.test(handle) ? `https://www.facebook.com/profile.php?id=${handle}` : `https://www.facebook.com/${handle}`;
}
