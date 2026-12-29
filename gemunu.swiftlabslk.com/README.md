# gemunu.swiftlabslk.com
The 3D browser game ගැමුණු (Gemunu), served as static files. No build step.
Cloudflare Worker `gemunu-game`, deployed from `main` with root directory `gemunu.swiftlabslk.com`; `wrangler.jsonc` attaches the custom domain.
three.js 0.186.1 is bundled in `public/lib/three` (MIT). If the inline import map in `index.html` changes, update its sha256 in `public/_headers`.
