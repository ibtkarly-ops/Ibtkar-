// Pure logic of the push sender (no network), so it can be tested without Deno.
export type Notif = { id?: string; user_id: string; type: string; title: string; body?: string | null };
export type Payload = { title: string; body: string; url: string; tag: string; lang: "ar" | "en" };
type Texts = Record<string, { ar: string; en: string }>;
type Links = Record<string, [string, string]>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GENERIC = { ar: "إشعار جديد من ابتكار", en: "New notification from IBTIKAR" };

/** Constant-time comparison of the shared secret the database trigger sends. */
export function authorised(header: string | null | undefined, secret: string | null | undefined): boolean {
  if (!header || !secret || header.length !== secret.length) return false;
  let d = 0;
  for (let i = 0; i < secret.length; i++) d |= header.charCodeAt(i) ^ secret.charCodeAt(i);
  return d === 0;
}

/** The page the tap should open: the same routes the bell links to. */
export function urlFor(n: Notif, links: Links): string {
  const l = links[n.type];
  if (!l) return "/#/app";
  const [base, suffix] = l;
  if (base.endsWith("/")) {
    const id = String(n.body ?? "").trim();
    return UUID.test(id) ? `/${base}${id}${suffix || ""}` : `/${base.replace(/\/$/, "")}`;
  }
  return `/${base}`;
}

export function buildPayload(n: Notif, lang: string, texts: Texts, links: Links): Payload {
  const lg: "ar" | "en" = lang === "en" ? "en" : "ar";
  const known = texts[n.type] ?? texts[n.title];
  // a title that is not one of our keys (free text written by a function) is shown as it is
  const free = /[\s\u0600-\u06FF]/.test(n.title) ? n.title : "";
  const title = (known && known[lg]) || free || GENERIC[lg];
  const body = n.body && !UUID.test(String(n.body).trim()) ? String(n.body).slice(0, 140) : "";
  return { title: title.slice(0, 120), body, url: urlFor(n, links), tag: `${n.type}:${n.id ?? ""}`.slice(0, 80), lang: lg };
}

/** 404 / 410 mean the browser forgot the subscription: remove it. Anything else is a temporary failure. */
export const isGone = (status: number | undefined) => status === 404 || status === 410;
