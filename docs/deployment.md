# Deploy Krikbuzz Live

For AWS Free Tier credits, follow the [Lightsail walkthrough](aws-lightsail.md) for pricing, GitHub Actions, server setup, public verification and recovery.

## Recommended setup for the submission

Use one always-on Linux server near the evaluation audience in India. The $12 Lightsail bundle provides 2 vCPUs, 2 GB RAM and 60 GB SSD; treat it as a demo-sized host and monitor memory and disk. GitHub Actions builds images and the host pulls and runs them. Keep the host and DNS paid through 31 January 2027. The server is a single point of failure. For higher availability, run API replicas behind a WebSocket-aware load balancer and keep a dedicated worker running.

The [production stack](../compose.production.yml) runs the built React app on Caddy, a Bun API, a worker, PostgreSQL, Redis and a one-time release job on the same host. Only Caddy publishes ports. The browser uses the same origin for the UI, REST and WebSockets. Caddy handles [HTTPS](https://caddyserver.com/docs/automatic-https) and [WebSocket upgrades](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy). The API trusts exactly one proxy hop here. Keep port 4000 private. If adding another proxy, revisit the trusted proxy configuration and client IP rate limits.

## First release

1. Create the GitHub repository and push the reviewed code. Verify that `.env`, `.env.production`, `.github/mcp.json` and `docs/stitch/` are absent. Include only the shared `.env.example` template in Git. The [Lightsail guide](aws-lightsail.md) configures the one-time self-hosted runner needed for automatic deployment.
2. Install Docker Engine, the Compose plugin and Git on the host. Point the domain's A record at the server. Add an AAAA record only if IPv6 reaches it. Allow inbound TCP 80 and 443 and restrict SSH to your management network. Set the clock to synchronize automatically.
3. Clone the repository and run the following from its root. Create the production database and Redis secret files **on the host**. Generate a random JWT secret. Keep a secure copy outside the server.

```bash
umask 077
sh docker/init-stores.sh production
cp -n .env.example .env.production
openssl rand -hex 32
```

4. Edit the private `.env.production` copy of the [shared template](../.env.example). The public origin is hardcoded as `https://krikbuzzlive.nabinbera.in` in the API and [Caddyfile](../docker/Caddyfile); point that domain's DNS A record to the Lightsail static IP and register the same HTTPS origin in Google Identity Services. Configure a verified Brevo sender and an owner inbox you can access. Configure both AI keys and model IDs. Set all three VAPID values to enable background push. Key generation is in the [README](../README.md). Use the generated value for `JWT_SECRET`. Compose sets production mode and proxy trust; the API listens on its fixed internal port. Leave test settings unset. Production PostgreSQL and Redis connection details are supplied through the generated Compose secret files, not environment variables. Keep those files private and preserve them when reusing existing data volumes.
5. Configure the self-hosted Lightsail runner as described in the [automatic deployment guide](aws-lightsail.md#configure-automatic-deployment-once). Once the runner is online, every passing push to `main` publishes commit-tagged images and deploys that SHA. The release job applies migrations and seeds the demo without resetting its sequence. For an existing database, review the [boundary count backfill](database.md) and back up the ledger before upgrading. The API waits for the release job and Redis; the web service waits for API readiness. If a deployment fails, inspect the GitHub Actions job logs and preserve the data volumes.

## Verify on the public origin

From another machine with this repository and a frozen Bun install, substitute your actual origin.

```bash
origin=https://live.yourdomain.com
curl -fsS "$origin/api/health"
curl -fsS "$origin/api/ready"
bun run check:live "$origin"
```

The first endpoint tests process liveness. The second checks Redis and the seeded database. Neither proves the simulator is advancing. The [observer](../tests/load/observe.ts) follows six live deliveries on 50 sockets, disconnects five clients after delivery three, reconnects them and checks HTTP replay. It requires 285 live samples plus ordered recovery for the five returning clients. It also checks the maximum gap between scoring timestamps against the three-second cadence. It fails for missing events, gaps, duplicates, timeouts or observed delays of one second or more. `maxDelayMs` measures database scoring time to receipt and requires synchronized clocks. `maxSpreadMs` measures the arrival spread on one observing machine. The [local load test](../tests/load/replay.ts) writes to the database and must only run against an isolated test stack.

- Open `/matches/demo` in an incognito window. Check that a new ball appears at least every three seconds. Interrupt the network, reconnect and compare delivery numbers with the HTTP history.
- Try password signup, login, password recovery and Google sign-in with real accounts. Check Brevo delivery and owner approval using a separate address. Confirm a fan receives 403 on simulation.
- Predict before the next over and verify scoring and leaderboard changes. Check chat on two devices, rejected abuse, AI commentary, the three highlights and a grounded answer and refusal.
- On a phone, test voice input, reload the saved scorecard offline and confirm a background wicket notification after granting permission.
- Add the actual HTTPS demo and public GitHub links near the top of README.md. Record the test date, environment and measured public results separately from local results. Open both links while signed out before submitting.

## Keep it running

Monitor HTTPS, `/api/ready`, the demo sequence and worker logs. Alert on stale scores, failed AI jobs, growing queue age, expiring provider quota or low disk space. At 2.5 seconds per delivery, plan for approximately 34,560 deliveries per day plus AI and event records. Keep the full ledger. Check growth daily and expand storage before it fills.

**Plan for continuous usage.** PostgreSQL and Redis use the Lightsail instance's 60 GB disk and 2 GB memory. At the configured pace, the worker creates about 34,560 deliveries per day plus AI annotations. Monitor database growth and memory, retain off-host backups and upgrade the instance if resource pressure or latency rises. Gemini, Groq and email-provider usage may incur separate charges.

Use encrypted off-host backups and test a restore to an isolated database. This command produces a local archive to transfer to backup storage. Store it outside the repository.

```bash
umask 077
sudo docker exec krikbuzz-production-postgres-1 pg_dump -U krikbuzz -Fc krikbuzz > "$HOME/krikbuzz-$(date -u +%Y%m%d-%H%M%S).dump"
```

Before updating, record the running commit and make a fresh backup. Push a reviewed commit to `main`; after CI passes, the workflow deploys that exact SHA. Verify that the sequence advanced from its previous value. If an application release fails, redeploy the last working commit only after checking migration compatibility. Use a forward migration for incompatible schema changes. Never run `down -v` on production or restore an older ledger over newer deliveries.
