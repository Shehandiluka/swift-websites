// Swift Akuru news: Sri Lankan news headlines from public RSS feeds → push notifications (FCM topics).
//
// Privacy: the server never learns who gets news. Phones subscribe to an FCM topic (news_si / news_en) and
// decide on the phone whether to show a message (categories, daily limit, quiet hours). We keep headlines,
// a short summary and the link only — never full articles.
//
// Tiers:
//   emergency — disaster / safety words AND reported by 3+ different outlets → always shown, even at night
//   breaking  — the same story from 2+ different outlets → shown within the user's daily limit
//   normal    — everything else → news list in the app + the daily digest

import { cloudTranslate, gemini } from "./app.js";
const now = () => Math.floor(Date.now() / 1000);

// Feeds: a broken or blocked feed is skipped and reported in the admin page.
export const FEEDS = [
  { id: "derana_en", name: "Ada Derana", lang: "en", url: "https://adaderana.lk/rss.xml" },
  { id: "derana_si", name: "අද දෙරණ", lang: "si", url: "https://sinhala.adaderana.lk/rsshotnews.php" },
  { id: "dailymirror", name: "Daily Mirror", lang: "en", url: "https://www.dailymirror.lk/rss/breaking_news/108" },
  { id: "newsfirst_en", name: "News 1st", lang: "en", url: "https://english.newsfirst.lk/feed" },
  { id: "newsfirst_si", name: "නිව්ස් ෆස්ට්", lang: "si", url: "https://sinhala.newsfirst.lk/feed" },
  { id: "dailynews", name: "Daily News", lang: "en", url: "https://www.dailynews.lk/feed/" },
  { id: "economynext", name: "EconomyNext", lang: "en", url: "https://economynext.com/feed/" },
  { id: "hiru_si", name: "හිරු පුවත්", lang: "si", url: "https://www.hirunews.lk/rss/sinhala.xml" },
  { id: "lankadeepa", name: "ලංකාදීප", lang: "si", url: "https://www.lankadeepa.lk/rss/latest_news/1" },
  { id: "dinamina", name: "දිනමිණ", lang: "si", url: "https://www.dinamina.lk/feed/" },
];

const EMERGENCY = [
  "tsunami", "flood warning", "landslide warning", "red alert", "cyclone", "curfew", "evacuat", "state of emergency", "earthquake", "disaster management centre", "dmc warns", "explosion", "blast",
  "සුනාමි", "ගංවතුර අනතුරු", "නායයෑම් අනතුරු", "රතු නිවේදන", "සුළි සුළං", "ඇඳිරි නීතිය", "හදිසි නීතිය", "ඉවත් කර", "භූ කම්පන", "පිපිරීම",
];
const CATS = {
  sport: ["cricket", "match", "t20", "odi", "test series", "rugby", "olympic", "ක්‍රිකට්", "තරඟ", "ක්‍රීඩා"],
  business: ["rupee", "economy", "cbsl", "central bank", "cse", "stock", "inflation", "imf", "tax", "budget", "fuel price", "රුපියල", "ආර්ථික", "මහ බැංකු", "බදු", "අයවැය", "ඉන්ධන මිල"],
  weather: ["rain", "weather", "monsoon", "heavy rain", "temperature", "lightning", "වැසි", "කාලගුණ", "අකුණු", "සුළං"],
};

// ---------------------------------------------------------------- storage
let schemaReady = false;
async function ensureTables(env) {
  if (schemaReady) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS news_items (id TEXT PRIMARY KEY, source TEXT NOT NULL, lang TEXT NOT NULL, title TEXT NOT NULL, summary TEXT, link TEXT NOT NULL, published INTEGER, fetched INTEGER NOT NULL, cluster TEXT NOT NULL)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS news_items_cluster ON news_items(cluster)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS news_clusters (id TEXT PRIMARY KEY, lang TEXT NOT NULL, title TEXT NOT NULL, summary TEXT, link TEXT NOT NULL, source TEXT NOT NULL, tokens TEXT NOT NULL, outlets TEXT NOT NULL, n INTEGER NOT NULL, cat TEXT NOT NULL, emergency INTEGER NOT NULL DEFAULT 0, tier TEXT NOT NULL, notified TEXT NOT NULL DEFAULT 'none', created INTEGER NOT NULL, updated INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS news_clusters_created ON news_clusters(lang, created)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS news_feed_status (id TEXT PRIMARY KEY, ok INTEGER, items INTEGER, error TEXT, at INTEGER)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS news_sends (id INTEGER PRIMARY KEY AUTOINCREMENT, cluster TEXT, tier TEXT, lang TEXT, title TEXT, ok INTEGER, at INTEGER)`),
  ]);
  // v2: Swift News rewrite + picture (columns added once; "duplicate column" means they already exist)
  for (const col of ["rw_title TEXT", "rw_summary TEXT", "rw_points TEXT", "rw_image_prompt TEXT", "rw_at INTEGER", "img TEXT"]) {
    try { await env.DB.prepare(`ALTER TABLE news_clusters ADD COLUMN ${col}`).run(); } catch { /* exists */ }
  }
  schemaReady = true;
}
async function cfg(env, k) { const r = await env.DB.prepare("SELECT v FROM config WHERE k=?").bind(k).first(); return r ? r.v : null; }
async function setCfg(env, k, v) { await env.DB.prepare("INSERT INTO config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, String(v)).run(); }
async function sha1hex(s) { return [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join(""); }

// ---------------------------------------------------------------- RSS
const ent = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&nbsp;/g, " ");
const decode = s => ent(ent(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).replace(/<[^>]+>/g, " ")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i")); return m ? decode(m[1]) : ""; };
export function parseRSS(xml) {
  const out = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const x = m[0];
    const title = tag(x, "title"), link = tag(x, "link") || (x.match(/<guid[^>]*>([^<]+)</i)?.[1] || "").trim();
    if (!title || !/^https?:\/\//.test(link)) continue;
    const pub = Date.parse(tag(x, "pubDate") || tag(x, "dc:date"));
    out.push({ title: title.slice(0, 220), link: link.slice(0, 500), summary: tag(x, "description").slice(0, 240), published: isNaN(pub) ? null : Math.floor(pub / 1000) });
    if (out.length >= 25) break;
  }
  return out;
}

// ---------------------------------------------------------------- same-story detection
const STOP = new Set("the a an of to in on for and or with by at from is are was were be been has have had as that this its it after over into about new says said will sri lanka lankan says govt government". split(" ")
  .concat("සහ හා ද ය යි කර කළ කරන ලෙස පිළිබඳ විසින් සඳහා වෙත අද ඊයේ ශ්‍රී ලංකා ලංකාවේ රජය බව ලබා දී ඇති වූ වන".split(" ")));
export function tokens(title) {
  return [...new Set(title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\u200D\s]/gu, " ").split(/\s+/)
    .map(w => w.replace(/(ගේ|ට|ය|යි|ේ|s)$/u, "")).filter(w => w.length >= (/[඀-෿]/.test(w) ? 2 : 3) && !STOP.has(w)))];
}
export function sameStory(a, b) {
  const A = new Set(a); let shared = 0; for (const w of b) if (A.has(w)) shared++;
  return shared >= 3 && shared / Math.min(a.length, b.length) >= 0.5;
}
const has = (text, words) => { const t = text.toLowerCase(); return words.some(w => t.includes(w)); };
export function categoryOf(text) { for (const [c, ws] of Object.entries(CATS)) if (has(text, ws)) return c; return "general"; }
export const isEmergency = text => has(text, EMERGENCY);
export function tierOf(outlets, emergency) { return emergency && outlets >= 3 ? "emergency" : outlets >= 2 ? "breaking" : "normal"; }
const RANK = { none: 0, normal: 1, breaking: 2, emergency: 3 };

// ---------------------------------------------------------------- ingest (cron)
export async function newsCron(env, when = new Date()) {
  await ensureTables(env);
  await setCfg(env, "news_last", now());
  // a couple of feeds per run (every 5 min) keeps each run small
  const start = Number(await cfg(env, "news_feed_idx") || 0);
  const batch = [0, 1, 2].map(i => FEEDS[(start + i) % FEEDS.length]);
  await setCfg(env, "news_feed_idx", (start + 3) % FEEDS.length);
  const raised = [];
  for (const f of batch) {
    let items = [];
    try {
      const r = await fetch(f.url, { headers: { "user-agent": "SwiftAkuruNews/1.0 (+https://akuru.swiftlabslk.com)", accept: "application/rss+xml, application/xml, text/xml" }, cf: { cacheTtl: 120 } });
      if (!r.ok) throw new Error("http " + r.status);
      items = parseRSS(await r.text());
      if (!items.length) throw new Error("no items");
      await env.DB.prepare("INSERT INTO news_feed_status (id, ok, items, error, at) VALUES (?, 1, ?, NULL, ?) ON CONFLICT(id) DO UPDATE SET ok=1, items=excluded.items, error=NULL, at=excluded.at").bind(f.id, items.length, now()).run();
    } catch (e) {
      await env.DB.prepare("INSERT INTO news_feed_status (id, ok, items, error, at) VALUES (?, 0, 0, ?, ?) ON CONFLICT(id) DO UPDATE SET ok=0, items=0, error=excluded.error, at=excluded.at").bind(f.id, String(e.message || e).slice(0, 120), now()).run();
      continue;
    }
    const recent = (await env.DB.prepare("SELECT id, tokens, outlets, n, emergency, tier, notified FROM news_clusters WHERE lang=? AND created > ?").bind(f.lang, now() - 18 * 3600).all()).results
      .map(c => ({ ...c, tokens: JSON.parse(c.tokens), outlets: JSON.parse(c.outlets) }));
    for (const it of items.slice(0, 15)) {
      if (it.published && it.published < now() - 24 * 3600) continue;       // old stories never notify
      const id = await sha1hex(it.link);
      if (await env.DB.prepare("SELECT 1 FROM news_items WHERE id=?").bind(id).first()) continue;
      const tk = tokens(it.title);
      const emer = isEmergency(it.title + " " + it.summary) ? 1 : 0;
      let c = recent.find(c => sameStory(c.tokens, tk));
      if (c) {
        if (!c.outlets.includes(f.id)) c.outlets.push(f.id);
        c.n = c.outlets.length; c.emergency = c.emergency || emer;
        const tier = tierOf(c.n, c.emergency);
        await env.DB.prepare("UPDATE news_clusters SET outlets=?, n=?, emergency=?, tier=?, updated=? WHERE id=?").bind(JSON.stringify(c.outlets), c.n, c.emergency, tier, now(), c.id).run();
        c.tier = tier;
      } else {
        c = { id, tokens: tk, outlets: [f.id], n: 1, emergency: emer, tier: "normal", notified: "none" };
        await env.DB.prepare("INSERT INTO news_clusters (id, lang, title, summary, link, source, tokens, outlets, n, cat, emergency, tier, notified, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'normal', 'none', ?, ?)")
          .bind(id, f.lang, it.title, it.summary, it.link, f.name, JSON.stringify(tk), JSON.stringify([f.id]), categoryOf(it.title + " " + it.summary), emer, now(), now()).run();
        recent.push(c);
      }
      await env.DB.prepare("INSERT OR IGNORE INTO news_items (id, source, lang, title, summary, link, published, fetched, cluster) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, f.id, f.lang, it.title, it.summary, it.link, it.published, now(), c.id).run();
      if (RANK[c.tier] > RANK[c.notified] && c.tier !== "normal") raised.push(c.id);
    }
  }
  // notify stories that just became breaking / emergency
  for (const cid of [...new Set(raised)]) await notifyCluster(env, cid);
  // Swift News: short rewrite in our own words (+ a picture) for the newest stories
  try { await enrichNews(env); } catch (e) { console.log("news_enrich_failed", e && e.message); }
  // daily digest: 07:30 and 18:30 Sri Lanka time (02:00 / 13:00 UTC)
  const h = when.getUTCHours(), m = when.getUTCMinutes();
  if (m < 5 && (h === 2 || h === 13)) await sendDigest(env, h === 2 ? "am" : "pm");
  // keep a week (pictures too)
  if (m < 5 && h === 20) {
    const old = (await env.DB.prepare("SELECT img FROM news_clusters WHERE created < ? AND img IS NOT NULL AND img != ''").bind(now() - 7 * 86400).all()).results;
    for (const o of old) await env.MEDIA.delete(o.img).catch(() => {});
  }
  if (m < 5 && h === 20) await env.DB.batch([
    env.DB.prepare("DELETE FROM news_items WHERE fetched < ?").bind(now() - 7 * 86400),
    env.DB.prepare("DELETE FROM news_clusters WHERE created < ?").bind(now() - 7 * 86400),   // pictures: R2 lifecycle / cleanup below
    env.DB.prepare("DELETE FROM news_sends WHERE at < ?").bind(now() - 30 * 86400),
  ]);
}

// ---------------------------------------------------------------- Swift News rewrite + picture
// We never copy articles. From the headlines + short RSS descriptions of every outlet that reported the story
// (often 2–3), Gemini writes a short, simple version in our own words; the outlets stay credited and linked.
// The picture is an AI illustration of the topic (no real people, faces, text or logos) — labelled "AI" in the app,
// because a made-up "photo" of a real event would mislead. Pictures have a daily cap (they cost money).
const REWRITE_PER_RUN = 3, IMAGE_PER_RUN = 1;
async function enrichNews(env) {
  const todo = (await env.DB.prepare("SELECT id, lang, title, summary, n FROM news_clusters WHERE rw_at IS NULL AND created > ? ORDER BY n DESC, created DESC LIMIT ?")
    .bind(now() - 24 * 3600, REWRITE_PER_RUN).all()).results;
  for (const c of todo) {
    const items = (await env.DB.prepare("SELECT source, title, summary FROM news_items WHERE cluster=? LIMIT 5").bind(c.id).all()).results;
    const reports = (items.length ? items : [{ source: "", title: c.title, summary: c.summary }])
      .map((it, i) => `Report ${i + 1} (${FEEDS.find(f => f.id === it.source)?.name || it.source || "outlet"}): ${it.title}. ${it.summary || ""}`).join("\n");
    const lang = c.lang === "si" ? "Sinhala (natural everyday Sinhala in Sinhala Unicode script)" : "simple English";
    let out = null;
    try {
      out = parseJSONLoose(await gemini(env, [{ text:
        `You are the editor of Swift News, a short Sri Lankan news feed. Below are reports from different outlets about ONE story.\n` +
        `Write it in ${lang}, in your own words (do not copy sentences), simple enough for anyone:\n` +
        `- title: a clear headline, at most 12 words\n- summary: 2 short sentences with the most important facts\n` +
        `- points: up to 3 key facts, each under 15 words (empty list if there is nothing more)\n` +
        `- image_prompt: in English, a neutral editorial illustration of the TOPIC (e.g. "a train on a hill railway in rain"). ` +
        `No real people, no faces, no text, no logos, no party colours, nothing violent or graphic.\n` +
        `Use ONLY facts in the reports. Never add facts, numbers, names, quotes or opinions. If reports disagree, say only what they agree on.\n` +
        `Respond with JSON only: {"title": "...", "summary": "...", "points": ["..."], "image_prompt": "..."}\n\n${reports}` }], true));
    } catch (e) { console.log("news_rewrite_failed", e && (e.code || e.message)); continue; }   // try again next run
    const ok = out && typeof out.title === "string" && out.title.trim() && typeof out.summary === "string";
    await env.DB.prepare("UPDATE news_clusters SET rw_title=?, rw_summary=?, rw_points=?, rw_image_prompt=?, rw_at=? WHERE id=?").bind(
      ok ? out.title.trim().slice(0, 200) : null, ok ? out.summary.trim().slice(0, 600) : null,
      ok && Array.isArray(out.points) ? JSON.stringify(out.points.filter(x => typeof x === "string").map(x => x.trim().slice(0, 160)).slice(0, 3)) : null,
      ok && typeof out.image_prompt === "string" ? out.image_prompt.slice(0, 300) : null, now(), c.id).run();
  }
  // pictures: newest rewritten stories first, within the daily cap
  const day = new Date().toISOString().slice(0, 10);
  const cap = Number(await cfg(env, "news_img_day_cap") || 20);
  const usedRow = await env.DB.prepare("SELECT n FROM usage_counters WHERE k=?").bind(`newsimg:${day}`).first();
  if ((usedRow?.n || 0) >= cap) return;
  const pic = (await env.DB.prepare("SELECT id, rw_image_prompt FROM news_clusters WHERE img IS NULL AND rw_image_prompt IS NOT NULL AND created > ? ORDER BY n DESC, created DESC LIMIT ?")
    .bind(now() - 24 * 3600, IMAGE_PER_RUN).all()).results;
  for (const c of pic) {
    await env.DB.prepare(`INSERT INTO usage_counters (k, n, exp) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = usage_counters.n + 1`).bind(`newsimg:${day}`, now() + 2 * 86400).run();
    let key = "";
    try {
      const img = await newsPicture(env, c.rw_image_prompt);
      if (img) { key = `news/${c.id}.${img.ext}`; await env.MEDIA.put(key, img.bytes, { httpMetadata: { contentType: img.mime, cacheControl: "public, max-age=604800" } }); }
    } catch (e) { console.log("news_image_failed", e && e.message); key = ""; }
    await env.DB.prepare("UPDATE news_clusters SET img=? WHERE id=?").bind(key, c.id).run();   // "" = tried, no picture
  }
}

async function newsPicture(env, prompt) {
  const key = env.GEMINI_KEY || await cfg(env, "gemini_key");
  if (!key) return null;
  const model = (await cfg(env, "news_image_model")) || "gemini-2.5-flash-image";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text:
      `Editorial illustration for a news app, wide 16:9, soft modern flat style, calm colours. ${prompt}. ` +
      `No text, no letters, no logos, no watermarks, no real or recognisable people, no faces.` }] }],
      generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9" } } }) });
  if (!r.ok) { console.log("news_image_status", r.status); return null; }
  const j = await r.json();
  const part = (j.candidates?.[0]?.content?.parts || []).find(p => p.inlineData || p.inline_data);
  const d = part && (part.inlineData || part.inline_data);
  if (!d?.data) return null;
  const mime = d.mimeType || d.mime_type || "image/png";
  return { bytes: Uint8Array.from(atob(d.data), ch => ch.charCodeAt(0)), mime, ext: mime.includes("jpeg") ? "jpg" : "png" };
}

function parseJSONLoose(t) {
  const raw = String(t || "").replace(/^\s*```(json)?/i, "").replace(/```\s*$/, "").trim();
  try { return JSON.parse(raw); } catch {}
  const m = raw.match(/\{[\s\S]*\}/); if (m) { try { return JSON.parse(m[0]); } catch {} }
  return null;
}

/** GET /v1/app/news/img/<cluster id>.<ext> — the story picture from R2 */
export async function newsImage(env, name) {
  if (!/^[0-9a-f]{40}\.(png|jpg)$/.test(name)) return new Response("not found", { status: 404 });
  const o = await env.MEDIA.get(`news/${name}`);
  if (!o) return new Response("not found", { status: 404 });
  return new Response(o.body, { headers: { "content-type": o.httpMetadata?.contentType || "image/png", "cache-control": "public, max-age=604800, immutable", "x-content-type-options": "nosniff" } });
}

async function notifyCluster(env, id) {
  const c = await env.DB.prepare("SELECT * FROM news_clusters WHERE id=?").bind(id).first();
  if (!c || RANK[c.tier] <= RANK[c.notified] || c.tier === "normal") return;
  const outlets = JSON.parse(c.outlets).map(o => FEEDS.find(f => f.id === o)?.name || o);
  const data = { type: "news", tier: c.tier, cat: c.cat, id: c.id, title: c.title, link: c.link, src: outlets.join(", "), at: String(c.updated) };
  const ttl = c.tier === "emergency" ? 6 * 3600 : 3 * 3600;
  const ok = await sendTopic(env, "news_" + c.lang, data, ttl);
  // Sinhala readers also get English-only stories, translated (unless a Sinhala outlet already has the same story)
  if (c.lang === "en" && !(await siHasStory(env, c))) {
    const t = await cloudTranslate(env, c.title, "si").catch(() => null);
    if (t?.translation) await sendTopic(env, "news_si", { ...data, title: t.translation + " (පරිවර්තනය)" }, ttl);
  }
  await env.DB.prepare("UPDATE news_clusters SET notified=? WHERE id=?").bind(c.tier, id).run();
  await env.DB.prepare("INSERT INTO news_sends (cluster, tier, lang, title, ok, at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, c.tier, c.lang, c.title, ok ? 1 : 0, now()).run();
}

/** Does a Sinhala outlet already have this story? (same numbers / names in the title) */
async function siHasStory(env, c) {
  const si = (await env.DB.prepare("SELECT tokens FROM news_clusters WHERE lang='si' AND created > ? AND n >= ?").bind(now() - 12 * 3600, c.n >= 2 ? 2 : 1).all()).results;
  const latin = JSON.parse(c.tokens).filter(w => /[0-9]/.test(w) || w.length >= 5);
  return si.some(r => { const t = JSON.parse(r.tokens); return latin.filter(w => t.includes(w)).length >= 2; });
}

async function topStories(env, lang, hours, max) {
  return (await env.DB.prepare("SELECT id, title, link, source, n, cat, tier, created FROM news_clusters WHERE lang=? AND created > ? ORDER BY n DESC, created DESC LIMIT ?").bind(lang, now() - hours * 3600, max).all()).results;
}
async function sendDigest(env, slot) {
  const day = new Date().toISOString().slice(0, 10);
  if (await cfg(env, `news_digest_${slot}`) === day) return;
  await setCfg(env, `news_digest_${slot}`, day);
  for (const lang of ["si", "en"]) {
    let top = await topStories(env, lang, 14, 5);
    if (lang === "si" && top.length < 5) {
      // not enough Sinhala stories: fill with the biggest English ones, translated
      for (const e of await topStories(env, "en", 14, 5 - top.length)) {
        const t = await cloudTranslate(env, e.title, "si").catch(() => null);
        top.push({ ...e, title: t?.translation || e.title });
      }
    }
    if (!top.length) continue;
    const ok = await sendTopic(env, "news_" + lang, { type: "digest", slot, items: JSON.stringify(top.map(t => ({ t: t.title, l: t.link, s: t.source }))) }, 6 * 3600, false);
    await env.DB.prepare("INSERT INTO news_sends (cluster, tier, lang, title, ok, at) VALUES (NULL, 'digest', ?, ?, ?, ?)").bind(lang, `${slot} digest (${top.length})`, ok ? 1 : 0, now()).run();
  }
}

// ---------------------------------------------------------------- FCM HTTP v1 (service account → OAuth token)
const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlStr = s => b64url(new TextEncoder().encode(s));
async function fcmToken(env) {
  const cached = await cfg(env, "fcm_token");
  if (cached) { const [exp, tok] = cached.split("|"); if (Number(exp) > now() + 120) return tok; }
  const raw = await cfg(env, "fcm_sa");
  if (!raw) return null;
  const sa = JSON.parse(raw);
  const header = b64urlStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64urlStr(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: sa.token_uri || "https://oauth2.googleapis.com/token", iat: now(), exp: now() + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), c => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(header + "." + claim));
  const r = await fetch(sa.token_uri || "https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claim}.${b64url(sig)}` }) });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) { console.log("fcm_token_failed", r.status); return null; }
  await setCfg(env, "fcm_token", `${now() + (j.expires_in || 3600)}|${j.access_token}`);
  return j.access_token;
}
/** Data-only message to a topic; the phone decides whether and how to show it. */
export async function sendTopic(env, topic, data, ttl, high = true) {
  const raw = await cfg(env, "fcm_sa");
  if (!raw) return false;
  const tok = await fcmToken(env);
  if (!tok) return false;
  const pid = JSON.parse(raw).project_id;
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${pid}/messages:send`, {
    method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" },
    body: JSON.stringify({ message: { topic, data, android: { priority: high ? "HIGH" : "NORMAL", ttl: ttl + "s" } } }),
  });
  if (!r.ok) console.log("fcm_send_failed", r.status, (await r.text()).slice(0, 200));
  return r.ok;
}

// ---------------------------------------------------------------- app + admin endpoints
export async function newsList(env, url) {
  await ensureTables(env);
  const lang = url.searchParams.get("lang") === "en" ? "en" : "si";
  const rows = (await env.DB.prepare("SELECT id, title, summary, link, source, outlets, n, cat, tier, created, rw_title, rw_summary, rw_points, img FROM news_clusters WHERE lang=? AND created > ? ORDER BY created DESC LIMIT 60").bind(lang, now() - 3 * 86400).all()).results;
  return rows.map(r => {
    const sources = (() => { try { return JSON.parse(r.outlets).map(o => FEEDS.find(f => f.id === o)?.name || o); } catch { return [r.source]; } })();
    return {
      id: r.id, link: r.link, source: r.source, n: r.n, cat: r.cat, tier: r.tier, created: r.created, sources,
      // Swift News version when ready; the outlet's own headline until then
      title: r.rw_title || r.title, summary: r.rw_summary || r.summary,
      points: r.rw_points ? JSON.parse(r.rw_points) : [], rewritten: !!r.rw_title, original: r.title,
      image: r.img ? `/v1/app/news/img/${r.img.slice("news/".length)}` : null, imageAI: !!r.img,
    };
  });
}
export async function newsAdmin(env) {
  await ensureTables(env);
  const feeds = (await env.DB.prepare("SELECT * FROM news_feed_status").all()).results;
  const sends = (await env.DB.prepare("SELECT tier, lang, title, ok, at FROM news_sends ORDER BY at DESC LIMIT 15").all()).results;
  const counts = (await env.DB.prepare("SELECT lang, tier, COUNT(*) n FROM news_clusters WHERE created > ? GROUP BY lang, tier").bind(now() - 86400).all()).results;
  return { feeds: FEEDS.map(f => ({ ...f, ...(feeds.find(x => x.id === f.id) || {}) })), sends, counts, fcm: !!(await cfg(env, "fcm_sa")) };
}
export async function newsTest(env, lang) {
  return await sendTopic(env, "news_" + (lang === "en" ? "en" : "si"), { type: "news", tier: "breaking", cat: "general", id: "test-" + now(), title: lang === "en" ? "Test notification from Swift Akuru news" : "Swift Akuru ප්‍රවෘත්ති — පරීක්ෂණ notification එකක්", link: "https://akuru.swiftlabslk.com", src: "Swift Akuru", at: String(now()) }, 600);
}

/** Backup for the cron trigger: app traffic also keeps news fresh (at most once per 4 minutes). */
let lastTickCheck = 0;
export async function newsTick(env, ctx) {
  if (Date.now() - lastTickCheck < 60_000) return;   // speed: no database read on every app request
  lastTickCheck = Date.now();
  try {
    const last = Number(await cfg(env, "news_last") || 0);
    if (now() - last < 240) return;
    await setCfg(env, "news_last", now());
    ctx.waitUntil(newsCron(env).catch(e => console.log("news_tick_failed", e && e.message)));
  } catch { /* config table busy — next request will try */ }
}
