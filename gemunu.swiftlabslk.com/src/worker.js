// Accounts and cloud saves for the game. Everything else is a static file.
// The browser never sends the password itself: it sends PBKDF2(password, username), which is hashed again here with a random salt.
const DAY = 86400e3, SESSION = 180 * DAY, COOKIE = "__Host-gemunu";
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const kdf = async (secret, salt) => {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 10000 }, k, 256));
};
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...h } });
const err = (code, status) => json({ error: code }, status);
const cookie = (t, age) => ({ "set-cookie": `${COOKIE}=${t}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax` });

// letters (Sinhala too), digits, _ . -   3 to 20 characters
const NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}\u200d_.-]{2,19}$/u, SECRET = /^[0-9a-f]{64}$/;
const nameOf = v => { const n = typeof v === "string" ? v.trim().normalize("NFC") : ""; return NAME.test(n) ? n : null; };
const newCode = () => { const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(64)); let s = ""; for (const x of b) if (x < 248 && s.length < 16) s += A[x % 31]; return s.match(/.{4}/g).join("-"); };
const codeOf = v => typeof v === "string" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 32) : "";

// One counter per key and time window, counted inside the database so parallel requests cannot slip past.
async function limited(db, key, max, ms) {
  const now = Date.now(), k = await sha(key);
  const r = await db.prepare("INSERT INTO hits (k,n,until) VALUES (?1,1,?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END RETURNING n").bind(k, now + ms, now).first();
  return r.n > max;
}
async function session(db, userId) {
  const t = rnd(32), now = Date.now();
  await db.batch([
    db.prepare("INSERT INTO sessions (thash,user_id,expires_at) VALUES (?,?,?)").bind(await sha(t), userId, now + SESSION),
    db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now),
    db.prepare("DELETE FROM hits WHERE until < ?").bind(now),
  ]);
  return cookie(t, SESSION / 1000);
}
const tokenOf = req => (/(?:^|;\s*)__Host-gemunu=([0-9a-f]{64})(?:;|$)/.exec(req.headers.get("cookie") || "") || [])[1];
async function userOf(req, db) {
  const t = tokenOf(req);
  if (!t) return null;
  return db.prepare("SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.thash = ? AND s.expires_at > ?").bind(await sha(t), Date.now()).first();
}
const saveOf = async (db, id) => { const r = await db.prepare("SELECT rev, data, updated_at FROM saves WHERE user_id = ?").bind(id).first(); return r ? { rev: r.rev, at: r.updated_at, data: JSON.parse(r.data) } : null; };

// Keep only the two save strings the game writes, and check that they are what they claim to be.
function cleanSave(d) {
  if (!d || typeof d !== "object") return null;
  const out = {};
  for (const k of ["saga", "first"]) {
    if (d[k] == null) continue;
    if (typeof d[k] !== "string" || d[k].length > 24000) return null;
    let o; try { o = JSON.parse(d[k]); } catch { return null; }
    if (!o || typeof o !== "object" || Array.isArray(o)) return null;
    if (k === "saga" && !(Number.isInteger(o.ch) && o.ch >= 1 && o.ch <= 12)) return null;
    if (k === "first" && !(Number.isInteger(o.q) && o.q >= 0 && o.q <= 10)) return null;
    out[k] = d[k];
  }
  return Object.keys(out).length ? JSON.stringify(out) : null;
}

// ---------- anonymous play statistics ----------
// A random id made in the browser. No name, no IP address and no save content is kept with it.
const VID = /^[0-9a-f]{32}$/, SPOT = /^\d{1,2}(\/[a-z0-9]{1,12}){0,2}$/, LIVE = 150e3;
const dayOf = t => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10); // Sri Lanka date
const seen = new Map();
const flood = ip => { const m = Date.now() / 60e3 | 0, k = seen.get(ip); if (seen.size > 5000) seen.clear(); if (!k || k.m !== m) { seen.set(ip, { m, n: 1 }); return false; } return ++k.n > 60; };
const int = (v, a, b) => Number.isFinite(v) ? Math.min(b, Math.max(a, Math.round(v))) : a;

const STAT = "__Host-gemunu-stats";
const statCookie = (t, age) => ({ "set-cookie": `${STAT}=${t}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict` });
const conf = async (db, k) => (await db.prepare("SELECT v FROM config WHERE k = ?").bind(k).first())?.v;
async function owner(req, db) {
  const t = (/(?:^|;\s*)__Host-gemunu-stats=([0-9a-f]{64})(?:;|$)/.exec(req.headers.get("cookie") || "") || [])[1];
  if (!t) return false;
  const r = await db.prepare("SELECT v FROM config WHERE k = ?").bind("stat|" + await sha(t)).first();
  return !!r && Number(r.v) > Date.now();
}
async function ownerIn(db) {
  const t = rnd(32);
  await db.batch([
    db.prepare("DELETE FROM config WHERE k LIKE 'stat|%' AND CAST(v AS INTEGER) < ?").bind(Date.now()),
    db.prepare("INSERT INTO config (k,v) VALUES (?,?)").bind("stat|" + await sha(t), String(Date.now() + 90 * DAY)),
  ]);
  return statCookie(t, 90 * 86400);
}

const API = {
  async "POST /api/ping"(req, db, b, ip) {
    if (typeof b.id !== "string" || !VID.test(b.id) || !["visit", "start", "beat"].includes(b.t)) return err("bad", 400);
    if (flood(ip)) return err("slow", 429);
    const now = Date.now(), day = dayOf(now), beat = b.t === "beat", secs = beat ? int(b.secs, 0, 90) : 0;
    const ch = int(b.ch, 0, 12), done = int(b.done, 0, 12), spot = typeof b.spot === "string" && SPOT.test(b.spot) ? b.spot : "";
    const country = /^[A-Z]{2}$/.test(req.cf?.country || "") ? req.cf.country : "", played = b.t === "visit" ? 0 : now;
    const q = [db.prepare(`INSERT INTO players (vid,first_at,last_at,played_at,visits,starts,secs,ch,done,spot,country,phone,member) VALUES (?1,?2,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
      ON CONFLICT(vid) DO UPDATE SET last_at=?2, played_at=MAX(played_at,?3), visits=visits+?4, starts=starts+?5, secs=secs+MIN(CAST(?6 AS INTEGER),CAST((?2-last_at)/1000 AS INTEGER)+5),
      ch=MAX(ch,?7), done=MAX(done,?8), spot=CASE WHEN ?9='' THEN spot ELSE ?9 END, country=CASE WHEN ?10='' THEN country ELSE ?10 END, phone=?11, member=MAX(member,?12)`)
      .bind(b.id, now, played, b.t === "visit" ? 1 : 0, b.t === "start" ? 1 : 0, secs, played ? ch : 0, done, played ? spot : "", country, b.phone ? 1 : 0, b.member ? 1 : 0)];
    // a day counts someone only once they really start playing
    if (played) q.push(db.prepare("INSERT INTO days (day,vid,secs,fresh) SELECT ?1,?2,?3,NOT EXISTS(SELECT 1 FROM days WHERE vid=?2 AND day<?1) ON CONFLICT(day,vid) DO UPDATE SET secs=secs+?3").bind(day, b.id, secs));
    await db.batch(q);
    return json({ ok: true });
  },
  async "POST /api/stats/setup"(req, db, b, ip) {
    if (await limited(db, "stat|" + ip, 10, 900e3)) return err("slow", 429);
    if (typeof b.token !== "string" || !SECRET.test(b.token) || typeof b.secret !== "string" || !SECRET.test(b.secret)) return err("wrong", 401);
    // the setup link works once and expires
    const r = await db.prepare("DELETE FROM config WHERE k = ? AND CAST(v AS INTEGER) > ? RETURNING k").bind("setup|" + await sha(b.token), Date.now()).first();
    if (!r) return err("used", 401);
    const salt = rnd(16), h = salt + ":" + await kdf(b.secret, salt);
    await db.batch([db.prepare("DELETE FROM config WHERE k LIKE 'stat|%'"), db.prepare("INSERT INTO config (k,v) VALUES ('stats_pw',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(h)]);
    return json({ ok: true }, 200, await ownerIn(db));
  },
  async "POST /api/stats/login"(req, db, b, ip) {
    if (await limited(db, "stat|" + ip, 10, 900e3)) return err("slow", 429);
    const [salt, h] = (await conf(db, "stats_pw") || "00:").split(":");
    if (typeof b.secret !== "string" || !SECRET.test(b.secret) || !same(await kdf(b.secret, salt), h || "x")) return err("wrong", 401);
    return json({ ok: true }, 200, await ownerIn(db));
  },
  async "POST /api/stats/logout"(req, db) {
    const t = (/(?:^|;\s*)__Host-gemunu-stats=([0-9a-f]{64})(?:;|$)/.exec(req.headers.get("cookie") || "") || [])[1];
    if (t) await db.prepare("DELETE FROM config WHERE k = ?").bind("stat|" + await sha(t)).run();
    return json({ ok: true }, 200, statCookie("", 0));
  },
  async "GET /api/stats"(req, db) {
    if (!await owner(req, db)) return err("login", 401);
    const now = Date.now(), d = n => dayOf(now - n * DAY);
    const all = await db.batch([
      db.prepare("SELECT COUNT(*) n, COALESCE(SUM(phone),0) phone FROM players WHERE played_at > ?").bind(now - LIVE),
      db.prepare("SELECT COUNT(*) opened, COALESCE(SUM(starts>0),0) played, COALESCE(SUM(secs),0) secs, COALESCE(SUM(done>=12),0) finished, COALESCE(SUM(visits),0) visits, COALESCE(SUM(CASE WHEN starts>0 THEN phone ELSE 0 END),0) phone FROM players"),
      db.prepare("SELECT day, COUNT(*) n, SUM(fresh) fresh, SUM(secs) secs FROM days WHERE day > ? GROUP BY day ORDER BY day").bind(d(30)),
      db.prepare("SELECT COUNT(DISTINCT vid) n FROM days WHERE day > ?").bind(d(7)),
      db.prepare("SELECT COUNT(DISTINCT vid) n FROM days WHERE day > ?").bind(d(30)),
      db.prepare("SELECT ch, COUNT(*) n FROM players WHERE starts>0 GROUP BY ch"),
      db.prepare("SELECT country, COUNT(*) n FROM players WHERE starts>0 GROUP BY country ORDER BY n DESC LIMIT 8"),
      db.prepare("SELECT spot, COUNT(*) n FROM players WHERE starts>0 AND spot<>'' AND done<12 AND played_at < ? GROUP BY spot ORDER BY n DESC LIMIT 8").bind(now - 3 * DAY),
      db.prepare("SELECT COUNT(*) n FROM users"),
      db.prepare("SELECT COUNT(*) n FROM (SELECT vid FROM days GROUP BY vid HAVING COUNT(*)>1)"),
    ]);
    const [live, tot, days, wk, mo, chs, cs, stops, us, back] = all.map(r => r.results);
    return json({ now, today: d(0), live: live[0], total: tot[0], days, week: wk[0].n, month: mo[0].n, chapters: chs, countries: cs, stops, users: us[0].n, back: back[0].n });
  },
  async "GET /api/me"(req, db) {
    const u = await userOf(req, db);
    return json(u ? { user: u.name, save: await saveOf(db, u.id) } : { user: null });
  },
  async "POST /api/register"(req, db, b, ip) {
    const name = nameOf(b.name);
    if (!name) return err("name", 400);
    if (typeof b.secret !== "string" || !SECRET.test(b.secret)) return err("password", 400);
    if (await limited(db, "reg|" + ip, 20, 3600e3)) return err("slow", 429);
    const id = crypto.randomUUID(), salt = rnd(16), rsalt = rnd(16), code = newCode();
    const r = await db.prepare("INSERT INTO users (id,name,ukey,salt,hash,rsalt,rhash,created_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(ukey) DO NOTHING")
      .bind(id, name, name.toLowerCase(), salt, await kdf(b.secret, salt), rsalt, await kdf(codeOf(code), rsalt), Date.now()).run();
    if (!r.meta.changes) return err("taken", 409);
    return json({ user: name, code, save: null }, 200, await session(db, id));
  },
  async "POST /api/login"(req, db, b, ip) {
    const name = nameOf(b.name), key = (name || "").toLowerCase();
    if (!name || typeof b.secret !== "string" || !SECRET.test(b.secret)) return err("wrong", 401);
    if (await limited(db, "log|" + ip, 60, 900e3) || await limited(db, "log|" + ip + "|" + key, 10, 900e3) || await limited(db, "usr|" + key, 50, 900e3)) return err("slow", 429);
    const u = await db.prepare("SELECT id, name, salt, hash FROM users WHERE ukey = ?").bind(key).first();
    const h = await kdf(b.secret, u ? u.salt : "00000000000000000000000000000000");
    if (!u || !same(h, u.hash)) return err("wrong", 401);
    return json({ user: u.name, save: await saveOf(db, u.id) }, 200, await session(db, u.id));
  },
  async "POST /api/recover"(req, db, b, ip) {
    const name = nameOf(b.name), key = (name || "").toLowerCase();
    if (typeof b.secret !== "string" || !SECRET.test(b.secret)) return err("password", 400);
    if (await limited(db, "rec|" + ip, 10, 3600e3) || await limited(db, "rec|u|" + key, 10, 3600e3)) return err("slow", 429);
    const u = name && await db.prepare("SELECT id, name, rsalt, rhash FROM users WHERE ukey = ?").bind(key).first();
    const h = await kdf(codeOf(b.code), u ? u.rsalt : "00000000000000000000000000000000");
    if (!u || !same(h, u.rhash)) return err("code", 401);
    const salt = rnd(16), rsalt = rnd(16), code = newCode();
    // the old code works once: the update only succeeds while it is still the current one
    const r = await db.prepare("UPDATE users SET salt=?, hash=?, rsalt=?, rhash=? WHERE id=? AND rhash=?").bind(salt, await kdf(b.secret, salt), rsalt, await kdf(codeOf(code), rsalt), u.id, u.rhash).run();
    if (!r.meta.changes) return err("code", 401);
    await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(u.id).run();
    return json({ user: u.name, code, save: await saveOf(db, u.id) }, 200, await session(db, u.id));
  },
  async "POST /api/logout"(req, db) {
    const t = tokenOf(req);
    if (t) await db.prepare("DELETE FROM sessions WHERE thash = ?").bind(await sha(t)).run();
    return json({ ok: true }, 200, cookie("", 0));
  },
  async "POST /api/save"(req, db, b) {
    const u = await userOf(req, db);
    if (!u) return err("login", 401);
    const data = cleanSave(b.data), rev = Number.isInteger(b.rev) && b.rev >= 0 ? b.rev : -1;
    if (!data || rev < 0) return err("save", 400);
    if (await limited(db, "sav|" + u.id, 240, 3600e3)) return err("slow", 429);
    const now = Date.now();
    // rev must match what this device last saw, so an old tab can never overwrite newer progress
    const r = rev === 0
      ? await db.prepare("INSERT INTO saves (user_id,rev,data,updated_at) VALUES (?,1,?,?) ON CONFLICT(user_id) DO NOTHING RETURNING rev").bind(u.id, data, now).first()
      : await db.prepare("UPDATE saves SET rev = rev + 1, data = ?, updated_at = ? WHERE user_id = ? AND rev = ? RETURNING rev").bind(data, now, u.id, rev).first();
    if (!r) return json({ error: "newer", save: await saveOf(db, u.id) }, 409);
    return json({ rev: r.rev, at: now });
  },
};

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    const f = API[req.method + " " + url.pathname];
    if (!f) return err("none", 404);
    try {
      let b = {};
      if (req.method === "POST") {
        if (req.headers.get("origin") !== url.origin || !/^application\/json\b/.test(req.headers.get("content-type") || "")) return err("origin", 403);
        const t = await req.text();
        if (t.length > 60000) return err("big", 413);
        try { b = JSON.parse(t); } catch { return err("json", 400); }
        if (!b || typeof b !== "object" || Array.isArray(b)) return err("json", 400);
      }
      return await f(req, env.DB, b, req.headers.get("cf-connecting-ip") || "local");
    } catch (e) {
      console.error(url.pathname, e && e.stack || e);
      return err("server", 500);
    }
  },
};
