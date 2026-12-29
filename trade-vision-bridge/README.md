# Luvora Data Bridge v1

Read-only, demo-only market-data bridge for Luvora Trade Vision.

## What it does
- Connects to a Pocket Option **demo** session through BinaryOptionsToolsV2.
- Rejects an SSID unless it contains the full auth envelope with `isDemo: 1`.
- Checks the upstream client also reports demo mode before accepting the connection.
- Exposes only health, connect, status, heartbeat, historical candles, live candle stream, and disconnect endpoints.
- Keeps the SSID only in process memory. It is never returned to the browser or written to logs.
- Exposes no balance, buy, sell, order, or trade endpoint.

## Important
- BinaryOptionsToolsV2 is an unofficial third-party integration. It may stop working if Pocket Option changes its private protocol, and using unofficial integrations may conflict with platform terms. Check the platform's current rules before connecting.
- The upstream Node binding is built from source and requires Rust/Cargo.
- The upstream repository's license describes personal, non-commercial use; obtain written permission before commercial use.
- Demo-only checks reduce risk but do not guarantee platform behaviour. Never provide a live-account SSID.
- The free Render instance can sleep after 15 minutes without inbound traffic and can restart. Reconnect after sleep/redeploy; it is for testing, not always-on use.

## Deploy on Render from iPhone
1. Push this folder to a GitHub branch.
2. In Render, choose **New + → Web Service**, then connect the Luvora GitHub repository.
3. Select branch `feature/luvora-trade-vision-data-bridge`.
4. Set **Root Directory** to `trade-vision-bridge`.
5. Choose **Docker** runtime and the **Free** instance.
6. Add environment variable `AUTH_TOKEN` with a randomly generated secret of at least 32 characters. Do not put it in GitHub or in the extension source.
7. Set Health Check Path to `/healthz`, then deploy.
8. Copy the service's HTTPS URL and keep the token private. The extension will use both in its next update.

## API
All `/api/*` routes require `Authorization: Bearer <AUTH_TOKEN>`.

- `GET /healthz` — public platform health check only.
- `GET /api/health` — bridge health (authenticated).
- `POST /api/connect` — JSON body: `{"ssid":"42[\"auth\",{\"session\":\"...\",\"isDemo\":1,\"uid\":123,\"platform\":1}]"}`; returns a random `sessionId`, never the SSID.
- `GET /api/session/:sessionId/status` — connection state.
- `POST /api/session/:sessionId/heartbeat` — keeps the in-memory session active.
- `GET /api/session/:sessionId/candles?asset=EURUSD_otc&period=60&count=120` — historical OHLC candles.
- `GET /api/session/:sessionId/stream?asset=EURUSD_otc&period=60` — Server-Sent Events; send the auth header.
- `DELETE /api/session/:sessionId` — disconnect and clear the session.

Supported candle periods are 1, 5, 15, 30, 60 and 300 seconds. Only one demo session is accepted at a time.

## Local smoke test
Build the Docker image from this directory, run it with an AUTH_TOKEN, then:
- `GET /healthz` should return `ok: true`.
- `GET /api/health` without a token should return 401.
- No trading route exists; requests to trade paths return 404.
