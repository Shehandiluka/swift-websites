// Swift Carrom – multiplayer relay (Cloudflare Worker + Durable Objects, WebSocket Hibernation API)
//
//   GET /                      health JSON
//   WS  /v1/quick?pid&name     quick match: waits in the Lobby until a second player arrives → {t:"matched", room}
//   WS  /v1/room/CODE?pid&name join a 2-player room (private code or the one from quick match)
//
// The game itself is simulated on both phones with the same deterministic engine. The room only
// seats the two players, relays their messages and keeps the latest board snapshot so a player
// who drops (bad network, app in background) can come back to the same game.

const CODE_RE = /^[A-Z0-9]{4,8}$/;
const RELAY = new Set(["aim", "shot", "state", "emoji", "pass", "resign"]);
const ROOM_TTL_MS = 3 * 60 * 60 * 1000;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });

function cleanName(s) {
  return (s || "Player").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 20) || "Player";
}
function cleanArena(s) {
  return /^[a-z0-9]{2,20}$/.test(s || "") ? s : "galle";
}
function playerInfo(url) {
  const q = url.searchParams;
  const int = (k, lo, hi, d) => { const n = parseInt(q.get(k), 10); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
  return {
    name: cleanName(q.get("name")),
    avatar: (q.get("avatar") || "😎").slice(0, 8),
    color: int("color", 0, 99, 0),
    level: int("level", 1, 999, 1),
    skin: /^[a-z0-9]{2,20}$/.test(q.get("skin") || "") ? q.get("skin") : "classic",
  };
}
function cleanPid(s) {
  return /^[A-Za-z0-9-]{8,64}$/.test(s || "") ? s : null;
}
function newCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(b, (x) => A[x % A.length]).join("");
}
function send(ws, obj) {
  try { ws.send(JSON.stringify(obj)); } catch (_) {}
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, "");
    if (p === "" || p === "/health") return json({ ok: true, app: "swiftcarrom", v: 1 });

    const isWs = req.headers.get("Upgrade")?.toLowerCase() === "websocket";
    if (p === "/v1/quick") {
      if (!isWs) return json({ error: "websocket_required" }, 426);
      if (!cleanPid(url.searchParams.get("pid"))) return json({ error: "bad_pid" }, 400);
      const stub = env.LOBBY.get(env.LOBBY.idFromName("global"));
      return stub.fetch(req);
    }
    const m = p.match(/^\/v1\/room\/([A-Za-z0-9]+)$/);
    if (m) {
      const code = m[1].toUpperCase();
      if (!CODE_RE.test(code)) return json({ error: "bad_code" }, 400);
      if (!isWs) return json({ error: "websocket_required" }, 426);
      if (!cleanPid(url.searchParams.get("pid"))) return json({ error: "bad_pid" }, 400);
      const stub = env.ROOM.get(env.ROOM.idFromName(code));
      const fwd = new URL(req.url);
      fwd.searchParams.set("code", code);
      return stub.fetch(new Request(fwd, req));
    }
    if (p === "/v1/code") return json({ code: newCode() });
    if (p === "/v1/profile" && req.method === "POST") {
      const stub = env.LEADERBOARD.get(env.LEADERBOARD.idFromName("global"));
      return stub.fetch(req);
    }
    if (p === "/v1/leaderboard") {
      const stub = env.LEADERBOARD.get(env.LEADERBOARD.idFromName("global"));
      return stub.fetch(req);
    }
    if (req.method === "OPTIONS") return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET,POST" } });
    return json({ error: "not_found" }, 404);
  },
};

// ───────────────────────── Lobby: pairs quick-match players ─────────────────────────
export class Lobby {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(req) {
    const url = new URL(req.url);
    const pid = cleanPid(url.searchParams.get("pid"));
    const tag = "waiting:" + cleanArena(url.searchParams.get("arena"));
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // a still-open waiting player in the same arena that isn't this same device
    const waiting = this.state.getWebSockets(tag).filter((ws) => {
      const a = ws.deserializeAttachment() || {};
      return a.pid !== pid && ws.readyState === 1;
    });
    // the same device reconnecting replaces its old waiting socket
    for (const ws of this.state.getWebSockets()) {
      const a = ws.deserializeAttachment() || {};
      if (a.pid === pid) { try { ws.close(1000, "replaced"); } catch (_) {} }
    }

    this.state.acceptWebSocket(server, [tag]);
    server.serializeAttachment({ pid, at: Date.now() });

    if (waiting.length) {
      const other = waiting[0];
      const room = newCode();
      send(other, { t: "matched", room });
      send(server, { t: "matched", room });
      try { other.close(1000, "matched"); } catch (_) {}
      // keep the new socket open just long enough for the message to flush
      server.serializeAttachment({ pid, at: Date.now(), matched: true });
      try { server.close(1000, "matched"); } catch (_) {}
    } else {
      send(server, { t: "searching" });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, msg) {
    // only keep-alive pings are expected while waiting
    if (msg === "ping") send(ws, { t: "pong" });
  }
  webSocketClose(ws) { try { ws.close(); } catch (_) {} }
  webSocketError(ws) { try { ws.close(); } catch (_) {} }
}

// ───────────────────────── Room: one game between two phones ─────────────────────────
export class Room {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async meta() {
    return (await this.state.storage.get("meta")) || { seats: [], code: null, game: 0, snapshot: null, rematch: [] };
  }
  async save(meta) {
    await this.state.storage.put("meta", meta);
    await this.state.storage.setAlarm(Date.now() + ROOM_TTL_MS);
  }
  socketsFor(pid) {
    return this.state.getWebSockets(pid);
  }
  otherSockets(pid) {
    return this.state.getWebSockets().filter((ws) => (ws.deserializeAttachment() || {}).pid !== pid);
  }

  async fetch(req) {
    const url = new URL(req.url);
    const pid = cleanPid(url.searchParams.get("pid"));
    const info = playerInfo(url);
    const meta = await this.meta();
    meta.code = url.searchParams.get("code") || meta.code;

    let seat = meta.seats.findIndex((s) => s.pid === pid);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    if (seat === -1) {
      if (meta.seats.length >= 2) {
        this.state.acceptWebSocket(server, ["rejected"]);
        send(server, { t: "full" });
        server.close(4001, "room_full");
        return new Response(null, { status: 101, webSocket: client });
      }
      meta.seats.push({ pid, ...info });
      seat = meta.seats.length - 1;
    } else {
      meta.seats[seat] = { pid, ...info };
    }
    // drop older sockets of the same device (reconnect)
    for (const ws of this.socketsFor(pid)) { try { ws.close(1000, "replaced"); } catch (_) {} }

    this.state.acceptWebSocket(server, [pid]);
    server.serializeAttachment({ pid, seat });
    await this.save(meta);

    if (meta.seats.length < 2) {
      send(server, { t: "waiting", room: meta.code, seat });
    } else {
      const opponentOnline = this.otherSockets(pid).some((w) => w.readyState === 1);
      const resumed = meta.game > 0;
      if (!resumed) {
        meta.game = 1;
        meta.snapshot = null;
        await this.save(meta);
        // first game: tell both
        for (const ws of this.state.getWebSockets()) {
          const a = ws.deserializeAttachment() || {};
          if (a.pid == null || ws.readyState !== 1) continue;
          this.sendStart(ws, meta, a.seat, false);
        }
      } else {
        this.sendStart(server, meta, seat, true);
        for (const ws of this.otherSockets(pid)) send(ws, { t: "opp_back" });
        if (!opponentOnline) send(server, { t: "opp_left" });
      }
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  sendStart(ws, meta, seat, resumed) {
    const opp = meta.seats[1 - seat] || { name: "Player" };
    send(ws, { t: "start", seat, game: meta.game, oppName: opp.name, opp, snapshot: resumed ? meta.snapshot : null, resumed });
  }

  async webSocketMessage(ws, raw) {
    if (raw === "ping") return send(ws, { t: "pong" });
    if (typeof raw !== "string" || raw.length > 16384) return;
    let msg;
    try { msg = JSON.parse(raw); } catch (_) { return; }
    const a = ws.deserializeAttachment() || {};
    if (!a.pid || typeof msg.t !== "string") return;

    if (msg.t === "rematch") {
      const meta = await this.meta();
      if (!meta.rematch.includes(a.pid)) meta.rematch.push(a.pid);
      if (meta.rematch.length >= 2) {
        meta.rematch = [];
        meta.game += 1;
        meta.snapshot = null;
        await this.save(meta);
        for (const w of this.state.getWebSockets()) {
          const at = w.deserializeAttachment() || {};
          if (at.pid && w.readyState === 1) this.sendStart(w, meta, at.seat, false);
        }
      } else {
        await this.save(meta);
        for (const w of this.otherSockets(a.pid)) send(w, { t: "rematch_req" });
      }
      return;
    }
    if (!RELAY.has(msg.t)) return;
    msg.from = a.seat;
    if (msg.t === "state" && msg.snapshot) {
      const meta = await this.meta();
      meta.snapshot = msg.snapshot;
      await this.save(meta);
    }
    const out = JSON.stringify(msg);
    for (const w of this.otherSockets(a.pid)) { try { w.send(out); } catch (_) {} }
  }

  async webSocketClose(ws) {
    const a = ws.deserializeAttachment() || {};
    try { ws.close(); } catch (_) {}
    if (!a.pid) return;
    const stillHere = this.socketsFor(a.pid).some((w) => w !== ws && w.readyState === 1);
    if (!stillHere) for (const w of this.otherSockets(a.pid)) send(w, { t: "opp_left" });
  }
  async webSocketError(ws) { return this.webSocketClose(ws); }

  async alarm() {
    if (this.state.getWebSockets().some((w) => w.readyState === 1)) {
      await this.state.storage.setAlarm(Date.now() + ROOM_TTL_MS);
      return;
    }
    await this.state.storage.deleteAll();
  }
}

// ───────────────────────── Leaderboard (SQLite in a Durable Object) ─────────────────────────
export class Leaderboard {
  constructor(state, env) {
    this.state = state;
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS players (
      pid TEXT PRIMARY KEY, name TEXT, avatar TEXT, color INTEGER, level INTEGER, coins INTEGER, wins INTEGER, updated INTEGER)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS players_coins ON players(coins DESC)`);
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "POST") {
      let b;
      try { b = await req.json(); } catch (_) { return json({ error: "bad_json" }, 400); }
      const pid = cleanPid(b.pid);
      if (!pid) return json({ error: "bad_pid" }, 400);
      const n = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
      this.sql.exec(
        `INSERT INTO players (pid,name,avatar,color,level,coins,wins,updated) VALUES (?,?,?,?,?,?,?,?)
         ON CONFLICT(pid) DO UPDATE SET name=excluded.name, avatar=excluded.avatar, color=excluded.color,
           level=excluded.level, coins=excluded.coins, wins=excluded.wins, updated=excluded.updated`,
        pid, cleanName(b.name), String(b.avatar || "😎").slice(0, 8), n(b.color, 0, 99), n(b.level, 1, 999),
        n(b.coins, 0, 1e12), n(b.wins, 0, 1e9), Date.now()
      );
      return json({ ok: true });
    }
    const rows = this.sql.exec(`SELECT pid,name,avatar,color,level,coins,wins FROM players ORDER BY coins DESC, wins DESC LIMIT 50`).toArray();
    const me = cleanPid(url.searchParams.get("pid"));
    let rank = null;
    if (me) {
      const r = this.sql.exec(`SELECT coins FROM players WHERE pid=?`, me).toArray()[0];
      if (r) rank = this.sql.exec(`SELECT COUNT(*) AS c FROM players WHERE coins > ?`, r.coins).toArray()[0].c + 1;
    }
    return json({ rows, rank });
  }
}
