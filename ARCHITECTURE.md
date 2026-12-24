# Krikbuzz Live architecture

The browser follows a continuous simulated match at `/matches/demo`. A Bun worker schedules a delivery every 2.5 seconds. Both the simulator and the admin endpoint call the same scoring transaction. PostgreSQL holds the ordered history, and Redis distributes committed events to every API instance.

## Source organization

The API starts in `apps/api/src/index.ts`. It loads server dependencies from `runtime.ts` and attaches the WebSocket hub from `socket.ts`. The `routes` directory maps endpoints to HTTP handlers in `controllers`. The `services` directory contains authentication, rate limiting, email, Google sign-in and match answers.

The web entry point `apps/web/src/main.tsx` imports `global.css` and mounts the providers and router. Under `apps/web/src/app`, role layouts and session restoration wrap the account, admin and fan pages. Match panels share `components/matches` and reusable controls live in `components/ui`. The feed and wicket alert hooks in `hooks` use the client and data models in `lib/api`. Session state lives in `lib/auth` and formatting helpers in `lib/utils`.

```mermaid
flowchart LR
 Web -->|REST and WS| API
 API --> PostgreSQL
 Worker -->|score transaction and AI jobs| PostgreSQL
 Worker -->|publish committed outbox| Redis
 Redis -->|match events| API
 Worker -->|Wickets| Push[Browser push service]
 API -->|Verify ID token| Google[Google signing keys]
 Worker --> AI["AI Provider (Gemini / Groq)"]
 API --> AI
```

## Scoring and predictions

The API scales independently of the worker. A match row lock serializes delivery commits with prediction submissions. Every worker checks the persisted last tick under this lock. Commit atomically changes the score, ledger, prediction outcomes, outbox and AI queue. A unique points record belongs to one prediction. Publication failures roll back outbox deletion. Consumers can receive duplicate publishes.

## Reconnect and replay

A new browser fetches the current sequence to start with up to 50 recent balls. On reconnect it sends the last accepted sequence. The browser ignores duplicates, closes on a gap and saves the last 50 delivery snapshots for offline use. An explicit `since=0` request still reads the entire ledger.

The replay implementation coalesces pending ball notifications into a dirty flag during a PostgreSQL catch-up query. It reads 128 events at a time and advances the cursor after each send. A subsequent query drains concurrent commits. JavaScript runs the final transition back to live delivery synchronously. A Redis resubscription and periodic heartbeat both trigger reconciliation. Memory stays bounded by a database batch and a per-socket outgoing buffer. Slow consumers reconnect.

## Authentication and trust

Email registration creates a fan immediately with an Argon2id password hash. Email verification is optional for fans. The OTP-first API remains available by explicit request. Admin requests require OTP and an owner decision. The Google button sends an ID token to signup or login. The API checks the signature against Google's signing keys and validates the issuer, audience, subject, expiration and verified email. The unique subject identifies a Google account. A duplicate email on a different identity results in a conflict.

The API issues a 24-hour JWT containing the user ID and account version. Every protected request checks that version and reads the role from the database. Password updates increment the version atomically, revoking all previous sessions. A separate Redis OTP namespace binds resets to the account and version. Google-only identities also require an authenticated session to add a password. The browser can receive the public Google client ID and public VAPID application key. Private keys, provider secrets and storage credentials stay on the server.

## AI and notifications

The worker dispatches PostgreSQL jobs through a Redis Streams consumer group. It leases jobs before calling the provider and writes each annotation and outbox record atomically. Commentary jobs use committed ball fields. At innings end the model ranks factual highlights computed from the scorecard and over totals. Ask uses a typed intent and reads the requested statistic in a repeatable-read transaction. Moderation validates the decision before a chat insert. [AI guardrails](docs/ai-guardrails.md)

A wicket adds a notification for each subscribed endpoint in the scoring transaction. A separate loop leases notifications, sends encrypted Web Push messages, and removes expired subscriptions. The service worker caches the production shell and displays notifications. On an offline reload, a saved session can view the cached scorecard while protected routes still require a successful session check.

## Deployment

The production [Compose configuration](compose.production.yml) places Caddy in front of the static web build and private API. Both the API and worker depend on a successful release job that migrates PostgreSQL and seeds the demo. The API checks both stores at `/api/ready`. The [read-only observer](tests/load/observe.ts) separately checks simulator progress, WebSocket delivery and HTTP replay. The web, API and worker share one host. With no Compose profiles, the release job, API and worker use Neon, and only the API and worker receive the Upstash TCP URL. The optional `bundled-db` and `bundled-redis` profiles run the respective stores on the host. Keep independent database backups.

## Scaling the hub

At 100,000 fans the first bottleneck depends on hardware and traffic. Each peer currently reconciles every 15 seconds, or roughly 6,667 history queries per second at that scale. Client refreshes and per-prediction writes at over boundaries add load. Measure memory per socket, outbound bandwidth and event loop lag first. Reconnect bursts amplify database reads. Use multiple long-lived API instances behind WebSocket-aware load balancers, keep randomized client retries, and share cached replay pages across peers. Measure Redis subscriber bandwidth before regional fan-out. AI provider quotas affect job lag independently of delivery commits. The measured benchmark in the README used 50 local clients.
