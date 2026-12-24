# Krikbuzz Live

Krikbuzz Live is a Bun workspace monorepo for a real-time simulated cricket match with a Stitch-designed React/Vite frontend, Express API + WebSocket replay server, PostgreSQL transactional scoring, Redis pub/sub, and grounded AI worker.

For production, use the [single-server deployment guide](docs/deployment.md) and [Compose stack](compose.production.yml). Run `bun run check:live https://your-host` from a second machine after deployment. The observer uses public requests only.

After the one-time Lightsail runner setup in the [deployment guide](docs/aws-lightsail.md), passing pushes to `main` publish commit-tagged GHCR images and deploy automatically.

Open [the local demo](http://localhost:5173/matches/demo) to watch Coastal XI play Hill XI. A new ball arrives about every 2.5 seconds. Sign in with Google or email to chat and predict the next over. Exact predictions earn 10 points and adjacent buckets earn 3. Ask who leads the scoring, or use the microphone in a supported browser.

[Architecture](ARCHITECTURE.md) · [API contract](docs/api.md) · [Deployment](docs/deployment.md) · [AWS Lightsail walkthrough](docs/aws-lightsail.md) · [AI guardrails](docs/ai-guardrails.md)

## Applications

- `apps/web`: React 19 + Vite + Tailwind v4 frontend (PWA offline scorecard, wicket push alerts, Voice Ask the Match).
- `apps/api`: Express 5 REST API and WebSocket replay server.
- `apps/worker`: Match simulator, outbox publisher, and grounded AI annotation worker.

## Source organization

| Directory                 | Contents                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| `apps/web/src/app`        | Routing, role layouts, session restoration and pages grouped under `account`, `admin` and `fan` |
| `apps/web/src/components` | Match panels in `matches` and shared controls in `ui`                                           |
| `apps/web/src/hooks`      | Live feed, offline replay and wicket alerts                                                     |
| `apps/web/src/lib`        | API client and models, authentication state and formatting utilities                            |
| `apps/api/src`            | Server entry point, runtime and WebSocket hub alongside `routes`, `controllers` and `services`  |
| `apps/worker/src`         | Simulator, event publishing, annotation recovery and push delivery                              |
| `packages`                | Browser-safe contracts, scoring engine, database, AI, Redis, logging and shared configuration   |
| `tests`                   | Unit, integration, contract, load and browser suites                                            |

The private Stitch export stays local in `docs/stitch/`. Nine HTML/PNG pairs were retrieved from project `15545116063152157775` on 21 December 2026. The original reference `6725034596751816565` remains in the local manifest. The build requires neither project.

## Local setup

```bash
bun install --frozen-lockfile
cp -n .env.example .env
```

Use Bun 1.4.5 and Docker Compose. The local PostgreSQL and Redis containers use no passwords and publish ports only on loopback; no database settings are needed in `.env`. Generate a separate JWT secret of at least 32 bytes. The API listens on port 4000 by default. Configure Google, Brevo and both AI provider accounts as described below to use the corresponding features.

```bash
docker compose -f compose.local.yml up -d --wait
bun run db:migrate
bun run db:seed
bun run dev
```

The frontend runs on `http://localhost:5173` and proxies `/api` and `/ws` to the API at `http://localhost:4000`. In production, Caddy serves the configured domain and forwards `/api/*` and WebSocket upgrades on `/ws` to the API server.

## Canonical environment

Use [`.env.example`](.env.example) as the single template. Copy it to `.env` locally
or `.env.production` on the deployment host and keep both private. Replace the
placeholder app/provider settings; database connection URLs are not environment
variables. The [local Compose file](compose.local.yml) runs PostgreSQL and Redis
without authentication, bound to loopback ports 55432 and 56379. The
[production Compose file](compose.production.yml) runs the stores privately and
mounts generated credentials from `.secrets/krikbuzz-production/`. Initialize
those files on the deployment host with `sh docker/init-stores.sh production`;
do not place database credentials in source files or `.env`.

The [production stack](compose.production.yml) runs the release job, API, worker
and HTTPS frontend. The [local stack](compose.local.yml) runs development
dependencies while Bun runs the apps. Check the
[always-on usage estimates](docs/deployment.md#keep-it-running) before choosing
a plan.

- Runtime: `NODE_ENV`
- API/simulator: API port `4000` and local web origin `http://localhost:5173` are fixed in code. The production origin is `https://krikbuzzlive.nabinbera.in`, configured in the API and Caddy. The simulator runs at 2,500 ms. Isolated tests can set `SIMULATOR_ENABLED=false` with `KRIKBUZZ_TEST=1`.
- Authentication/admin: `JWT_SECRET`, `OWNER_EMAIL`
- Brevo: `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`. Optional Gmail inline owner approvals also use `AMP_EMAIL_ENABLED` and the Brevo SMTP settings.
- Google Identity Services uses `GOOGLE_OAUTH_CLIENT_ID` for a Web application. Add `http://localhost:5173` and your deployed HTTPS origin to the authorized JavaScript origins. The browser retrieves the public ID from `/api/auth/google/config`. This flow uses ID tokens and requires no client secret. [Google setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)
- AI uses `GEMINI_MODEL`, `GEMINI_API_KEY`, `GROQ_MODEL` and `GROQ_API_KEY`. Set all four on the API and worker.
- Fans can turn on **Profile → Notifications → Wicket alerts** for the live demo, then allow notifications in the browser. The match bell controls the same preference on this browser. Without background push, the live score on Home or the match page can alert fans to new wickets. Replayed balls stay silent.
- To enable background delivery, serve the production build over HTTPS and generate one stable key pair with `bun apps/worker/node_modules/web-push/src/cli.js generate-vapid-keys`. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and a contact URI such as `VAPID_SUBJECT=mailto:ops@example.org` in the server’s `.env.production`. Compose shares these settings with the API and worker. Keep the private key out of the frontend and Git. Fans who already use open-page alerts can switch them off and on again to register for background delivery.

Do not commit `.env` or `.github/mcp.json`. PostgreSQL, Redis, and provider credentials must remain server-side.

Gemini is the primary AI provider and Groq is the fallback by default. AI calls
use server-side credentials, Redis provider-specific rate limits, bounded
retries/timeouts, and circuit breakers. Commentary jobs are persisted in
PostgreSQL and signaled through Redis Streams; generation failures are retried
without publishing deterministic content as AI commentary. The worker simulator
and WebSocket outbox publisher run independently of model calls.

## Fan authentication

Both `POST /api/auth/signup` and `POST /api/auth/login` accept Google credentials. Password signup also takes a name. Both methods issue `{token,user}` immediately and the API assigns the role. Fans can verify their email from their profile. Administrator access requires email verification and owner approval. Email users can reset a password with a one-time code. Google users can add a password from their signed-in account after email verification. Password updates invalidate existing sessions.

```json
{ "name": "Asha", "email": "asha@example.com", "password": "example-password" }
```

```json
{ "provider": "google", "credential": "<Google ID token>" }
```

## Verification

```bash
bun run format:check
bun run typecheck
bun run lint
bun run test
bun run build
```

Use the isolated Compose project for integration tests; its PostgreSQL volume is separate from local development. Stop the local stack first because both configurations use the same loopback ports. Set `JWT_SECRET`, `KRIKBUZZ_TEST=1` and `SIMULATOR_ENABLED=false` for each test process; database and Redis credentials are not required. Run migrations and seed first. Start two APIs on ports 4000 and 4001 and a worker with that environment. The load script writes six deliveries. Use it exclusively on the isolated database.

```bash
bun run docker:test
JWT_SECRET="$(openssl rand -hex 32)" bun run db:migrate
JWT_SECRET="$(openssl rand -hex 32)" bun run db:seed
KRIKBUZZ_TEST=1 JWT_SECRET="$(openssl rand -hex 32)" bun run test:integration
KRIKBUZZ_TEST=1 JWT_SECRET="$(openssl rand -hex 32)" bun run test:contract
KRIKBUZZ_TEST=1 JWT_SECRET="$(openssl rand -hex 32)" TEST_WS_URLS=ws://127.0.0.1:4000/ws,ws://127.0.0.1:4001/ws bun run test:load
```

Install Chromium with `bunx playwright install chromium`. With the test API on port 4000 and `bun run --cwd apps/web dev` on port 5173, run `bun run test:e2e --workers=2`. GitHub Actions runs the desktop and mobile browser tests on pushes and pull requests. A separate `bun run test:ai:live` probe uses provider quota and requires working credentials and Redis.

### Local results

The [load test](tests/load/replay.ts) distributed 50 clients across two API instances for six balls. Five clients disconnected after the third ball and reconnected after the sixth using their saved sequence. The test measured live latency from PostgreSQL commit to client receipt on the same host. A separate monotonic timer measured replay.

| Metric                             | Local result |
| ---------------------------------- | -----------: |
| Messages received                  |    300 / 300 |
| Missing, duplicate or out of order |            0 |
| Live samples                       |          285 |
| Mean live latency                  |     42.99 ms |
| Maximum live latency               |     50.67 ms |
| Five-client reconnect replay       |     10.22 ms |

A live Gemini smoke test passed for moderation, question classification, commentary and selecting three highlights. One transient HTTP 503 recovered on retry. The Groq failover tests used mocks.

The local production build restored the saved scorecard on first offline reload as a guest and as a signed-in fan. Browser tests simulate Google's client and integration tests use locally signed ID tokens. Public deployment and device-level provider checks are tracked in the [evaluation checklist](docs/EVALUATION_CHECKLIST.md).

## Documentation

- [Browser routes and API integration](docs/api.md#browser-routes)
- [Database migrations and scoring rules](docs/database.md)
- [Submission and live test checklist](docs/EVALUATION_CHECKLIST.md)
