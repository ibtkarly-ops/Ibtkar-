// Cloudflare Worker: رفع وعرض شعارات المحلات على R2 (بدون سيرفر).
// POST /upload  (Authorization: Bearer <supabase access_token>, body = صورة webp/png/jpeg ≤ 400KB) -> {url}
// GET  /logo/<uid>/<file>  -> الصورة (كاش سنة)
// المتغيرات: SUPABASE_URL , SUPABASE_KEY (publishable) ، وربط R2 باسم LOGOS
const MAX = 400 * 1024, TYPES = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' };
const cors = o => ({ 'Access-Control-Allow-Origin': o || '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Vary': 'Origin' });

export default {
  async fetch(req, env) {
    const u = new URL(req.url), h = cors(env.ALLOW_ORIGIN);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });

    if (req.method === 'GET' && u.pathname.startsWith('/logo/')) {
      const key = decodeURIComponent(u.pathname.slice(6));
      if (!/^[0-9a-f-]{36}\/[\w.-]{1,60}$/.test(key)) return new Response('bad', { status: 400, headers: h });
      const o = await env.LOGOS.get(key);
      if (!o) return new Response('not found', { status: 404, headers: h });
      return new Response(o.body, { headers: { ...h, 'Content-Type': o.httpMetadata.contentType, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
    }

    if (req.method === 'POST' && u.pathname === '/upload') {
      const ext = TYPES[(req.headers.get('content-type') || '').split(';')[0]];
      if (!ext) return new Response('bad type', { status: 415, headers: h });
      const auth = req.headers.get('authorization') || '';
      // نتحقق من هوية المستخدم عند Supabase (لا نثق بأي شيء من العميل)
      const r = await fetch(env.SUPABASE_URL + '/auth/v1/user', { headers: { Authorization: auth, apikey: env.SUPABASE_KEY } });
      if (!r.ok) return new Response('unauthorized', { status: 401, headers: h });
      const uid = (await r.json()).id;
      const buf = await req.arrayBuffer();
      if (!buf.byteLength || buf.byteLength > MAX) return new Response('too big', { status: 413, headers: h });
      const key = `${uid}/${Date.now()}.${ext}`;
      await env.LOGOS.put(key, buf, { httpMetadata: { contentType: req.headers.get('content-type').split(';')[0] } });
      return new Response(JSON.stringify({ url: `${u.origin}/logo/${key}` }), { headers: { ...h, 'Content-Type': 'application/json' } });
    }
    return new Response('khatm logos', { status: 200, headers: h });
  }
};
