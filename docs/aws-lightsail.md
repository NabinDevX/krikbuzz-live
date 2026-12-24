# Deploy Krikbuzz Live on AWS Lightsail

Use one Ubuntu server in Mumbai, an attached static IPv4 address and a hostname you control. GitHub Actions verifies pushes to `main`, publishes commit-tagged GHCR images, and deploys them through a self-hosted runner on Lightsail. After the one-time runner setup, pushes deploy without manually opening an SSH session. No SSH key or production app secrets are stored in GitHub.

The [production Compose file](../compose.production.yml) runs Caddy, the React build, Bun API and WebSocket hub, simulator, AI worker, PostgreSQL, Redis and a one-time release job on this server. Only Caddy publishes ports. This is a single-server demo. A host outage affects the entire app and deployments can briefly interrupt connections.

## 1. Check credits before creating resources

- Sign in to AWS. Check your plan, remaining balance, eligible services and expiration in Billing or AWS Settings. Check that the plan and credits last through **31 January 2027**. New eligible accounts start with $100 and can earn another $100. The Free plan can end when credits run out or at six months, whichever comes first. AWS can then suspend the resources. [Free Tier FAQ](https://aws.amazon.com/free/free-tier-faqs/) and [Lightsail credit eligibility](https://aws.amazon.com/free/compute/lightsail/)
- Choose the general-purpose Linux bundle **with public IPv4** at **$12/month**: 2 vCPUs, 2 GB RAM and 60 GB SSD. It includes 3 TB transfer in most regions; Mumbai receives half, or 1.5 TB. From 24 December through 31 January, budget about **$15.10 for the instance**, before taxes, snapshots or other charges. Check the displayed price and account eligibility before creation. [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/)
- Allow extra for snapshots ($0.05 per GB-month), excess traffic, any domain purchase, taxes and external providers. An attached Lightsail static IPv4 is included. Stopped instances still incur charges. [Lightsail billing](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-frequently-asked-questions-faq-billing-and-account-management.html)
- Create a monthly cost budget with alerts at 50%, 80% and 100%. Exclude credits from the budget calculation if available to track gross spend. Check remaining credits separately. [Budget alerts can lag](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/budgets-managing-costs.html) and do not cap spending.
- PostgreSQL and Redis run on the instance, so keep an eye on available disk space and maintain off-host backups. This plan has limited memory: use it for the demo workload and avoid running unrelated services. GitHub builds the images; Lightsail only pulls and runs them.
- Check [Gemini](https://ai.google.dev/gemini-api/docs/rate-limits) and [Groq](https://console.groq.com/docs/rate-limits) quotas and billing separately. At 2.5 seconds per ball the simulator produces about 34,560 deliveries per day. Even with full five-ball batches this takes about 6,912 commentary requests per day. A worker keeping up in real time may make a request for each delivery. Reserve capacity for retries, summaries, moderation and questions. AWS credits do not cover these external API bills.

## 2. Publish a verified commit

On your development machine, create the empty public GitHub repository and use its actual URL. If you already have Git history or an origin, keep them and skip the corresponding setup commands.

```bash
git init -b main
git check-ignore .env .env.production .github/mcp.json docs/stitch/README.md
git add --all
git diff --cached --name-only
```

Review the staged files and their contents before committing. Include the root Bun lockfile, `.env.example`, migrations, README and ARCHITECTURE. Keep real credentials, private keys, database dumps and Stitch exports out of Git. Ignore rules do not remove tracked files.

```bash
git commit -m "Prepare Krikbuzz Live for the demo"
git remote add origin https://github.com/YOUR-USER/YOUR-REPO.git
git push -u origin main
git rev-parse HEAD
```

Open **GitHub → Actions → Verify**. The [workflow](../.github/workflows/ci.yml) checks formatting, lint, types, unit tests, migrations, integration and contract tests, desktop and mobile Chromium tests, app builds, container builds and Caddy validation. A passing push to `main` then publishes images and deploys that exact commit. Run live load tests separately.

## 3. Create one server and point DNS to it

1. Open **Lightsail → Create instance**. Choose [Mumbai, ap-south-1](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-regions-and-availability-zones-in-amazon-lightsail.html), Linux/Unix, OS only, Ubuntu 24.04 LTS, x86-64 and the $12 bundle above. Save the SSH key securely. Name the server `krikbuzz-live`.
2. Under Networking, [create and attach a static IP](https://docs.aws.amazon.com/lightsail/latest/userguide/lightsail-create-static-ip.html) in the same region. In the [firewall](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-editing-firewall-rules.html), allow public TCP 80 and 443. Restrict SSH 22 to your management IP or use Lightsail browser SSH. Review both IPv4 and IPv6 rules. Keep 4000, 5432 and 6379 private.
3. At your DNS provider, create an A record for a hostname such as `live.example.org` pointing at the static IP. Use DNS-only mode. Remove any stale AAAA record for this hostname. Replace that example everywhere below. You can use an existing domain or a delegated subdomain. A public hostname is needed for this HTTPS and Google sign-in setup.
4. Connect to the server as `ubuntu`. Check that the hostname resolves to the static IP using `getent ahostsv4 live.example.org`. Verify clock synchronization using `timedatectl status`.

## 4. Install Docker on the fresh Ubuntu host

Run the following on the server. If Docker Engine with Compose v2 or later is already installed, skip to the version checks. See [Docker’s Ubuntu instructions](https://docs.docker.com/engine/install/ubuntu/).

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git openssl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable" | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker version
sudo docker compose version
```

## 5. Configure the application

On the server, substitute your public repository URL and the passing commit SHA.

```bash
git clone https://github.com/YOUR-USER/YOUR-REPO.git ~/krikbuzz-live
cd ~/krikbuzz-live
git checkout --detach YOUR_VERIFIED_COMMIT_SHA
umask 077
sh docker/init-stores.sh production
cp -n .env.example .env.production
chmod 600 .env.production
openssl rand -hex 32
nano .env.production
```

Set `JWT_SECRET` to the generated value. The initializer creates random, production-only credentials under `.secrets/krikbuzz-production/`; keep these files private and preserve them with the database volumes. PostgreSQL and Redis run as private services in the production Compose stack, so do not add database URLs or credentials to `.env.production`.

| Setting                                                | Value                                                                                                                                                                                                             |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OWNER_EMAIL                                            | Inbox where you will approve admin requests                                                                                                                                                                       |
| GOOGLE_OAUTH_CLIENT_ID                                 | Web client ID. Add the exact HTTPS origin to [Google authorized JavaScript origins](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid). Ensure intended users are allowed to sign in. |
| BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME   | Transactional email credentials and verified sender                                                                                                                                                               |
| AMP_EMAIL_ENABLED, BREVO_SMTP_HOST, BREVO_SMTP_PORT, BREVO_SMTP_LOGIN, BREVO_SMTP_PASSWORD | Optional Gmail inline owner approvals. Use Brevo SMTP credentials, register the exact sender address with [Google](https://developers.google.com/workspace/gmail/ampemail/register), and set `AMP_EMAIL_ENABLED=true`. Standard HTML review links remain the fallback for other clients. |
| GEMINI_API_KEY, GEMINI_MODEL, GROQ_API_KEY, GROQ_MODEL | Both providers and exact model IDs available to your accounts                                                                                                                                                     |
| VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT     | Optional for background push. Generate keys once on your development machine using the [README](../README.md) and use a contact URI such as `mailto:ops@example.org`.                                             |

Compose supplies production mode, the API port and proxy trust. Leave test settings unset. Only use the production Compose file on this host. Do not upload your development .env or expose resolved Compose configuration in logs.

For Gmail inline approval buttons, verify and authenticate the sender with Brevo, obtain its SMTP login/password (these are separate from the Brevo API key), then register that exact sender address with [Google Dynamic Email](https://developers.google.com/workspace/gmail/ampemail/register). Google requires SPF, DKIM and DMARC alignment and a production sample email for registration. Set `AMP_EMAIL_ENABLED=true` and the SMTP settings in `.env.production`; keep the SMTP password server-side. Until this setup is complete, the normal email buttons continue to open the secure confirmation page. Other email clients always use that fallback.

### Configure automatic deployment once

The workflow builds images on GitHub-hosted runners and deploys from a Lightsail-hosted runner. This avoids opening SSH to GitHub's changing hosted-runner addresses. It also avoids putting the Lightsail SSH private key or app credentials in GitHub.

1. In GitHub, open **Repository → Settings → Actions → Runners → New self-hosted runner**. Choose Linux x64 and follow GitHub's current download instructions on the Lightsail server as user `ubuntu`. During runner configuration, add the label `lightsail-deploy`. The registration token is short-lived; use it only in the setup command and never save it in the repository.
2. Before starting the runner service, grant the `ubuntu` user Docker access and start a fresh login session:

   ```bash
   sudo usermod -aG docker ubuntu
   ```

3. From the runner installation directory, install and start the service using the commands GitHub provides:

   ```bash
   sudo ./svc.sh install ubuntu
   sudo ./svc.sh start
   sudo ./svc.sh status
   ```

4. In GitHub, create the `production` Environment and restrict deployments to `main`. Do not add required reviewers if each passing push should deploy without approval. If GHCR packages are private, grant this repository's Actions workflow access to the packages. The workflow's short-lived `GITHUB_TOKEN` handles image push and pull; no PAT or SSH private key is needed.

The runner uses the server's `$HOME/krikbuzz-live/.env.production` and `.secrets/` files. Keep them on Lightsail. The first passing push to `main` after the runner is online will deploy automatically.

## 6. Verify automatic deployment

For each push to `main`, follow the `Verify`, `publish`, and `deploy` jobs in GitHub Actions. The deployment job pulls images tagged with that commit SHA, runs the database release job, and waits for the API health check. It uses no manual server build, reducing memory pressure on the 2 GB host. The seed preserves the existing demo sequence.

On a separate machine in the checkout with Bun installed, run these public checks.

```bash
bun install --frozen-lockfile
origin=https://krikbuzzlive.nabinbera.in
curl -fsS "$origin/api/health"
curl -fsS "$origin/api/ready"
curl -fsS "$origin/api/matches"
sleep 6
curl -fsS "$origin/api/matches"
bun run check:live "$origin"
```

Look for `ok`, `ready`, an increasing demo sequence and a successful 50-client observer. The observer checks ordering, reconnect replay, HTTP history, timing and the three-second simulator cadence. Run it from a clock-synchronized machine near the intended audience. Never use the write-based `test:load` script on production.

Open `https://krikbuzzlive.nabinbera.in/matches/demo` while signed out. Test Google and password signup, email delivery, approval, predictions, chat rejection, AI answers and refusal, and a phone offline reload. Verify that commentary continues after several hours. Record measured results and public links in README before submitting. Follow the [evaluation checklist](EVALUATION_CHECKLIST.md).

## 7. Keep the submitted URL working

- Set up external monitoring for HTTPS and sequence progress. A healthy API can coexist with a stopped worker. Review worker errors, AI quotas, AWS credit balance, memory with `free -h` and disk with `df -h` daily. Enable [automatic snapshots](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-configuring-automatic-snapshots.html) and keep encrypted PostgreSQL backups off the server.
- Before each update, record `git rev-parse HEAD` and the current demo sequence. Make a logical PostgreSQL backup and periodically test restoring it to an isolated database. Lightsail snapshots include the bundled stores but are not a substitute for off-host backups.

```bash
umask 077
sudo docker exec krikbuzz-production-postgres-1 pg_dump -U krikbuzz -Fc krikbuzz > "$HOME/krikbuzz-$(date -u +%Y%m%d-%H%M%S).dump"
```

- Every passing push to `main` is deployed by the workflow. Check its `deploy` job and repeat the public checks from step 6. If the release fails, inspect the job logs and redeploy a previous SHA only if the schema is compatible. Preserve the latest delivery history. Never use `down -v` or reset the sequence.
- Keep the `production` Environment restricted to `main`; the self-hosted runner must only be selected by the guarded deployment job, never by pull-request jobs.
- After the required uptime period, retain the data you need before deleting any unused resources. Check for unattached IPs, snapshots, disks and DNS charges.

## If something fails

| Symptom                                   | First check                                                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Certificate or HTTPS failure              | Resolve the A and AAAA records, confirm 80 and 443 are reachable and inspect web logs.                            |
| API unhealthy or frontend unavailable     | Check release exit status, database password, required provider settings and API logs.                            |
| Score frozen while health passes          | Check the worker process, worker logs, Redis and the demo sequence.                                               |
| WebSockets reconnect repeatedly           | Open `https://krikbuzzlive.nabinbera.in` and ensure `/ws` upgrades and the `since` query parameter reach the API. |
| AI commentary missing or chat returns 503 | Check the configured models, credentials, remaining quota and failed jobs.                                        |
| Deployment failed                         | Check the `publish` and `deploy` job logs, runner status, GHCR package access, memory and disk space.             |

## Optional CloudFront and Lambda decisions

The application already serves assets and HTTPS from Caddy. The simulator runs continuously and the Bun API owns long-lived sockets. [Lambda invocations have a time limit](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html). Moving the simulator and hub there would require a different design for scheduling, connection state and fan-out. Leave them on the VM.

If measurements later justify CloudFront, test it on a separate hostname first. The following is a design checklist. The current deployment is configured for direct access to Caddy.

1. Choose a plan that supports the behaviors you need. The [CloudFront pricing table](https://aws.amazon.com/cloudfront/pricing/) lists limitations on custom caching rules on the $0 flat-rate plan.
2. Use an [HTTPS origin with a valid certificate](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-https-cloudfront-to-custom-origin.html). Give the origin its own DNS name and configure both the API origin in `packages/env/src/index.ts` and Caddy's site address in `docker/Caddyfile` for that hostname. Register the public viewer URL with Google. This requires a code/configuration change and image rebuild.
3. Cache only versioned /assets/* files. Disable caching on the default behavior, /api/* and /ws. Forward all API methods including POST, DELETE and OPTIONS, Authorization, Origin, request bodies and query strings. Use [CachingDisabled](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html) where supported. Keep /sw.js and the HTML shell fresh.
4. Follow [CloudFront WebSocket forwarding](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/distribution-working-with.websockets.html). Preserve Origin, WebSocket handshake headers, matchId, since and notifyReady. Match the forwarded Host to the origin certificate.
5. Protect the origin against direct access while preserving certificate renewal. Configure [Caddy trusted proxies](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) using verified CloudFront origin sources and pass a validated client IP to the API. Otherwise users may share a rate limit. Retest login, rate limiting, authorized requests, service worker updates and the 50-client observer through the viewer URL.
