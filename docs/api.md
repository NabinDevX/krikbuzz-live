# HTTP and WebSocket API

The browser uses same-origin `/api` requests and `/ws` WebSocket connections.
In development, Vite proxies both paths to `http://localhost:4000`. In
production, Caddy proxies `/api` and `/ws` to the API service and allows
WebSocket upgrades.

All JSON errors use `{ "error": "..." }`. Protected endpoints require
`Authorization: Bearer <token>`. Public user objects contain `id`, `name`, and
`role`; never send password hashes or provider credentials to the browser.

## Health and authentication

| Method | Path                              | Request                                                                       | Result                                                                                           |
| ------ | --------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| GET    | `/api/health`                     | —                                                                             | `{ "status": "ok" }`                                                                             |
| GET    | `/api/ready`                      | Public                                                                        | 200 when Redis responds and PostgreSQL contains the demo, otherwise 503                          |
| POST   | `/api/auth/password/request`      | `{"email"}`                                                                   | 202 with a generic response. Include a bearer token when adding a password to a Google account.  |
| POST   | `/api/auth/password/reset`        | `{"email","otp","password"}`                                                  | 204, requires the matching session for Google-only accounts                                      |
| POST   | `/api/auth/password/change`       | Bearer token and `{"currentPassword","password"}`                             | 204                                                                                              |
| GET    | `/api/auth/google/config`         | Public                                                                        | `{ "clientId": string or null }`                                                                 |
| POST   | `/api/auth/signup`                | `{ "email", "password", "name" }` or `{ "provider": "google", "credential" }` | `200 { "token", "user" }`                                                                        |
| POST   | `/api/auth/signup`                | `{ "email", "password", "name", "verification": "otp" }`                      | `202 { "status": "otp_required", "expiresInSeconds": 300 }`                                      |
| POST   | `/api/auth/signup/verify`         | `{ "email", "otp" }`                                                          | `{ "token", "user" }`                                                                            |
| POST   | `/api/auth/signup/resend`         | `{ "email" }`                                                                 | `{ "status": "sent", "expiresInSeconds": 300 }`                                                  |
| POST   | `/api/auth/login`                 | `{ "email", "password" }` or `{ "provider": "google", "credential" }`         | `200 { "token", "user" }`                                                                        |
| POST   | `/api/auth/admin/request`         | `{ "email", "password", "name" }`                                             | `202 { "status": "otp_required", "expiresInSeconds": 300 }`                                      |
| POST   | `/api/auth/admin/request/verify`  | `{ "email", "otp" }`                                                          | `202 { "status": "pending_owner_approval" }`                                                     |
| POST   | `/api/auth/admin/request/resend`  | `{ "email" }`                                                                 | `{ "status": "sent", "expiresInSeconds": 300 }`                                                  |
| GET    | `/api/auth/admin/decision/:token` | —                                                                             | `{ "status": "pending", "name", "email" }`                                                       |
| POST   | `/api/auth/admin/decision/:token` | `{ "decision": "accept" \| "reject", "confirmed": true }`                     | `{ "status": "approved" \| "rejected" }`                                                         |
| GET    | `/api/me`                         | Bearer token                                                                  | `{ "user", "predictions", "emailVerified", "hasPassword" }`                                      |
| GET    | `/api/admin/ai-usage`             | Admin Bearer token                                                            | `{ "scope": "api-process", "resetOnRestart": true, "requestsPerMinute": ..., "providers": ... }` |

When Gmail AMP approval email is enabled, its buttons submit the same
`decision` and `confirmed` values to the POST decision route as a
URL-encoded form. Standard API clients continue to send JSON. Both paths use
the same expiring, one-use token; the non-AMP email links open a page that asks
for an explicit confirmation.

### Choosing a sign-in method

Use JSON with exactly one credential type. The server assigns the role. Both fan signup methods return a 24-hour bearer token. Password signup requires at least eight characters. Email verification is optional for fans.

- Send the Google Identity Services ID token in `credential`. The `provider` field is optional. Both routes sign in the verified Google subject and create a fan on first use. A conflicting email on another account returns 409. Invalid credentials return 401 and mixed credentials return 400.
- To verify after signup, send the fan bearer token to both `/api/auth/signup/resend` and `/api/auth/signup/verify`. Use the registered email. The profile page implements this flow.
- For the original OTP-first flow, include `"verification":"otp"` at signup. Resend and verify without a bearer token. Existing pending codes continue to use the same verification endpoint. Codes expire in five minutes with a 60-second resend cooldown.
- An administrator needs email verification and explicit owner approval. Google sign-in creates fan accounts only. Recovery codes expire after five minutes. Password changes revoke existing sessions and require a new login. Administrator passwords require 12 characters.

## Matches

Every `:id` route returns `404` for an unknown match.

| Method | Path                              | Request / access                                                 | Result                                                                                                  |
| ------ | --------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| GET    | `/api/matches`                    | Public                                                           | `{ "matches": [...] }`; includes current state and `simulated`                                          |
| GET    | `/api/matches/:id/balls?since=42` | Public; `since` defaults to `0`                                  | `{ "balls": [...] }`, sequence ascending and strictly greater than `since`                              |
| GET    | `/api/matches/:id/commentary`     | Public                                                           | `{ "annotations": [...] }`, newest 30 first; generated items include provider `source`                  |
| GET    | `/api/matches/:id/leaderboard`    | Public                                                           | `{ "leaderboard": [...] }` with `rank`, `name`, `points`, `total`, `correct`, and percentage `accuracy` |
| GET    | `/api/matches/:id/chat`           | Public                                                           | `{ "messages": [...] }`, newest 100 first                                                               |
| POST   | `/api/matches/:id/predictions`    | Bearer token; `{ "innings", "over", "bucket" }`                  | `201` with the accepted prediction; `bucket` is `0-5`, `6-10`, or `11+`                                 |
| POST   | `/api/matches/:id/chat`           | Bearer token; `{ "text" }`                                       | `201` with the committed chat event                                                                     |
| POST   | `/api/matches/:id/ask`            | Public; `{ "question" }`                                         | `{ "answer", "provider", "seq" }`, grounded in the database snapshot and delivery history               |
| POST   | `/api/matches/:id/simulate`       | Admin Bearer token; optional `{ "outcome" }` (defaults to `dot`) | The committed delivery event                                                                            |

## Wicket alerts

On the fan profile, **Notifications → Wicket alerts** controls the `demo` match. The match page uses the same per-browser preference. The browser only asks for notification permission when the user opts in. Turning off alerts removes that match's subscription without changing site permissions or subscriptions for other matches.

`GET /api/push/config` returns `{ "publicKey": string or null }`. With browser permission, send the JSON representation of a PushSubscription to `POST /api/matches/:id/push` to enable alerts and `DELETE /api/matches/:id/push` to disable that match. Both return 204. The body contains an HTTPS `endpoint` and `keys` with `auth` and `p256dh`. Treat subscription data as private. A missing server configuration returns 503 on subscribe. Delivery runs asynchronously after the wicket commits.

## WebSocket

Connect to `/ws?matchId=demo&since=42`. `since` defaults to `0`. The service
replays ordered delivery events after that sequence, then streams new events.
Only `type: "ball"` events advance the delivery cursor; auxiliary events retain
their own event types. A sequence gap closes the connection so the client can
reconnect and replay from its last accepted cursor.

Clients may add `notifyReady=1` to receive a single `{"type":"caught_up","seq":42}` marker after replay. The web app uses it to suppress old wicket alerts. New ball events include `scoredAt`, a UTC timestamp from the database when scoring started. Earlier records retain their original shape.

## AI provider behavior

Gemini is configured as the primary provider and Groq as fallback by default.
Provider calls use Redis-backed, provider-specific request limits, bounded
timeouts, exponential backoff with jitter, and per-process circuit breakers.
Failover is attempted for timeouts, provider rate limits, network unavailability,
5xx responses, and provider-specific request rejections such as invalid
credentials or unavailable models. If every configured provider fails, the API
returns an unavailable response; check API logs and the admin usage endpoint for
per-provider failure counts.
Commentary jobs are durable in PostgreSQL and notified/recovered through Redis
Streams. One committed ball gets one shared AI commentary annotation; provider
failure retries the job and never substitutes deterministic text. Chat
moderation fails closed if both providers are unavailable.

`GET /api/admin/ai-usage` exposes API-process request, token, retry, failure,
and rate-limit counters to admins. These counters reset on API restart; worker
counters are emitted in structured worker logs and reset on worker restart.
Provider keys remain server-side and are never included in the usage response.

## Browser routes

The [React router](../apps/web/src/app/App.tsx) defines the page paths. Saved sessions use `GET /api/me` to restore the server-assigned role before protected navigation appears.

| Page                                                                       | Integration                                                                                                                                                |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                                        | Public landing page                                                                                                                                        |
| `/signup`, `/login`                                                        | Email or Google credentials through the [authentication endpoints](#health-and-authentication)                                                             |
| `/fan/`                                                                    | Match list, featured leaderboard and live WebSocket feed                                                                                                   |
| `/matches/:id`                                                             | Public match centre with [delivery replay](#websocket) and [wicket alerts](#wicket-alerts)                                                                 |
| `/matches/:id/:tab`                                                        | `scorecard`, `commentary`, `predictions`, `leaderboard`, `chat` and `ask` use the [match endpoints](#matches)                                              |
| `/account`                                                                 | Canonical account page with session details, prediction history and optional fan email verification                                                        |
| `/admin`                                                                   | Approved administrator console with match simulation and AI usage                                                                                          |
| `/unauthorized`                                                            | Signed-in users who open a page restricted to the other role see a link back to their own dashboard. Signed-out visitors to protected pages go to sign-in. |
| `/admin/request`, `/admin/decision/:token`                                 | Administrator email verification and owner decision                                                                                                        |
| `/forgot-password`, `/reset-password`, `/change-password`, `/set-password` | Email recovery and reset, authenticated password change and Google account password setup                                                                  |
