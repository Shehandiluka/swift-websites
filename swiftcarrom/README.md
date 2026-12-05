# Swift Carrom (Swift Labs)

iOS carrom game with online multiplayer.

- `ios/` – SwiftUI app (no Mac needed: GitHub Actions builds the IPA → Releases)
  - `App/Engine` – deterministic physics (mm units, fixed 1/480 s steps), carrom rules (queen + cover, fouls), bot
  - `App/Game` – board rendering (Canvas), controls (slider + pull-back aiming), match controller
  - `App/Online` – WebSocket client
- `server/` – Cloudflare Worker + Durable Objects relay (`Lobby` = quick match, `Room` = one game)

## Modes
Online quick match · friend room (6-char code) · join by code · vs computer (Easy/Normal/Hard) · pass & play.

## How online works
Both phones run the same engine. The shooter sends `{shot}` (striker x, angle, power); both animate it.
When everything stops, the shooter's phone applies the rules and sends the authoritative `{state, snapshot}`.
The room keeps the latest snapshot, so a player who drops can reconnect to the same game.

## Server – one-time setup
Cloudflare dashboard → Workers & Pages → Create → **Import a repository** → `swift-websites`,
root directory `swiftcarrom/server`, name `swiftcarrom`. After that every push deploys it.
The app expects `wss://swiftcarrom.shehandsandeep.workers.dev` (changeable in the app's Settings).

Local test: `cd server && npm i && npx wrangler dev` then `npm test`.

## Install on iPhone
Releases → `swiftcarrom-latest` → `SwiftCarrom.ipa` (SideStore / AltStore / Sideloadly / 3uTools).
SideStore source for updates:
`https://github.com/Shehandiluka/swift-websites/releases/download/swiftcarrom-latest/altstore.json`
