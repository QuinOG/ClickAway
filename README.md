<div align="center">

# ClickAway

**How many targets can you hit before the clock runs out?**

[Play ClickAway](https://click-away.vercel.app/login) ? [Game modes](#game-modes) ? [Local setup](#local-setup) ? [Testing](#testing)

[![ClickAway lobby with the Neon Ring equipped and Casual selected](docs/screenshots/lobby.webp)](https://click-away.vercel.app/login)

</div>

Warm up in Practice, chase a high score in Casual or play Ranked to climb the ladder. Keep your streak going to earn a higher multiplier.

## Inside the arena

![A Casual round with 24 seconds left, a 14-hit streak and a triple multiplier](docs/screenshots/round.webp)

A streak of 14 hits has pushed the multiplier to 3?. The three abilities at the bottom give you a choice. Add two seconds, enlarge the target or hold it still for one second.

| Send a duel | Climb the ladder |
| :--- | :--- |
| ![Nova challenges a player to beat 920 points](docs/screenshots/duels.webp) | ![Vector in fourth place behind Nova, Orbit and Kestrel](docs/screenshots/ladder.webp) |
| Set a score for a friend to beat. They can take their turn when they have time. | Compare your rating with other players or switch to accuracy, best streak or fastest hit. |

<details>
<summary><strong>Getting started</strong> ? See the sign-in screen</summary>

[Play as a guest](https://click-away.vercel.app/guest) to try the game. Sign in to keep your progress across sessions.

![ClickAway arena pass with sign-in, account creation and guest play](docs/screenshots/login.webp)

</details>

## Game modes

| Mode | Progression | Rules |
| --- | --- | --- |
| Practice | None | Untimed drills focused on warmups, accuracy, and personal bests. |
| Casual | Coins and XP | Timed rounds with shrinking targets, combo multipliers, and score pressure. |
| Ranked | Coins, XP, and MMR | Timed competitive rounds that adjust player MMR and rank tiers on the leaderboard. |

## What the app includes

- **Authentication and sessions.** Signup and login use `bcryptjs` password hashing, HTTP-only JWT cookies, and `express-rate-limit`.
- **Armory and buildcraft.** Players configure loadouts, unlock parts, test builds on the range, compare specs, and share blueprint codes at `/armory`.
- **Duels and challenges.** Head-to-head challenge rounds use server-issued round tokens at `/challenges`.
- **Cosmetic shop.** Players unlock and equip button skins, arena themes, and profile avatars at `/shop`.
- **Progression and analytics.** The app tracks profile stats, round history with reaction metrics, achievements, and a backend-driven global leaderboard at `/profile`, `/history`, and `/leaderboard`.

## Architecture

![React 19](https://img.shields.io/badge/React-19.2-149ECA?style=flat-square&logo=react&logoColor=white)
![Vite 7](https://img.shields.io/badge/Vite-7.3-646CFF?style=flat-square&logo=vite&logoColor=white)
![Express 5](https://img.shields.io/badge/Express-5.1-000000?style=flat-square&logo=express&logoColor=white)
![Supabase Postgres](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
![Railway](https://img.shields.io/badge/Deploy-Railway-0B0D0E?style=flat-square&logo=railway&logoColor=white)

```mermaid
flowchart LR
  subgraph Client["React 19 + Vite 7 Frontend (:5173)"]
    Routes["Game, Armory, Duels, Shop, History, Leaderboard, Profile"]
    State["useAuthSession + useAppPlayerState"]
    ApiClient["clickAwayHttpApiClient.js (Axios)"]
  end

  subgraph Server["Express 5 API (:4000)"]
    Auth["JWT Cookie Auth + Rate Limiter"]
    Endpoints["Auth, Progress, Shop, Leaderboard, Duels"]
    Store["playerStateStore.js + playerMysqlDatabase.js"]
  end

  subgraph DB["Supabase PostgreSQL"]
    Pool["pgPool.js + Auto-Migrations (001 through 014)"]
    Tables["Players, Rounds, Loadouts, Ranked State, Cosmetics, Duels"]
  end

  Routes --> State
  State --> ApiClient
  ApiClient --> Auth
  Auth --> Endpoints
  Endpoints --> Store
  Store --> Pool
  Pool --> Tables
```

## Local setup

### Prerequisites

- Node.js and npm
- A Supabase project (`https://supabase.com/dashboard`)

### Install and run

1. Clone the repository and install dependencies.

```bash
git clone https://github.com/QuinOG/ClickAway.git
cd ClickAway
npm install
```

2. Copy `.env.example` to `.env` and fill in `JWT_SECRET` and `SUPABASE_DB_URL`.

```bash
cp .env.example .env
```

3. Start the Express backend and Vite frontend together.

```bash
npm run dev:all
```

Local URLs:

- Frontend: `http://localhost:5173` (Vite proxies `/api` to the backend to keep session cookies same-site)
- Backend health check: `http://localhost:4000/api/health`

> [!NOTE]
> `initializeSchema()` in `server/playerMysqlDatabase.js` creates tables and runs schema migrations automatically on startup when `DB_AUTO_MIGRATE=true`. See [server/data/MIGRATIONS.md](server/data/MIGRATIONS.md) for manual migration details.

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `JWT_SECRET` | Yes | None | Secret used to sign and verify auth tokens. Server exits without it. |
| `SUPABASE_DB_URL` | Yes | None | Postgres connection string from Supabase Project Settings, Database. |
| `PORT` | No | `4000` | Backend HTTP port. |
| `CLIENT_ORIGIN` | No | `http://localhost:5173` | Allowed frontend origin for CORS. |
| `ADMIN_USERNAME` | No | `admin` | Username for the optional seeded admin account. |
| `ADMIN_PASSWORD` | No | Empty | Creates or updates the admin account password on boot when set. |
| `SUPABASE_CA_CERT` | No | Unset | Optional CA certificate PEM for TLS verification (supports literal `\n`). |
| `DB_AUTO_MIGRATE` | No | `true` | Set to `false` when migrations run separately under a restricted DB role. |
| `VITE_API_BASE_URL` | No | Proxy `/api` | Override only when frontend and backend run on different origins. |
| `VITE_SUPABASE_URL` | No | Empty | Optional client-side Supabase URL (not required by the backend). |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | No | Empty | Optional client-side Supabase key (not required by the backend). |

## Scripts

| Command | Action |
| --- | --- |
| `npm run dev:all` | Starts both the Express API and Vite frontend via `concurrently`. |
| `npm run dev` | Starts only the Vite frontend (`:5173`). |
| `npm run server` | Starts only the Express backend (`:4000`). |
| `npm run build` | Builds the production frontend bundle. |
| `npm run preview` | Serves the production frontend build locally. |
| `npm run lint` | Runs ESLint across the repository. |

## Testing

| Command | Suite |
| --- | --- |
| `npm run test:unit` | Runs Node test runner suites (`node --test tests/*.test.js`). |
| `npm run test:ui` | Runs Vitest and React Testing Library tests (`vitest run`). |
| `npm test` | Runs unit and UI tests together. |
| `npm run test:browser` | Runs Playwright end-to-end and accessibility (`@axe-core/playwright`) tests. |
| `npm run test:release` | Runs `lint`, `test`, `test:browser`, and `build` in sequence. |

See [TESTCASES.md](TESTCASES.md) and [SECURITY_IMPLEMENTATION.md](SECURITY_IMPLEMENTATION.md) for test coverage and security notes.

## Deployment

`railway.json` and `nixpacks.toml` configure Railway deployments (`npm run build`, then `node server/index.js`).

<details>
<summary>Project structure</summary>

```text
ClickAway/
├── public/                    Static images, rank emblems, and cosmetic assets
├── server/
│   ├── data/migrations/       14 incremental SQL migrations (001 through 014)
│   ├── db/                    pgPool.js and pgCompat.js Postgres helpers
│   ├── index.js               Express 5 app and API routes
│   ├── playerMysqlDatabase.js Postgres queries and startup schema bootstrap
│   ├── playerStateStore.js    Purchase and equip state logic
│   └── roundToken.js          Server-issued round token validation
├── src/
│   ├── app/                   Session, player state, and sync hooks
│   ├── constants/             Game mode configs and shop catalog
│   ├── features/              armory, buildcraft, game, help, history, shop
│   ├── game/                  Round engine, seeded RNG, and achievements
│   ├── pages/                 11 route-level page components
│   ├── services/              HTTP API client and feedback audio/effects
│   └── styles/                Global, layout, and component CSS
├── tests/                     Unit, UI, and Playwright browser tests
├── railway.json               Railway build and start configuration
└── .env.example               Environment variable template
```

</details>
