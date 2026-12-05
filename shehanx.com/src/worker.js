// shehanx.me — static site + contact form endpoint.
import { EmailMessage } from "cloudflare:email";

const TO = "shehandilukas@gmail.com"; // must be a verified Email Routing destination
const FROM = "website@shehanx.me";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);
const header = v => v.replace(/[\r\n]+/g, " ");
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const b64lines = s => b64(s).replace(/.{1,76}/g, "$&\r\n");
const encWord = s => `=?UTF-8?B?${b64(s)}?=`;

async function contact(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  const origin = request.headers.get("origin") || "";
  if (origin && !/^https:\/\/(www\.)?shehanx\.me$/.test(origin) && !origin.includes("localhost")) return json({ ok: false, error: "Forbidden" }, 403);
  if ((request.headers.get("content-length") | 0) > 20000) return json({ ok: false, error: "Message is too long." }, 413);

  let d;
  try { d = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
  // Bots: honeypot filled or submitted unrealistically fast → pretend success.
  if (clean(d.website, 200) || Number(d.elapsed) < 2500) return json({ ok: true });

  const name = clean(d.name, 100), email = clean(d.email, 200), topic = clean(d.topic, 80) || "General", message = clean(d.message, 5000);
  if (name.length < 2) return json({ ok: false, error: "Please enter your name." }, 400);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: "Please enter a valid email address." }, 400);
  if (message.length < 10) return json({ ok: false, error: "Please write a little more." }, 400);

  if (!env.MAIL) return json({ ok: false, error: "Email is not configured." }, 503);

  const ip = request.headers.get("cf-connecting-ip") || "";
  const country = request.cf?.country || "";
  const text = `New message from shehanx.me\r\n\r\nName: ${name}\r\nEmail: ${email}\r\nTopic: ${topic}\r\nCountry: ${country}\r\n\r\n${message}\r\n\r\n—\r\nReply to this email to answer ${name} directly.\r\n(IP ${ip})`;
  const msgId = `<${crypto.randomUUID()}@shehanx.me>`;
  const raw = [
    `From: ${encWord("ShehanX website")} <${FROM}>`,
    `To: <${TO}>`,
    `Reply-To: ${encWord(header(name))} <${header(email)}>`,
    `Subject: ${encWord(header(`[shehanx.me] ${topic} — ${name}`))}`,
    `Message-ID: ${msgId}`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64lines(text),
  ].join("\r\n");

  try {
    await env.MAIL.send(new EmailMessage(FROM, TO, raw));
  } catch (e) {
    console.error("send failed", e && e.message);
    return json({ ok: false, error: "Sorry, the message could not be sent right now." }, 502);
  }
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/contact") return contact(request, env);
    return env.ASSETS.fetch(request);
  },
};
