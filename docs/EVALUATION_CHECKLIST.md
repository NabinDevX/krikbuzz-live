# Evaluation checklist

## Local verification on 23 December 2026

The test run used isolated PostgreSQL and Redis, two API processes and one worker. All 27 unit tests, 11 integration tests, one API contract test and 40 Playwright tests passed. TypeScript, ESLint, Prettier and all three builds passed.

| Requirement | Evidence |
| --- | --- |
| Auth and roles | Immediate password signup and login, Google credentials signed with local test keys, rejection of mixed credentials, wrong audience, unverified Google email and fan simulation. Mock mail covers both signup OTP flows, password resets, session revocation and password setup for Google users. |
| Live scoring | Engine tests cover legal balls and extras. Storage tests exercise concurrent ticks and migration 8 recovery of historical fours and sixes. |
| Replay and two API instances | 300 of 300 expected messages, zero gaps or duplicates. Maximum local live latency 50.67 ms and replay 10.22 ms. |
| Predictions | Concurrent duplicate rejection, locking on a wide, scoring once and HTTP history spanning multiple pages. Unit tests cover 10/3/0 scoring. |
| Chat and Ask | Isolated integration test exercises mocked moderation, HTTP 422, 429 and 503, score lookup and refusal. |
| AI and summary | Unit tests cover invalid commentary, exact event matching and three distinct highlights. An isolated database test verifies recovery of failed jobs after cooldown. |
| Mobile web | Desktop and mobile Chromium checks cover the scorecard columns, role-specific access messages, recovery links and password reset confirmation. Google browser tests simulate Google Identity Services. |
| PWA | Playwright verified manual reconnect from a saved scorecard with simulated network loss. An earlier 375 px Chromium production preview restored the scorecard after the first online visit and after signed-in offline reload. |
| Wicket alerts | Integration tests cover the subscription API, queueing, mock delivery and unsubscribe cleanup. Desktop and mobile browser tests cover profile opt-in, blocked and unsupported states, replay suppression and failed removal. A production preview in a regular Chromium profile recorded a browser notification for a simulated wicket and handled a locally injected push through the service worker. Delivery through an external push service to a phone remains unverified. |
| Voice | Browser speech recognition implemented. Device microphone check pending. |

A separate local read-only run of `bun run check:live` observed six simulator deliveries across 50 clients with five reconnects. The longest interval was 2,551 ms, maximum scoring-to-receipt delay was 33 ms, arrival spread was 1 ms and reconnect replay took 13 ms. The public origin still needs this check.

The production Compose file passed an earlier configuration check. The local test environment used native PostgreSQL 19 and Redis 7.2 processes. The production images use PostgreSQL 17 and Redis 7. Confirm the image builds, Caddy configuration and startup on the deployment host.

## Live provider evidence from 22 December 2026

`bun run test:ai:live` passed with Gemini using synthetic data for ordinary and abusive chat, top scorer and unsupported intents, one commentary item and three highlight selections. One HTTP 503 was retried successfully. Groq failover was tested with mocks. Google account consent, Brevo delivery and push delivery to a device still require live checks.

## Before submission

- Publish the repository with the root README and ARCHITECTURE files. Confirm public access and creation date.
- Set the deployed origin in the API and Google client settings. Run migrations, seed, and start the API and worker.
- Verify anonymous access to the demo, HTTPS and WebSocket upgrades, signup by both methods, OTP delivery, live AI, device notifications and voice.
- Collect 50-client latency and reconnect evidence on the public link with `bun run check:live https://your-host`. The local load harness writes synthetic deliveries.
- Add the live links and production results to the README. Monitor score progress, queue age, database storage, AI quota and uptime through 31 January 2027.

## Three-line project description

Krikbuzz Live streams a continuous cricket demo with automatic ball-by-ball replay after disconnects.  
Fans predict the next over, follow the leaderboard and chat with AI moderation.  
Ask the Match answers from stored scores, with AI commentary, innings highlights and an offline scorecard.
