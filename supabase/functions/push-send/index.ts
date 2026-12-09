// push-send: called by the database trigger notifications_push() for every new notification.
// Sends a Web Push message to every device the user allowed. Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
// The caller proves itself with the header x-push-secret, which must equal platform_settings 'push.secret'.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { authorised, buildPayload, isGone, type Notif } from "./core.ts";
import { LINKS, TEXTS } from "./text.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  const { data: s } = await db.from("platform_settings").select("value").eq("key", "push.secret").maybeSingle();
  if (!authorised(req.headers.get("x-push-secret"), s?.value)) return reply({ error: "forbidden" }, 403);

  const pub = Deno.env.get("VAPID_PUBLIC_KEY"), priv = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!pub || !priv) return reply({ error: "not_configured" }, 503);
  webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:admin@ibtkar.ly", pub, priv);

  let n: Notif;
  try { n = await req.json(); } catch { return reply({ error: "bad_json" }, 400); }
  if (!n || typeof n.user_id !== "string" || typeof n.type !== "string") return reply({ error: "bad_notification" }, 400);

  const [{ data: subs }, { data: prof }] = await Promise.all([
    db.from("push_subscriptions").select("id,endpoint,p256dh,auth,fail_count").eq("user_id", n.user_id),
    db.from("profiles").select("lang").eq("id", n.user_id).maybeSingle(),
  ]);
  if (!subs?.length) return reply({ ok: true, sent: 0 });
  const payload = JSON.stringify(buildPayload({ ...n, title: String(n.title ?? "") }, prof?.lang ?? "ar", TEXTS, LINKS));

  let sent = 0;
  await Promise.all(subs.map(async (x) => {
    try {
      await webpush.sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, payload, { TTL: 86400, urgency: "high" });
      sent++;
      await db.from("push_subscriptions").update({ last_ok_at: new Date().toISOString(), fail_count: 0 }).eq("id", x.id);
    } catch (e) {
      const st = (e as { statusCode?: number }).statusCode;
      // 404/410: the browser forgot it. Other errors are temporary: keep it, but give up after 8 failures in a row.
      if (isGone(st) || (x.fail_count ?? 0) >= 7) await db.from("push_subscriptions").delete().eq("id", x.id);
      else await db.from("push_subscriptions").update({ fail_count: (x.fail_count ?? 0) + 1 }).eq("id", x.id);
    }
  }));
  return reply({ ok: true, sent });
});
