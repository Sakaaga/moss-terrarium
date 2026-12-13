// 作品のクラウド保存API（Cloudflare Worker + D1）。ダッシュボードの「コードを編集」に貼り付けて使います。
// D1は、このWorkerの「設定 → バインディング」で、変数名 DB として追加します。
const APP_ID = 'b4e89fc6-75b5-4ce9-84c8-c499ee2a2545'; // Tsukuttaのapp-id
const MAX_BYTES = 300000;   // 1作品あたりの上限
const MAX_PROJECTS = 100;   // 1ユーザーあたりの作品数の上限
const ID_RE = /^[a-z0-9]{4,32}$/;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS } });
const err = (s, code, msg) => json({ error: msg, code }, s);

// Tsukuttaのトークンを検証してユーザーIDを返す（appIdの照合は必須）
const cache = new Map();
async function auth(request, env) {
  const m = /^Bearer (.+)$/.exec(request.headers.get('Authorization') || '');
  if (!m) return null;
  const tk = m[1], hit = cache.get(tk);
  if (hit && hit.exp > Date.now()) return hit.uid;
  const r = await fetch('https://tsukutta.app/api/sdk/v1/verify', { method: 'POST', headers: { Authorization: 'Bearer ' + tk } }).catch(() => null);
  if (!r || !r.ok) return null;
  const j = await r.json().catch(() => null);
  if (!j || j.valid !== true || j.appId !== (env.TSUKUTTA_APP_ID || APP_ID) || !j.userId) return null;
  if (cache.size > 500) cache.clear();
  cache.set(tk, { uid: String(j.userId), exp: Date.now() + 60000 });
  return String(j.userId);
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (!env.DB) return err(500, 'no_db', 'D1 binding "DB" is not configured');
    const uid = await auth(request, env);
    if (!uid) return err(401, 'unauthorized', 'login required');
    const path = new URL(request.url).pathname.replace(/^\/api/, '').split('/').filter(Boolean);
    if (path[0] !== 'projects' || path.length > 2) return err(404, 'not_found', 'not found');
    const id = path[1], method = request.method;

    if (!id) {
      if (method !== 'GET') return err(405, 'method', 'method not allowed');
      const { results } = await env.DB.prepare('SELECT id, name, t FROM projects WHERE user_id = ?1 ORDER BY t DESC').bind(uid).all();
      return json({ projects: results });
    }
    if (!ID_RE.test(id)) return err(400, 'bad_id', 'bad id');

    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT name, t, data FROM projects WHERE user_id = ?1 AND id = ?2').bind(uid, id).first();
      return row ? json(row) : err(404, 'not_found', 'not found');
    }
    if (method === 'PUT') {
      const text = await request.text();
      if (text.length > MAX_BYTES) return err(413, 'too_large', 'too large');
      let b;
      try { b = JSON.parse(text); } catch { return err(400, 'bad_json', 'bad json'); }
      if (!b || typeof b.data !== 'string' || !Number.isFinite(b.t)) return err(400, 'bad_body', 'bad body');
      const name = String(b.name || '').slice(0, 60);
      const ex = await env.DB.prepare('SELECT 1 AS x FROM projects WHERE user_id = ?1 AND id = ?2').bind(uid, id).first();
      if (!ex) {
        const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM projects WHERE user_id = ?1').bind(uid).first();
        if (c && c.n >= MAX_PROJECTS) return err(403, 'limit', 'project limit reached');
      }
      await env.DB.prepare('INSERT INTO projects (user_id, id, name, t, data) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(user_id, id) DO UPDATE SET name = excluded.name, t = excluded.t, data = excluded.data')
        .bind(uid, id, name, Math.floor(b.t), b.data).run();
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM projects WHERE user_id = ?1 AND id = ?2').bind(uid, id).run();
      return json({ ok: true });
    }
    return err(405, 'method', 'method not allowed');
  },
};
