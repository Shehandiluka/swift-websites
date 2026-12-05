// End-to-end test against a running worker:  BASE=http://127.0.0.1:8787 node test/rooms.test.mjs
const BASE = (process.env.BASE || "http://127.0.0.1:8787").replace(/^http/, "ws");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) fails++; };

function connect(path) {
  const ws = new WebSocket(BASE + path);
  const inbox = [];
  const waiters = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    const i = waiters.findIndex((w) => w.t === m.t);
    if (i >= 0) waiters.splice(i, 1)[0].res(m); else inbox.push(m);
  };
  const open = new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const next = (t, ms = 4000) => {
    const i = inbox.findIndex((m) => m.t === t);
    if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
    return new Promise((res, rej) => { waiters.push({ t, res }); setTimeout(() => rej(new Error("timeout " + t)), ms); });
  };
  return { ws, open, next, send: (o) => ws.send(JSON.stringify(o)) };
}

const pidA = "aaaaaaaa-1111", pidB = "bbbbbbbb-2222", pidC = "cccccccc-3333";

console.log("quick match");
const qa = connect(`/v1/quick?pid=${pidA}&name=Amal`);
await qa.open;
ok((await qa.next("searching")).t === "searching", "first player searching");
const qb = connect(`/v1/quick?pid=${pidB}&name=Bimal`);
await qb.open;
const ma = await qa.next("matched"), mb = await qb.next("matched");
ok(ma.room && ma.room === mb.room, "both matched to room " + ma.room);

console.log("room");
const room = ma.room;
const a = connect(`/v1/room/${room}?pid=${pidA}&name=Amal`); await a.open;
ok((await a.next("waiting")).seat === 0, "A waits as seat 0");
const b = connect(`/v1/room/${room}?pid=${pidB}&name=Bimal&avatar=${encodeURIComponent("🐯")}&level=4&skin=bolt`); await b.open;
const sa = await a.next("start"), sb = await b.next("start");
ok(sa.seat === 0 && sb.seat === 1, "seats 0/1");
ok(sa.oppName === "Bimal" && sb.oppName === "Amal", "names exchanged");
ok(sa.opp?.avatar === "🐯" && sa.opp?.level === 4 && sa.opp?.skin === "bolt", "opponent avatar/level/skin");

a.send({ t: "shot", x: 0.5, angle: -1.57, power: 0.8, turn: 1 });
const shot = await b.next("shot");
ok(shot.x === 0.5 && shot.from === 0, "shot relayed with sender seat");
a.send({ t: "state", turn: 1, snapshot: { turn: 1, next: 1, pieces: [1, 2, 3] } });
await b.next("state");

console.log("third player rejected");
const c = connect(`/v1/room/${room}?pid=${pidC}&name=X`); await c.open;
ok((await c.next("full")).t === "full", "room full");

console.log("reconnect");
b.ws.close();
ok((await a.next("opp_left")).t === "opp_left", "A told B left");
await sleep(200);
const b2 = connect(`/v1/room/${room}?pid=${pidB}&name=Bimal`); await b2.open;
const rs = await b2.next("start");
ok(rs.resumed && rs.seat === 1 && rs.snapshot?.turn === 1, "B resumes with snapshot");
ok((await a.next("opp_back")).t === "opp_back", "A told B is back");

console.log("rematch");
a.send({ t: "rematch" });
await b2.next("rematch_req");
b2.send({ t: "rematch" });
const ra = await a.next("start"), rb = await b2.next("start");
ok(ra.game === 2 && rb.game === 2 && !ra.resumed, "game 2 started");

console.log("arenas + leaderboard");
const x1 = connect(`/v1/quick?pid=xxxxxxxx-1&name=X&arena=kandy`); await x1.open; await x1.next("searching");
const x2 = connect(`/v1/quick?pid=xxxxxxxx-2&name=Y&arena=galle`); await x2.open;
ok((await x2.next("searching")).t === "searching", "different arenas don't match");
x1.ws.close(); x2.ws.close();
const HTTP = BASE.replace(/^ws/, "http");
await fetch(HTTP + "/v1/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pid: pidA, name: "Amal", avatar: "🦁", color: 2, level: 5, coins: 9000, wins: 7 }) });
await fetch(HTTP + "/v1/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pid: pidB, name: "Bimal", avatar: "🐯", color: 1, level: 3, coins: 1200, wins: 2 }) });
const lb = await (await fetch(HTTP + "/v1/leaderboard?pid=" + pidB)).json();
ok(lb.rows[0].name === "Amal" && lb.rows[0].coins === 9000 && lb.rank === 2, "leaderboard sorted, rank works");

a.ws.close(); b2.ws.close(); c.ws.close();
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
