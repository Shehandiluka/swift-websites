# gemunu.swiftlabslk.com
The 3D browser game ගැමුණු (Gemunu). Static files plus a small API Worker. No build step.
Cloudflare Worker `gemunu-game`, deployed from `main` with root directory `gemunu.swiftlabslk.com`; `wrangler.jsonc` attaches the custom domain.
three.js 0.186.1 is bundled in `public/lib/three` (MIT). If the inline import map in `index.html` changes, update its sha256 in `public/_headers`.

## Accounts, cloud saves, statistics
`src/worker.js` + D1 `gemunu-game` (`schema.sql`). Password reset uses the recovery code shown at sign-up; there is no email.
`/stats/` is the owner's page. Its password is set once through `/stats/#setup=<token>`; store `setup|sha256(token)` → expiry (ms) in `config` to make a new link.
Test: `npx wrangler dev`, then `BASE=http://localhost:8788 node test/api.test.mjs`.
