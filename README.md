# Temur Shatranji (*Shatranj al-Kabīr*) — Telegram Mini App & Bot

Production-ready Telegram Mini App, WebSocket game server, AI opponent, and grammY bot for **Tamerlane Chess** (11×10 board + 2 Citadels, 28 pieces per side).

---

## Hosted Copy (GitHub Pages)

Every push to `main` publishes the game with `.github/workflows/pages.yml`. That copy has no server, so it offers the bot and two players on one screen; online games, ratings and profiles need `server/`. Build it locally with `npm run build:pages -w web`.

---

## Project Structure

- `docs/RULES.md` — Researched historical rules, piece definitions, and `RuleSet` configuration options.
- `engine/` — Pure TypeScript rules engine (`@temur/engine`), legal move generation, FEN serialization, undo, and 220+ unit tests.
- `server/` — Fastify + WebSocket + SQLite (`node:sqlite`) backend with Telegram `initData` HMAC validation, ELO ratings, matchmaking, clocks, and private invite games.
- `web/` — Mobile-first React + TypeScript + Vite Telegram Mini App with Uzbek Latin i18n (`locales/uz.json`), bundled Onest and El Messiri fonts, custom SVG piece icons, Motion animations, long-press movement diagrams, and Web Worker Alpha-Beta AI.
- `bot/` — `grammY` Telegram bot (`/start`, `/play`, `/rating`, `/help`, `startapp=game_<id>` invite links).

---

## Local Development

### Prerequisites
- Node.js **24 LTS** (built-in `node:sqlite` support)
- npm 10+

### Install & Verify
```bash
npm install
npm run typecheck
npm run build
npm test
```

### Run Locally
```bash
npm run dev
```
Then open http://localhost:5173. This starts the server and the Mini App together with dev sign-in, without Telegram.

### Run Services Separately (with the Bot)
1. Copy `.env.example` to `.env` and fill in your `BOT_TOKEN` and `MINI_APP_URL`.
2. Start backend (with dev auth enabled for browser preview):
   ```bash
   ALLOW_DEV_AUTH=true NODE_ENV=development npm --workspace=server run dev
   ```
3. Start Mini App frontend:
   ```bash
   npm --workspace=web run dev
   ```
4. Start Telegram Bot (in a separate terminal):
   ```bash
   BOT_TOKEN=... MINI_APP_URL=https://... npm --workspace=bot run dev
   ```

---

## Creating the Bot & Mini App in `@BotFather`

> **Important:** Telegram requires **HTTPS** for all Mini App (`web_app`) URLs in production. Local `http://localhost` URLs cannot be opened inside Telegram without an HTTPS tunnel (e.g., Cloudflare Tunnel, ngrok, or a VPS with Caddy/Nginx + Let's Encrypt).

1. Open [@BotFather](https://t.me/BotFather) in Telegram and run `/newbot`.
2. Choose a display name (e.g. `Temur Shatranji`) and a username ending in `bot` (e.g. `temur_shatranj_bot`).
3. Copy the **Bot Token** into `.env` as `BOT_TOKEN`.
4. Configure the Mini App in `@BotFather`:
   - Send `/newapp` (or `/mybots` → select your bot → **Bot Settings** → **Menu Button** / **Configure Mini App**).
   - Provide your public **HTTPS URL** (e.g. `https://shatranj.example.uz`).
   - Set the short name (e.g. `play`) so `https://t.me/<bot_username>/play?startapp=game_<id>` deep links work seamlessly.
5. Set `MINI_APP_URL=https://shatranj.example.uz` in `.env`.

Invite links open the bot chat (`https://t.me/<bot_username>?start=game_<id>`). The server looks up the username with `BOT_TOKEN`; set `BOT_USERNAME` to skip that request.

---

## Production Deploy (Docker + HTTPS)

Step by step in Uzbek: [docs/ISHGA-TUSHIRISH.md](docs/ISHGA-TUSHIRISH.md).

1. Point the domain's DNS `A` record at the server and open ports `80` and `443`.
2. `cp .env.example .env`, then set `BOT_TOKEN` and `MINI_APP_URL` (`https://` and the domain, with no path).
3. `docker compose up -d --build`

Caddy is the only service open to the internet and obtains the HTTPS certificate itself. The server saves a copy of the database to `./backups` every day and keeps the last 14.

---

## Configurable `RuleSet` Options (`engine/src/types.ts`)
- `startingArray`: `'masculine'` (default) | `'feminine'`
- `stalemateOutcome`: `'loss'` (default, historical) | `'draw'`
- `citadelRule`: `'draw_with_adventitious_block'` (default) | `'draw_only'` | `'disabled'`
- `kingSwapRule`: `'once_when_checked'` (default) | `'once_anytime'` | `'disabled'`
- `royalCheckmateRule`: `'last_royal_only'` (default) | `'main_king_always'`
- `pawnOfPawnsVariant`: `'historical_3_stage'` (default) | `'direct_adventitious'` | `'promotes_to_vizier'`
- `bareKingRule`: `'continue'` (default) | `'loss_for_bare_king'`
- `repetitionRule`: `'threefold_draw'` (default) | `'disabled'`
- `fiftyMoveRule`: `50` (default) | `70` | `0`
