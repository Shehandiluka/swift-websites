// Swift Akuru app backend: Google sign-in, anonymous install stats, the keyboard translator and the owner's admin dashboard.
// The translator receives only the text the user asks to translate; it is passed to Google and never stored or logged.
// API keys stay here (config table), never in the apps. Admin pages are protected by a password (hash in config) and
// an HttpOnly signed cookie.
import { ADMIN_HTML } from "./admin.html.js";
import { PRIVACY_HTML } from "./privacy.html.js";
import { DELETE_HTML } from "./delete.html.js";
import qrcode from "qrcode-generator";
import { newsList, newsAdmin, newsTest, newsImage } from "./news.js";

const DAY = 86400;
const now = () => Math.floor(Date.now() / 1000);
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const randomHex = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return hex(a); };
const sha256 = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function hmac(key, s) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(s)));
}
function safeEq(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

class AppError extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const fail = (s, c) => { throw new AppError(s, c); };
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, DELETE, OPTIONS" };
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS, ...extra } });
const clean = (v, max) => typeof v === "string" ? v.slice(0, max).replace(/[\u0000-\u001f]/g, "") : null;

async function cfg(env, k) {
  // Speed: AI / translate settings are read on every request; keep them for 60 s in this Worker instance.
  // Only these keys — admin passwords, session keys and tokens are always read fresh (fail closed on rotation).
  if (CACHED_CFG.has(k)) { const c = CFG_CACHE.get(k); if (c && c.exp > Date.now()) return c.v; }
  const r = await env.DB.prepare("SELECT v FROM config WHERE k=?").bind(k).first();
  const v = r ? r.v : null;
  if (CACHED_CFG.has(k)) CFG_CACHE.set(k, { v, exp: Date.now() + 60_000 });
  return v;
}
const CACHED_CFG = new Set(["gemini_key", "translate_key", "ai_model", "tr_limits", "klipy_key"]);
const CFG_CACHE = new Map();
async function cfgOrCreate(env, k, make) {
  let v = await cfg(env, k);
  if (!v) { v = make(); await env.DB.prepare("INSERT OR IGNORE INTO config (k, v) VALUES (?, ?)").bind(k, v).run(); v = await cfg(env, k); }
  return v;
}
async function limit(env, key, max, win) {
  const t = now();
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (k, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT(k) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start + ?3 <= ?2 THEN 1 ELSE rate_limits.count + 1 END,
       window_start = CASE WHEN rate_limits.window_start + ?3 <= ?2 THEN ?2 ELSE rate_limits.window_start END
     RETURNING count`).bind(key, t, win).first();
  if (row.count > max) fail(429, "rate_limited");
}
const ip = req => req.headers.get("cf-connecting-ip") || "unknown";

export function isAppRoute(p) { return p === "/privacy" || p === "/delete-account" || p.startsWith("/v1/app/") || p.startsWith("/auth/google") || p === "/auth/apple" || p === "/admin" || p.startsWith("/admin/"); }

export async function appRoute(req, env, url) {
  try {
    const p = url.pathname.replace(/\/+$/, "") || "/";
    const M = req.method;
    if (p === "/privacy" && M === "GET") return new Response(PRIVACY_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" } });
    if (p === "/delete-account" && M === "GET") return new Response(DELETE_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600" } });
    if (p === "/v1/app/ping" && M === "POST") return await ping(req, env);
    if (p === "/v1/app/translate" && M === "POST") return await translateRoute(req, env);
    if (p === "/v1/app/reply" && M === "POST") return await replyRoute(req, env);
    if (p === "/v1/app/voice" && M === "POST") return await voiceRoute(req, env);
    if (p === "/v1/app/ai" && M === "POST") return await aiRoute(req, env);
    if (p === "/v1/app/gifs" && M === "GET") return await gifsRoute(req, env, url);
    if (p.startsWith("/v1/app/news/img/") && M === "GET") return await newsImage(env, p.slice("/v1/app/news/img/".length));
    if (p === "/v1/app/news" && M === "GET") return json({ items: await newsList(env, url) }, 200, { "cache-control": "public, max-age=120" });
    // Firebase options for the phone (public values from google-services.json), so the app needs no rebuild
    if (p === "/v1/app/news/config" && M === "GET") { const c = await cfg(env, "fcm_app"); return json(c ? JSON.parse(c) : { enabled: false }, 200, { "cache-control": "public, max-age=600" }); }
    if (p === "/v1/app/backup" && M === "PUT") return await backupPut(req, env);
    if (p === "/v1/app/backup" && M === "GET") return await backupGet(req, env, url);
    if (p === "/v1/app/backup" && M === "DELETE") { const a = await account(req, env); await env.MEDIA.delete(`backup/${a.id}/words.json`); return json({ ok: true }); }
    if (p === "/v1/app/config" && M === "GET") return json({ googleSignIn: !!(await googleClient(env)) });
    if (p === "/auth/google/start" && M === "GET") return await googleStart(req, env, url);
    if (p === "/auth/apple" && M === "POST") return await appleSignIn(req, env);
    if (p === "/auth/google/callback" && M === "GET") return await googleCallback(req, env, url);
    if (p === "/v1/app/me" && M === "GET") { const a = await account(req, env); return json({ account: accountJSON(a) }); }
    if (p === "/v1/app/logout" && M === "POST") {
      const t = bearer(req); if (t) await env.DB.prepare("DELETE FROM app_sessions WHERE token_hash=?").bind(await sha256(t)).run();
      return json({ ok: true });
    }
    if (p === "/v1/app/account" && M === "DELETE") {
      const a = await account(req, env);
      await env.MEDIA.delete(`backup/${a.id}/words.json`);
      await env.DB.batch([
        env.DB.prepare("DELETE FROM app_sessions WHERE account_id=?").bind(a.id),
        env.DB.prepare("UPDATE app_installs SET account_id=NULL WHERE account_id=?").bind(a.id),
        env.DB.prepare("DELETE FROM app_accounts WHERE id=?").bind(a.id),
      ]);
      return json({ ok: true });
    }
    if (p === "/admin" && M === "GET") return new Response(ADMIN_HTML, { headers: {
      "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff", "strict-transport-security": "max-age=31536000; includeSubDomains",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
      "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" } });
    if (p === "/admin/login" && M === "POST") return await adminLogin(req, env);
    if (p === "/admin/code" && M === "POST") return await adminCode(req, env);
    if (p === "/admin/finish" && M === "GET") return await adminFinish(req, env, url);
    if (p === "/admin/logout" && M === "POST") return json({ ok: true }, 200, { "set-cookie": "sa_admin=; Path=/admin; Max-Age=0; HttpOnly; Secure; SameSite=Strict" });
    if (p.startsWith("/admin/api/")) { await adminAuth(req, env); return await adminApi(p, req, env, url); }
    fail(404, "not_found");
  } catch (e) {
    if (e instanceof AppError) return json({ error: e.code }, e.status);
    console.log("app_internal", e && e.name);
    return json({ error: "internal" }, 500);
  }
}

// ---------------------------------------------------------------- translator (Google Cloud Translation + cheapest Gemini)
// Plain text → Cloud Translation (first 500,000 characters a month are free). Over the monthly cap, or for replies and
// voice messages → the cheapest Gemini model with thinking off. Every install and IP has daily limits.
const LIMITS = { trReq: 200, trChars: 30000, reply: 80, voice: 25, ai: 60, gifs: 300, ipFactor: 3, monthChars: 490000, aiDay: 3000 };
async function limits(env) {
  let o = {}; try { o = JSON.parse((await cfg(env, "tr_limits")) || "{}"); } catch {}
  return { ...LIMITS, ...o };
}
const today = () => new Date().toISOString().slice(0, 10);
const month = () => new Date().toISOString().slice(0, 7);
async function bump(env, k, by, ttl) {
  const r = await env.DB.prepare(`INSERT INTO usage_counters (k, n, exp) VALUES (?1, ?2, ?3)
    ON CONFLICT(k) DO UPDATE SET n = usage_counters.n + ?2 RETURNING n`).bind(k, by, now() + ttl).first();
  return r.n;
}
async function counter(env, k) { const r = await env.DB.prepare("SELECT n FROM usage_counters WHERE k=?").bind(k).first(); return r ? r.n : 0; }
async function guard(env, req, b, kind, max) {
  const id = clean(b.installId, 40);
  if (!id || !/^[0-9A-Fa-f-]{36}$/.test(id)) fail(400, "bad_install");
  const L = await limits(env), d = today();
  const [byId, byIp] = await Promise.all([bump(env, `${kind}:i:${id}:${d}`, 1, 2 * DAY), bump(env, `${kind}:ip:${ip(req)}:${d}`, 1, 2 * DAY)]);
  if (byId > max || byIp > max * L.ipFactor) fail(429, "daily_limit");
  if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM usage_counters WHERE exp < ?").bind(now()).run();
  return { id, L };
}
const LANG_RE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
const nameOf = (b, code) => clean(b.targetName, 40) || code;

export async function gemini(env, parts, wantJSON) {
  const key = env.GEMINI_KEY || await cfg(env, "gemini_key");
  if (!key) fail(503, "ai_not_configured");
  const [L, model] = await Promise.all([limits(env), cfg(env, "ai_model")]);
  // the daily safety cap is counted while the model is already working (saves a round trip)
  const capP = bump(env, `ai:all:${today()}`, 1, 2 * DAY);
  const call = async model => {
    const gen = { temperature: 0.2 };
    if (wantJSON) gen.responseMimeType = "application/json";
    if (/2\.5-flash/.test(model)) gen.thinkingConfig = { thinkingBudget: 0 };   // translating needs no "thinking" (it costs extra)
    return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: gen }) });
  };
  const use = model || "gemini-flash-lite-latest";
  let [r] = await Promise.all([call(use), capP.then(n => { if (n > L.aiDay) fail(429, "busy"); })]);
  if (!r.ok && (r.status === 404 || r.status === 400) && use !== "gemini-flash-lite-latest") r = await call("gemini-flash-lite-latest");
  if (!r.ok) { console.log("gemini_status", r.status); fail(502, "ai_failed"); }
  const j = await r.json();
  const t = (j.candidates?.[0]?.content?.parts || []).map(x => x.text || "").join("").trim();
  if (!t) fail(502, "ai_empty");
  return t;
}
// Models sometimes write Sinhala as \u escapes, even broken ones (\u0dd). Be forgiving.
const unU = v => typeof v === "string" ? v.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) : v;
function parseJSON(t) {
  const raw = t.replace(/^\s*```(json)?/i, "").replace(/```\s*$/, "").trim();
  const clean = o => { if (o && typeof o === "object") for (const k of Object.keys(o)) o[k] = unU(o[k]); return o; };
  try { return clean(JSON.parse(raw)); } catch {}
  try { return clean(JSON.parse(raw.replace(/\\u(?![0-9a-fA-F]{4})[0-9a-fA-F]{0,3}/g, ""))); } catch {}
  const o = {};
  for (const m of raw.matchAll(/"(\w+)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) {
    let v = m[2].replace(/\\u(?![0-9a-fA-F]{4})[0-9a-fA-F]{0,3}/g, "");
    try { v = JSON.parse('"' + v + '"'); } catch { v = unU(v).replace(/\\(["\\/])/g, "$1").replace(/\\n/g, "\n"); }
    o[m[1]] = v;
  }
  return Object.keys(o).length ? o : null;
}
const NO_ESC = "Write every language in its own real characters (UTF-8). Never use \\u escape sequences.";

export async function cloudTranslate(env, text, target) {
  const key = env.TRANSLATE_KEY || await cfg(env, "translate_key");
  if (!key) return null;
  const r = await fetch("https://translation.googleapis.com/language/translate/v2", {
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ q: text, target, format: "text" }) });
  if (!r.ok) { console.log("translate_status", r.status); return null; }
  const t = (await r.json())?.data?.translations?.[0];
  return t ? { translation: t.translatedText, source: t.detectedSourceLanguage || null } : null;
}

async function translateRoute(req, env) {
  const b = await req.json().catch(() => fail(400, "bad_json"));
  const text = typeof b.text === "string" ? b.text.slice(0, 4000) : "";
  const target = typeof b.target === "string" && LANG_RE.test(b.target) ? b.target : null;
  if (!text.trim() || !target) fail(400, "bad_request");
  // Singlish (Sinhala in English letters) — Google Translate doesn't understand it, Gemini does
  const latin = /^[\x00-\x7F\s]*$/.test(text);
  const singlishHint = latin && b.maybeSinglish === true;
  const monthKey = `trm:${month()}`;
  // Speed: start the translation straight away and check the limits at the same time (one round trip, not five)
  const googleP = singlishHint ? null : cloudTranslate(env, text, target).catch(() => null);
  const L0 = await limits(env);
  const { id, L } = await guard(env, req, b, "tr", L0.trReq);
  const [used, monthUsed] = await Promise.all([bump(env, `trc:i:${id}:${today()}`, text.length, 2 * DAY), googleP ? counter(env, monthKey) : 0]);
  if (used > L.trChars) fail(429, "daily_limit");
  if (googleP && monthUsed + text.length <= L.monthChars) {
    const r = await googleP;
    if (r) { await bump(env, monthKey, text.length, 40 * DAY); return json({ ...r, engine: "google" }); }
  }
  const name = nameOf(b, target);
  const out = await gemini(env, [{ text: `You are a translator for chat messages. Detect the language of MESSAGE and translate it into ${name} ` +
    `(write ${name} in its own script; Sinhala must be in Sinhala Unicode script, natural everyday Sinhala). ` +
    `If MESSAGE is Singlish (Sinhala written in Latin letters) treat it as Sinhala. Keep emojis, names and numbers. ` +
    `${NO_ESC} Respond with JSON only: {"code": "<ISO 639-1 code of the message>", "translation": "<the translation>"}\n\nMESSAGE:\n${text}` }], true);
  const j = parseJSON(out);
  return json({ translation: (j && j.translation) || out, source: (j && j.code) || null, engine: "ai" });
}

async function replyRoute(req, env) {
  const b = await req.json().catch(() => fail(400, "bad_json"));
  const text = typeof b.text === "string" ? b.text.slice(0, 2000) : "";
  const target = typeof b.target === "string" && LANG_RE.test(b.target) ? b.target : null;
  if (!text.trim() || !target) fail(400, "bad_request");
  // Sinhala / English reply → Google Translate (no AI cost). Singlish needs the AI (Google can't read it).
  const monthKey = `trm:${month()}`;
  const googleP = b.maybeSinglish === true ? null : cloudTranslate(env, text, target).catch(() => null);   // starts now (speed)
  const [{ L }, monthUsed] = await Promise.all([guard(env, req, b, "rp", (await limits(env)).reply), googleP ? counter(env, monthKey) : 0]);
  if (googleP && monthUsed + text.length <= L.monthChars) {
    const r = await googleP;
    if (r) { await bump(env, monthKey, text.length, 40 * DAY); return json({ reply: r.translation, engine: "google" }); }
  }
  const name = nameOf(b, target);
  let prompt = `Translate MY REPLY into ${name}, written in ${name}'s own script, as a natural, friendly chat message ` +
    `(the way a native speaker would text it). MY REPLY may be Sinhala, Singlish (Sinhala in Latin letters) or English. ` +
    `Keep emojis, names and numbers. Return ONLY the translated message, no quotes, no explanations.`;
  const ctx = typeof b.context === "string" ? b.context.slice(0, 1500) : "";
  if (ctx.trim()) prompt += `\n\nThe message I am replying to (for context only, do not translate it):\n${ctx}`;
  prompt += `\n\nMY REPLY:\n${text}`;
  return json({ reply: await gemini(env, [{ text: prompt }], false) });
}

async function voiceRoute(req, env) {
  const b = await req.json().catch(() => fail(400, "bad_json"));
  const target = typeof b.target === "string" && LANG_RE.test(b.target) ? b.target : null;
  const audio = typeof b.audio === "string" ? b.audio : "";
  const mime = typeof b.mime === "string" && /^audio\/[\w.+-]{2,20}$/.test(b.mime) ? b.mime : null;
  if (!target || !mime || !audio || audio.length > 3_000_000) fail(400, "bad_request");
  await guard(env, req, b, "vc", (await limits(env)).voice);
  const name = nameOf(b, target);
  const heard = parseJSON(await gemini(env, [{ inline_data: { mime_type: mime, data: audio } }, { text:
    `This is a voice message from a chat. Transcribe exactly what is said, in the original language and its own script ` +
    `(Sinhala in Sinhala script, Hebrew in Hebrew script…), and detect the language. If there is no clear speech (silence, music, noise), return an empty transcript — never guess. ${NO_ESC} ` +
    `Respond with JSON only: {"transcript": "<what was said>", "code": "<ISO 639-1 code>"}` }], true)) || {};
  const transcript = (heard.transcript || "").trim();
  if (!transcript) return json({ transcript: null, source: heard.code || null, translation: "(කතාවක් ඇහුණේ නෑ)" });
  const L = await limits(env), monthKey = `trm:${month()}`;
  if (heard.code !== target && (await counter(env, monthKey)) + transcript.length <= L.monthChars) {
    const r = await cloudTranslate(env, transcript, target);
    if (r) { await bump(env, monthKey, transcript.length, 40 * DAY); return json({ transcript, source: heard.code || r.source, translation: r.translation, engine: "google" }); }
  }
  if (heard.code === target) return json({ transcript, source: heard.code, translation: transcript });
  const t2 = parseJSON(await gemini(env, [{ text: `Translate MESSAGE into ${name} (its own script; Sinhala must be natural everyday Sinhala). ${NO_ESC} ` +
    `Respond with JSON only: {"translation": "<the translation>"}\n\nMESSAGE:\n${transcript}` }], true)) || {};
  return json({ transcript, source: heard.code || null, translation: t2.translation || transcript });
}

// ---------------------------------------------------------------- installs (anonymous stats)
async function ping(req, env) {
  await limit(env, "ping:" + ip(req), 120, 3600);
  const b = await req.json().catch(() => fail(400, "bad_json"));
  const id = clean(b.installId, 40);
  if (!id || !/^[0-9A-Fa-f-]{36}$/.test(id)) fail(400, "bad_install");
  let accountId = null;
  const t = bearer(req);
  if (t) { const s = await env.DB.prepare("SELECT account_id FROM app_sessions WHERE token_hash=?").bind(await sha256(t)).first(); if (s) accountId = s.account_id; }
  const n = now();
  const v = [clean(b.version, 20), clean(b.build, 10), clean(b.ios, 20), clean(b.model, 30), clean(b.locale, 20), clean(b.source, 20),
             b.keyboardOn ? 1 : 0, b.fullAccess === undefined || b.fullAccess === null ? null : (b.fullAccess ? 1 : 0)];
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO app_installs (install_id, account_id, app_version, build, ios, model, locale, source, keyboard_on, full_access, first_seen, last_seen, opens)
                    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11, 1)
                    ON CONFLICT(install_id) DO UPDATE SET account_id=COALESCE(?2, account_id), app_version=?3, build=?4, ios=?5, model=?6, locale=?7, source=?8,
                    keyboard_on=?9, full_access=COALESCE(?10, full_access), last_seen=?11, opens=opens+1`).bind(id, accountId, ...v, n),
    env.DB.prepare("INSERT OR IGNORE INTO app_daily (day, install_id) VALUES (?, ?)").bind(new Date(n * 1000).toISOString().slice(0, 10), id),
    ...(accountId ? [env.DB.prepare("UPDATE app_accounts SET last_seen=? WHERE id=?").bind(n, accountId)] : []),
  ]);
  return json({ ok: true });
}

// ---------------------------------------------------------------- Google sign-in (OAuth 2.0 + PKCE, server side)
async function googleClient(env) {
  const id = env.GOOGLE_CLIENT_ID || await cfg(env, "google_client_id");
  const secret = env.GOOGLE_CLIENT_SECRET || await cfg(env, "google_client_secret");
  return id && secret ? { id, secret } : null;
}
// The redirect URI registered with Google. Admin sign-in started on another of our domains still comes back here,
// then hands over to that domain with a one-time code.
const CANON = "https://swiftakuru-chat.shehandsandeep.workers.dev";
const ADMIN_HOSTS = ["akuru.swiftlabslk.com", "swiftakuru-chat.shehandsandeep.workers.dev", "chat.swiftlk.com"];
const callbackURL = url => (url.searchParams.get("admin") === "1" || url.pathname === "/auth/google/callback" ? CANON : url.origin) + "/auth/google/callback";

async function googleStart(req, env, url) {
  await limit(env, "gstart:" + ip(req), 30, 3600);
  const g = await googleClient(env);
  if (!g) return appRedirect({ error: "google_not_configured" });
  const state = randomHex(16), verifier = randomHex(32);
  const challenge = b64url(await crypto.subtle.digest("SHA-256", enc.encode(verifier)));
  // ?admin=1 → the admin dashboard's "Continue with Google"; marked in the state row, no app account is created
  const install = url.searchParams.get("admin") === "1" ? ADMIN_MARK + (ADMIN_HOSTS.includes(url.hostname) ? url.hostname : ADMIN_HOSTS[0]) : clean(url.searchParams.get("install"), 40);
  await env.DB.prepare("INSERT INTO oauth_states (state, verifier, install_id, created_at) VALUES (?, ?, ?, ?)").bind(state, verifier, install, now()).run();
  const q = new URLSearchParams({ client_id: g.id, redirect_uri: callbackURL(url), response_type: "code", scope: "openid email profile",
    state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account" });
  return Response.redirect("https://accounts.google.com/o/oauth2/v2/auth?" + q, 302);
}

function appRedirect(params) {
  return new Response(null, { status: 302, headers: { location: "swiftakuru://auth?" + new URLSearchParams(params), "cache-control": "no-store" } });
}

async function googleCallback(req, env, url) {
  const state = url.searchParams.get("state") || "", code = url.searchParams.get("code");
  const st = await env.DB.prepare("SELECT * FROM oauth_states WHERE state=?").bind(state).first();
  await env.DB.prepare("DELETE FROM oauth_states WHERE state=? OR created_at < ?").bind(state, now() - 900).run();
  const isAdmin = typeof st?.install_id === "string" && st.install_id.startsWith(ADMIN_MARK);
  const adminHost = isAdmin ? st.install_id.slice(ADMIN_MARK.length) : null;
  const back = isAdmin ? (p => adminRedirect(p, adminHost)) : appRedirect;
  if (url.searchParams.get("error")) return back({ error: "cancelled" });
  if (!st || !code || now() - st.created_at > 900) return back({ error: "expired" });
  const g = await googleClient(env);
  if (!g) return back({ error: "google_not_configured" });
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: g.id, client_secret: g.secret, redirect_uri: callbackURL(url), grant_type: "authorization_code", code_verifier: st.verifier }),
  });
  const tok = await r.json().catch(() => ({}));
  if (!r.ok || !tok.id_token) return back({ error: "google_failed" });
  // id_token came straight from Google's token endpoint over TLS: its claims can be trusted; still check audience/issuer/expiry.
  const claims = JSON.parse(atob(tok.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  if (claims.aud !== g.id || !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss) || claims.exp < now()) return back({ error: "google_failed" });
  if (isAdmin) return await adminGoogle(req, env, claims, adminHost);
  const n = now();
  let a = await env.DB.prepare("SELECT * FROM app_accounts WHERE provider='google' AND sub=?").bind(String(claims.sub)).first();
  if (!a) {
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO app_accounts (id, provider, sub, email, name, picture, created_at, last_seen) VALUES (?, 'google', ?, ?, ?, ?, ?, ?)")
      .bind(id, String(claims.sub), clean(claims.email, 200), clean(claims.name, 100), clean(claims.picture, 500), n, n).run();
    a = { id };
  } else {
    await env.DB.prepare("UPDATE app_accounts SET email=?, name=?, picture=?, last_seen=? WHERE id=?").bind(clean(claims.email, 200), clean(claims.name, 100), clean(claims.picture, 500), n, a.id).run();
  }
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO app_sessions (token_hash, account_id, created_at, last_seen) VALUES (?, ?, ?, ?)").bind(await sha256(token), a.id, n, n).run();
  if (st.install_id) await env.DB.prepare("UPDATE app_installs SET account_id=? WHERE install_id=?").bind(a.id, st.install_id).run();
  return appRedirect({ token });
}

// ---------------------------------------------------------------- Sign in with Apple (native iPhone flow)
// The app sends the identity token from ASAuthorizationAppleIDProvider; we check Apple's signature (RS256, keys
// from appleid.apple.com), issuer, audience (our bundle ID) and expiry, then sign in or create the account.
const APPLE_AUDIENCES = ["store.swiftpaypos.swiftakuru"];
const b64urlBytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function verifyAppleToken(idToken) {
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) return null;
  let header, claims;
  try { header = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[0]))); claims = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[1]))); } catch { return null; }
  if (header.alg !== "RS256" || !header.kid) return null;
  const keys = await fetch("https://appleid.apple.com/auth/keys", { cf: { cacheTtl: 3600 } }).then(r => r.json()).catch(() => null);
  const jwk = keys?.keys?.find(k => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  if (!ok || claims.iss !== "https://appleid.apple.com" || !APPLE_AUDIENCES.includes(claims.aud) || !(claims.exp > now()) || !claims.sub) return null;
  return claims;
}
async function appleSignIn(req, env) {
  await limit(env, "apple:" + ip(req), 30, 3600);
  const b = await req.json().catch(() => fail(400, "bad_json"));
  const claims = await verifyAppleToken(b.identityToken);
  if (!claims) fail(401, "apple_failed");
  const n = now();
  const email = clean(claims.email || b.email, 200) || null, name = clean(b.name, 100) || null;
  let a = await env.DB.prepare("SELECT * FROM app_accounts WHERE provider='apple' AND sub=?").bind(String(claims.sub)).first();
  if (!a) {
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO app_accounts (id, provider, sub, email, name, picture, created_at, last_seen) VALUES (?, 'apple', ?, ?, ?, NULL, ?, ?)")
      .bind(id, String(claims.sub), email, name, n, n).run();
    a = { id };
  } else {
    // Apple sends the name only on the first sign-in: keep what we have
    await env.DB.prepare("UPDATE app_accounts SET email=COALESCE(?, email), name=COALESCE(?, name), last_seen=? WHERE id=?").bind(email, name, n, a.id).run();
  }
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO app_sessions (token_hash, account_id, created_at, last_seen) VALUES (?, ?, ?, ?)").bind(await sha256(token), a.id, n, n).run();
  const install = clean(b.install, 40);
  if (install) await env.DB.prepare("UPDATE app_installs SET account_id=? WHERE install_id=?").bind(a.id, install).run();
  return json({ token });
}

const bearer = req => { const h = req.headers.get("authorization") || ""; return h.startsWith("Bearer ") ? h.slice(7) : null; };
async function account(req, env) {
  const t = bearer(req); if (!t) fail(401, "unauthorized");
  const s = await env.DB.prepare("SELECT account_id FROM app_sessions WHERE token_hash=?").bind(await sha256(t)).first();
  if (!s) fail(401, "unauthorized");
  const a = await env.DB.prepare("SELECT * FROM app_accounts WHERE id=?").bind(s.account_id).first();
  if (!a) fail(401, "unauthorized");
  return a;
}
const accountJSON = a => ({ id: a.id, provider: a.provider, email: a.email, name: a.name, picture: a.picture, plan: a.plan, createdAt: a.created_at });

// ---------------------------------------------------------------- Swift AI (Android keyboard; same actions as the iPhone app)
const AI_RULE = "Return ONLY the final text, no quotes, no explanations.";
const AI_ACTIONS = {
  toEnglish: t => `Translate this (it may be Sinhala, Singlish or mixed) into natural English. ${AI_RULE}\n\n${t}`,
  toSinhala: t => `Translate this into natural, everyday Sinhala written in Sinhala Unicode script. ${AI_RULE}\n\n${t}`,
  toTamil: t => `Translate this into natural Tamil in Tamil script. ${AI_RULE}\n\n${t}`,
  fix: t => `Fix the spelling and grammar of this text, keep its language (Sinhala stays Sinhala, English stays English) and meaning. If it is Singlish (Sinhala in Latin letters), keep it Singlish. ${AI_RULE}\n\n${t}`,
  rewrite: t => `Rewrite this text so it reads better: clearer, more natural, same meaning, same language (Sinhala stays Sinhala, English stays English). ${AI_RULE}\n\n${t}`,
  formal: t => `Rewrite this text in a polite, professional tone, same language. ${AI_RULE}\n\n${t}`,
  friendly: t => `Rewrite this text in a warm, friendly, casual tone, same language. ${AI_RULE}\n\n${t}`,
  shorter: t => `Make this text shorter and clearer, same language. ${AI_RULE}\n\n${t}`,
  reply: t => `Write 3 short alternative replies to this message, in the same language as the message, one per line, without numbering. ${AI_RULE}\n\nMessage:\n${t}`,
  ask: t => `Answer helpfully and concisely (at most 120 words). If the question is in Sinhala or Singlish, answer in Sinhala script.\n\n${t}`,
  emoji: t => `Add a few fitting emojis to this text without changing the words. ${AI_RULE}\n\n${t}`,
};
async function aiRoute(req, env) {
  const b = await req.json().catch(() => fail(400, "bad_json"));
  const text = typeof b.text === "string" ? b.text.slice(0, 3000) : "";
  const make = AI_ACTIONS[b.action];
  if (!text.trim() || !make) fail(400, "bad_request");
  await guard(env, req, b, "ai", (await limits(env)).ai);
  const out = unU(await gemini(env, [{ text: make(text) }], false)).replace(/^["“]|["”]$/g, "").trim();
  return json({ text: out });
}

// ---------------------------------------------------------------- GIF search (KLIPY, Tenor-compatible API — Tenor API closed 30 Jun 2026), safe-search on, cached for an hour
async function gifsRoute(req, env, url) {
  const b = { installId: url.searchParams.get("install") };
  await guard(env, req, b, "gif", (await limits(env)).gifs);
  const key = env.KLIPY_KEY || await cfg(env, "klipy_key");
  if (!key) fail(503, "gifs_not_configured");
  const q = (clean(url.searchParams.get("q"), 60) || "").trim();
  const pos = clean(url.searchParams.get("pos"), 40) || "";
  const locale = /^[a-z]{2}(_[A-Z]{2})?$/.test(url.searchParams.get("locale") || "") ? url.searchParams.get("locale") : "en_US";
  const sticker = url.searchParams.get("kind") === "sticker";   // stickers: transparent images (KLIPY's Tenor-style searchfilter)
  const qs = new URLSearchParams({ key, client_key: "swiftakuru", limit: "30", media_filter: sticker ? "tinygif_transparent,gif_transparent,webp_transparent,tinygif,gif" : "tinygif,gif,nanogif", contentfilter: "high", locale, country: "LK" });
  if (sticker) qs.set("searchfilter", "sticker");
  if (pos) qs.set("pos", pos);
  if (q) qs.set("q", q);
  const api = `https://api.klipy.com/v2/${q ? "search" : "featured"}?${qs}`;
  const cacheKey = new Request(`https://gif-cache.swiftakuru/${sticker ? "st" : ""}${q ? "s" : "f"}?q=${encodeURIComponent(q.toLowerCase())}&pos=${encodeURIComponent(pos)}&l=${locale}`);
  const cache = caches.default;
  let hit = await cache.match(cacheKey);
  if (hit) return new Response(hit.body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS } });
  const r = await fetch(api);
  if (!r.ok) { console.log("gif_status", r.status); fail(502, r.status === 403 || r.status === 400 ? "gifs_not_configured" : "gifs_failed"); }
  const j = await r.json();
  const items = (j.results || []).map(x => {
    const m = x.media_formats || {};
    const t = sticker ? (m.tinygif_transparent || m.gif_transparent || m.tinygif || m.gif) : (m.tinygif || m.nanogif || m.gif);
    if (!t) return null;
    return { id: x.id, preview: (sticker ? t : (m.nanogif || t)).url, gif: t.url, full: (sticker ? (m.gif_transparent || t) : (m.gif || t)).url, w: t.dims?.[0] || 0, h: t.dims?.[1] || 0, title: (x.content_description || "").slice(0, 80) };
  }).filter(Boolean);
  const body = JSON.stringify({ items, next: j.next || "" });
  await cache.put(cacheKey, new Response(body, { headers: { "cache-control": "public, max-age=3600" } }));
  return new Response(body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS } });
}

// ---------------------------------------------------------------- learned-words backup (Google account, private R2 object)
// Portable format shared by iPhone and Android: { v:1, platform, words, romanOf, picks, lastDay, lm:{w,c,ch} }.
const MAX_BACKUP = 6 * 1024 * 1024;
async function backupPut(req, env) {
  const a = await account(req, env);
  await limit(env, "backup:" + a.id, 40, DAY);
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_BACKUP) fail(413, "too_large");
  const raw = await req.arrayBuffer();
  if (!raw.byteLength || raw.byteLength > MAX_BACKUP) fail(raw.byteLength ? 413 : 400, raw.byteLength ? "too_large" : "empty");
  let j; try { j = JSON.parse(new TextDecoder().decode(raw)); } catch { fail(400, "bad_json"); }
  if (!j || j.v !== 1 || typeof j.words !== "object") fail(400, "bad_backup");
  const words = Object.keys(j.words || {}).length;
  const platform = ["ios", "android"].includes(j.platform) ? j.platform : "other";
  await env.MEDIA.put(`backup/${a.id}/words.json`, raw, { httpMetadata: { contentType: "application/json" },
    customMetadata: { platform, words: String(words), at: String(now()) } });
  return json({ ok: true, words, at: now() });
}
async function backupGet(req, env, url) {
  const a = await account(req, env);
  const o = url.searchParams.get("info") ? await env.MEDIA.head(`backup/${a.id}/words.json`) : await env.MEDIA.get(`backup/${a.id}/words.json`);
  if (!o) return json({ exists: false });
  const meta = { exists: true, platform: o.customMetadata?.platform || "", words: Number(o.customMetadata?.words || 0), at: Number(o.customMetadata?.at || 0), size: o.size };
  if (url.searchParams.get("info")) return json(meta);
  return new Response(o.body, { headers: { "content-type": "application/json", "cache-control": "no-store", "x-backup-at": String(meta.at), "x-backup-words": String(meta.words), ...CORS } });
}

// ---------------------------------------------------------------- admin
const ADMIN_MARK = "!admin:";
const DEFAULT_ADMINS = "shehandilukas@gmail.com";
const SESSION = 12 * 3600;            // admin sessions last 12 hours
const COOKIE = "Path=/admin; HttpOnly; Secure; SameSite=Strict";
function adminRedirect(params, host) {
  const base = host && ADMIN_HOSTS.includes(host) ? "https://" + host : "";
  return new Response(null, { status: 302, headers: { location: base + "/admin?" + new URLSearchParams(params), "cache-control": "no-store" } });
}
async function adminKey(env) { return await cfgOrCreate(env, "admin_key", () => randomHex(32)); }
async function signed(env, kind, ttl) { const exp = now() + ttl; return `${exp}.${await hmac(await adminKey(env), kind + "." + exp)}`; }
async function checkSigned(env, kind, v) {
  const [exp, sig] = String(v || "").split(".");
  const key = await cfg(env, "admin_key");
  return !!(key && exp && sig && Number(exp) >= now() && safeEq(await hmac(key, kind + "." + exp), sig));
}
const cookieVal = (req, name) => { const c = (req.headers.get("cookie") || "").split(/;\s*/).find(x => x.startsWith(name + "=")); return c ? c.slice(name.length + 1) : null; };
async function sessionCookie(env) { return `sa_admin=${await signed(env, "admin", SESSION)}; Max-Age=${SESSION}; ${COOKIE}`; }
/** First factor passed: full session if no authenticator is set, else a 5-minute "enter your code" step. */
async function afterFirstFactor(env) {
  if (await cfg(env, "admin_totp")) return { totp: true, cookie: `sa_pre=${await signed(env, "pre", 300)}; Max-Age=300; ${COOKIE}` };
  return { totp: false, cookie: await sessionCookie(env) };
}

/** Google sign-in for the dashboard: only verified addresses on the admin list (config "admin_emails", comma separated). */
async function adminGoogle(req, env, claims, host) {
  await limit(env, "adminlogin:" + ip(req), 10, 900);
  const allowed = ((await cfg(env, "admin_emails")) || DEFAULT_ADMINS).split(",").map(e => e.trim().toLowerCase()).filter(Boolean);
  const email = String(claims.email || "").toLowerCase();
  if (claims.email_verified !== true || !allowed.includes(email)) return adminRedirect({ error: "not_admin", email }, host);
  // hand over to the domain the admin started on with a one-time code (cookies can't cross domains)
  const code = randomHex(24);
  await env.DB.prepare("INSERT INTO oauth_states (state, verifier, install_id, created_at) VALUES (?, '-', '!adminok', ?)").bind(await sha256(code), now()).run();
  return new Response(null, { status: 302, headers: { location: `https://${host}/admin/finish?c=${code}`, "cache-control": "no-store" } });
}
async function adminFinish(req, env, url) {
  const h = await sha256(url.searchParams.get("c") || "");
  const row = await env.DB.prepare("SELECT created_at FROM oauth_states WHERE state=? AND install_id='!adminok'").bind(h).first();
  await env.DB.prepare("DELETE FROM oauth_states WHERE state=?").bind(h).run();
  if (!row || now() - row.created_at > 120) return adminRedirect({ error: "expired" });
  const f = await afterFirstFactor(env);
  return new Response(null, { status: 302, headers: { location: f.totp ? "/admin?step=code" : "/admin", "cache-control": "no-store", "set-cookie": f.cookie } });
}

// ---- password: PBKDF2-SHA256 (old salted-SHA256 hashes are upgraded on the next good login)
const PBKDF2_ITER = 100000;
async function pbkdf2(pw, saltHex, iter) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const salt = new Uint8Array(saltHex.match(/../g).map(x => parseInt(x, 16)));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, k, 256));
}
async function hashPassword(pw) { const salt = randomHex(16); return `pbkdf2$${PBKDF2_ITER}$${salt}$${await pbkdf2(pw, salt, PBKDF2_ITER)}`; }
async function checkPassword(env, pw) {
  const stored = await cfg(env, "admin_pw");
  if (!stored || typeof pw !== "string" || pw.length > 200) return false;
  if (stored.startsWith("pbkdf2$")) { const [, it, salt, h] = stored.split("$"); return safeEq(await pbkdf2(pw, salt, Number(it)), h); }
  const [salt, h] = stored.split(":");
  const ok = safeEq(await sha256(salt + pw), h);
  if (ok) await env.DB.prepare("UPDATE config SET v=? WHERE k='admin_pw'").bind(await hashPassword(pw)).run();
  return ok;
}
async function adminLogin(req, env) {
  await limit(env, "adminlogin:" + ip(req), 5, 900);
  await limit(env, "adminlogin:all", 30, 3600);          // also slows down attacks spread over many IPs
  const b = await req.json().catch(() => ({}));
  if (!(await checkPassword(env, b.password))) fail(401, "bad_password");
  const f = await afterFirstFactor(env);
  return json({ ok: true, totp: f.totp }, 200, { "set-cookie": f.cookie });
}

// ---- Google Authenticator (TOTP, RFC 6238: SHA-1, 6 digits, 30 s)
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32enc = bytes => { let bits = "", out = ""; for (const b of bytes) bits += b.toString(2).padStart(8, "0"); for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)]; return out; };
const b32dec = s => { let bits = ""; for (const c of s.replace(/=+$/, "")) { const v = B32.indexOf(c); if (v < 0) return null; bits += v.toString(2).padStart(5, "0"); } const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return new Uint8Array(out); };
async function hotp(secret, counter) {
  const k = await crypto.subtle.importKey("raw", b32dec(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const msg = new Uint8Array(8); let c = counter; for (let i = 7; i >= 0; i--) { msg[i] = c & 255; c = Math.floor(c / 256); }
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", k, msg)); const o = h[19] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, "0");
}
/** Checks a code (±30 s for clock drift); a code that was already used can't be used again. */
async function totpOk(env, secret, code, lastKey) {
  code = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code) || !secret) return false;
  const t = Math.floor(now() / 30), last = Number((lastKey && await cfg(env, lastKey)) || 0);
  for (const w of [0, -1, 1]) {
    if (t + w <= last) continue;
    if (safeEq(await hotp(secret, t + w), code)) {
      if (lastKey) await env.DB.prepare("INSERT INTO config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(lastKey, String(t + w)).run();
      return true;
    }
  }
  return false;
}
async function adminCode(req, env) {
  await limit(env, "admincode:" + ip(req), 6, 900);
  await limit(env, "admincode:all", 30, 3600);
  if (!(await checkSigned(env, "pre", cookieVal(req, "sa_pre")))) fail(401, "login");
  const b = await req.json().catch(() => ({}));
  if (!(await totpOk(env, await cfg(env, "admin_totp"), b.code, "admin_totp_last"))) fail(401, "bad_code");
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: new Headers([
    ["content-type", "application/json"], ["cache-control", "no-store"],
    ["set-cookie", await sessionCookie(env)], ["set-cookie", `sa_pre=; Max-Age=0; ${COOKIE}`]]) });
}

async function adminAuth(req, env) {
  if (!(await checkSigned(env, "admin", cookieVal(req, "sa_admin")))) fail(401, "login");
}

async function adminApi(p, req, env, url) {
  const n = now();
  if (p === "/admin/api/stats") {
    const one = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).first()) || {};
    const all = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results;
    const [installs, a24, a7, a30, accounts, newAcc7, kb, fa, chatUsers, msgs] = await Promise.all([
      one("SELECT COUNT(*) c FROM app_installs"),
      one("SELECT COUNT(*) c FROM app_installs WHERE last_seen > ?", n - DAY),
      one("SELECT COUNT(*) c FROM app_installs WHERE last_seen > ?", n - 7 * DAY),
      one("SELECT COUNT(*) c FROM app_installs WHERE last_seen > ?", n - 30 * DAY),
      one("SELECT COUNT(*) c FROM app_accounts"),
      one("SELECT COUNT(*) c FROM app_accounts WHERE created_at > ?", n - 7 * DAY),
      one("SELECT COUNT(*) c FROM app_installs WHERE keyboard_on=1 AND last_seen > ?", n - 30 * DAY),
      one("SELECT COUNT(*) c FROM app_installs WHERE full_access=1 AND last_seen > ?", n - 30 * DAY),
      one("SELECT COUNT(*) c FROM users"),
      one("SELECT COUNT(*) c FROM messages WHERE created_at > ?", n - DAY),
    ]);
    const since = new Date((n - 29 * DAY) * 1000).toISOString().slice(0, 10);
    const [daily, newDaily, versions, ios, models, sources] = await Promise.all([
      all("SELECT day, COUNT(*) c FROM app_daily WHERE day >= ? GROUP BY day ORDER BY day", since),
      all("SELECT date(first_seen, 'unixepoch') day, COUNT(*) c FROM app_installs WHERE first_seen > ? GROUP BY day ORDER BY day", n - 30 * DAY),
      all("SELECT app_version k, COUNT(*) c FROM app_installs WHERE last_seen > ? GROUP BY app_version ORDER BY c DESC LIMIT 8", n - 30 * DAY),
      all("SELECT substr(ios, 1, instr(ios || '.', '.') - 1) k, COUNT(*) c FROM app_installs WHERE last_seen > ? GROUP BY k ORDER BY c DESC LIMIT 8", n - 30 * DAY),
      all("SELECT model k, COUNT(*) c FROM app_installs WHERE last_seen > ? GROUP BY model ORDER BY c DESC LIMIT 8", n - 30 * DAY),
      all("SELECT source k, COUNT(*) c FROM app_installs WHERE last_seen > ? GROUP BY source ORDER BY c DESC LIMIT 5", n - 30 * DAY),
    ]);
    return json({ installs: installs.c, active1: a24.c, active7: a7.c, active30: a30.c, accounts: accounts.c, newAccounts7: newAcc7.c,
      keyboardOn: kb.c, fullAccess: fa.c, chatUsers: chatUsers.c, messages24h: msgs.c, daily, newDaily, versions, ios, models, sources,
      googleConfigured: !!(await googleClient(env)) });
  }
  if (p === "/admin/api/users") {
    const q = (url.searchParams.get("q") || "").slice(0, 60);
    const rows = (await env.DB.prepare(
      `SELECT a.id, a.email, a.name, a.picture, a.plan, a.created_at, a.last_seen,
              (SELECT app_version FROM app_installs i WHERE i.account_id = a.id ORDER BY last_seen DESC LIMIT 1) version,
              (SELECT model FROM app_installs i WHERE i.account_id = a.id ORDER BY last_seen DESC LIMIT 1) model,
              (SELECT COUNT(*) FROM app_installs i WHERE i.account_id = a.id) devices
       FROM app_accounts a WHERE (?1 = '' OR a.email LIKE ?2 OR a.name LIKE ?2) ORDER BY a.last_seen DESC LIMIT 200`).bind(q, "%" + q + "%").all()).results;
    return json({ users: rows });
  }
  if (p === "/admin/api/installs") {
    const rows = (await env.DB.prepare(
      `SELECT i.install_id, i.app_version, i.build, i.ios, i.model, i.locale, i.source, i.keyboard_on, i.full_access, i.first_seen, i.last_seen, i.opens, a.email
       FROM app_installs i LEFT JOIN app_accounts a ON a.id = i.account_id ORDER BY i.last_seen DESC LIMIT 200`).all()).results;
    return json({ installs: rows });
  }
  if (p === "/admin/api/password" && req.method === "POST") {
    // change the admin password: needs the current password (and an authenticator code when 2FA is on);
    // signs out every other admin session (new cookie key)
    await limit(env, "adminpw:" + ip(req), 5, 900);
    const b = await req.json().catch(() => ({}));
    const pw = typeof b.password === "string" ? b.password : "";
    if (pw.length < 12 || pw.length > 200) fail(400, "too_short");
    if (await cfg(env, "admin_pw") && !(await checkPassword(env, b.current))) fail(403, "bad_password");
    const secret = await cfg(env, "admin_totp");
    if (secret && !(await totpOk(env, secret, b.code, "admin_totp_last"))) fail(403, "bad_code");
    await env.DB.batch([
      env.DB.prepare("INSERT INTO config (k, v) VALUES ('admin_pw', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(await hashPassword(pw)),
      env.DB.prepare("UPDATE config SET v=? WHERE k='admin_key'").bind(randomHex(32)),
    ]);
    return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env) });
  }
  if (p === "/admin/api/totp") {
    const secret = await cfg(env, "admin_totp");
    if (req.method === "GET") return json({ enabled: !!secret });
    const b = await req.json().catch(() => ({}));
    await limit(env, "admintotp:" + ip(req), 10, 900);
    if (b.action === "setup") {
      if (secret) fail(409, "already_on");
      const s32 = b32enc(crypto.getRandomValues(new Uint8Array(20)));
      await env.DB.prepare("INSERT INTO config (k, v) VALUES ('admin_totp_pending', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(s32).run();
      const uri = `otpauth://totp/${encodeURIComponent("Swift Akuru Admin")}?secret=${s32}&issuer=${encodeURIComponent("Swift Akuru")}&algorithm=SHA1&digits=6&period=30`;
      const q = qrcode(0, "M"); q.addData(uri); q.make();
      return json({ secret: s32.match(/.{1,4}/g).join(" "), uri, qr: q.createSvgTag({ cellSize: 5, margin: 3, scalable: true }) });
    }
    if (b.action === "enable") {
      const pending = await cfg(env, "admin_totp_pending");
      if (!pending || !(await totpOk(env, pending, b.code, null))) fail(403, "bad_code");
      await env.DB.batch([
        env.DB.prepare("INSERT INTO config (k, v) VALUES ('admin_totp', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(pending),
        env.DB.prepare("DELETE FROM config WHERE k IN ('admin_totp_pending', 'admin_totp_last')"),
        env.DB.prepare("UPDATE config SET v=? WHERE k='admin_key'").bind(randomHex(32)),   // every other session must sign in again with a code
      ]);
      return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env) });
    }
    if (b.action === "disable") {
      if (!secret || !(await totpOk(env, secret, b.code, "admin_totp_last"))) fail(403, "bad_code");
      await env.DB.prepare("DELETE FROM config WHERE k IN ('admin_totp', 'admin_totp_last')").run();
      return json({ ok: true });
    }
    fail(400, "bad_action");
  }
  if (p === "/admin/api/news" && req.method === "GET") return json(await newsAdmin(env));
  if (p === "/admin/api/news/test" && req.method === "POST") { const b = await req.json().catch(() => ({})); return json({ ok: await newsTest(env, b.lang) }); }
  if (p === "/admin/api/fcm" && req.method === "POST") {
    // Firebase: service-account key (secret, server only) and the app's public options (google-services.json)
    const b = await req.json().catch(() => ({}));
    if (b.serviceAccount) {
      let sa; try { sa = JSON.parse(b.serviceAccount); } catch { fail(400, "bad_json"); }
      if (!sa.private_key || !sa.client_email || !sa.project_id) fail(400, "not_service_account");
      await env.DB.prepare("INSERT INTO config (k, v) VALUES ('fcm_sa', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify({ project_id: sa.project_id, client_email: sa.client_email, private_key: sa.private_key, token_uri: sa.token_uri })).run();
      await env.DB.prepare("DELETE FROM config WHERE k='fcm_token'").run();
    }
    if (b.googleServices) {
      let g; try { g = JSON.parse(b.googleServices); } catch { fail(400, "bad_json"); }
      const client = (g.client || []).find(c => c.client_info?.android_client_info?.package_name === "lk.swift.akuru") || (g.client || [])[0];
      if (!client) fail(400, "no_android_app");
      const opts = { enabled: true, projectId: g.project_info.project_id, senderId: g.project_info.project_number, appId: client.client_info.mobilesdk_app_id, apiKey: client.api_key?.[0]?.current_key };
      if (!opts.appId || !opts.apiKey) fail(400, "incomplete");
      await env.DB.prepare("INSERT INTO config (k, v) VALUES ('fcm_app', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify(opts)).run();
    }
    return json({ ok: true, serviceAccount: !!(await cfg(env, "fcm_sa")), app: !!(await cfg(env, "fcm_app")) });
  }
  if (p === "/admin/api/testers") {
    // phone numbers allowed to use the fixed test OTP
    let list = []; try { list = JSON.parse((await cfg(env, "test_allow")) || "[]"); } catch {}
    if (req.method === "POST" || req.method === "DELETE") {
      const b = await req.json().catch(() => ({}));
      const ph = typeof b.phone === "string" ? b.phone.replace(/[\s\-()]/g, "") : "";
      if (!/^\+[1-9]\d{7,14}$/.test(ph)) fail(400, "bad_phone");
      list = req.method === "POST" ? [...new Set([...list, ph])].slice(0, 50) : list.filter(x => x !== ph);
      await env.DB.prepare("INSERT INTO config (k, v) VALUES ('test_allow', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify(list)).run();
    }
    return json({ testers: list, code: await cfg(env, "test_otp_all") });
  }
  if (p === "/admin/api/ai") {
    // translator keys (write-only), model and limits
    if (req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const set = (k, v) => env.DB.prepare("INSERT INTO config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v).run();
      const del = k => env.DB.prepare("DELETE FROM config WHERE k=?").bind(k).run();
      for (const [f, k] of [["translateKey", "translate_key"], ["geminiKey", "gemini_key"], ["klipyKey", "klipy_key"]]) {
        if (b[f] === "-") await del(k); else if (typeof b[f] === "string" && b[f].trim().length >= 20) await set(k, b[f].trim().slice(0, 200));
      }
      if (typeof b.model === "string") { const m = b.model.trim(); if (!m) await del("ai_model"); else if (/^[\w.-]{3,60}$/.test(m)) await set("ai_model", m); }
      if (b.limits && typeof b.limits === "object") {
        const o = {}; for (const k of Object.keys(LIMITS)) { const v = Number(b.limits[k]); if (Number.isFinite(v) && v >= 0) o[k] = Math.floor(v); }
        await set("tr_limits", JSON.stringify(o));
      }
    }
    const d = today();
    return json({ translateKey: !!(env.TRANSLATE_KEY || await cfg(env, "translate_key")), geminiKey: !!(env.GEMINI_KEY || await cfg(env, "gemini_key")), klipyKey: !!(env.KLIPY_KEY || await cfg(env, "klipy_key")),
      model: (await cfg(env, "ai_model")) || "gemini-flash-lite-latest", limits: await limits(env),
      monthChars: await counter(env, `trm:${month()}`), aiToday: await counter(env, `ai:all:${d}`) });
  }
  if (p === "/admin/api/plan" && req.method === "POST") {
    const b = await req.json().catch(() => ({}));
    if (!["free", "premium"].includes(b.plan)) fail(400, "bad_plan");
    await env.DB.prepare("UPDATE app_accounts SET plan=? WHERE id=?").bind(b.plan, String(b.id || "")).run();
    return json({ ok: true });
  }
  fail(404, "not_found");
}
