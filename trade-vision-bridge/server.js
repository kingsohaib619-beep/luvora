"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const { PocketOption } = require("binary-options-tools");

const PORT = Number(process.env.PORT || 8080);
const HOST = "0.0.0.0";
const AUTH_TOKEN = process.env.AUTH_TOKEN || "";
const SESSION_TTL_MS = Number(process.env.SESSION_TTL_MS || 20 * 60 * 1000);
const MAX_SESSIONS = 1;
const ALLOWED_PERIODS = new Set([1, 5, 15, 30, 60, 300]);
const sessions = new Map();

if (AUTH_TOKEN.length < 32) {
  throw new Error("AUTH_TOKEN must be set to a random value of at least 32 characters.");
}

function send(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "Authorization, Content-Type",
    "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
    ...extraHeaders
  });
  res.end(JSON.stringify(payload));
}

function fail(res, status, code, message) {
  return send(res, status, { ok: false, error: { code, message } });
}

function authorized(req) {
  const header = String(req.headers.authorization || "");
  const supplied = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = Buffer.from(supplied);
  const b = Buffer.from(AUTH_TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk.toString("utf8");
    if (raw.length > 12000) throw new Error("BODY_TOO_LARGE");
  }
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw new Error("INVALID_JSON"); }
}

function parseDemoSsid(ssid) {
  if (typeof ssid !== "string" || !ssid.startsWith('42["auth",')) return false;
  try {
    const parsed = JSON.parse(ssid.slice(2));
    const auth = parsed && parsed[0] === "auth" ? parsed[1] : null;
    return Boolean(auth && typeof auth.session === "string" && auth.session.length > 8 && Number(auth.isDemo) === 1);
  } catch {
    return false;
  }
}

function getSession(id) {
  const session = sessions.get(id);
  if (session) session.touchedAt = Date.now();
  return session || null;
}

function validAsset(value) {
  return typeof value === "string" && /^[A-Za-z0-9_]{3,32}$/.test(value);
}

function validPeriod(value) {
  const n = Number(value);
  return Number.isInteger(n) && ALLOWED_PERIODS.has(n) ? n : null;
}

setInterval(() => {
  const cutoff = Date.now() - SESSION_TTL_MS;
  for (const [id, session] of sessions) {
    if (session.touchedAt < cutoff) {
      sessions.delete(id);
      session.client.shutdown().catch(() => {});
    }
  }
}, 60000).unref();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "Authorization, Content-Type",
      "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
      "access-control-max-age": "600"
    });
    return res.end();
  }

  if (req.method === "GET" && path === "/healthz") {
    return send(res, 200, { ok: true, service: "luvora-data-bridge", version: "1.0.0" });
  }

  if (!path.startsWith("/api/")) return fail(res, 404, "NOT_FOUND", "Unknown endpoint.");
  if (!authorized(req)) return fail(res, 401, "UNAUTHORIZED", "Missing or invalid bridge token.");

  try {
    if (req.method === "GET" && path === "/api/health") {
      return send(res, 200, {
        ok: true,
        connected: sessions.size > 0,
        sessions: sessions.size,
        demoOnly: true,
        tradingEndpoints: false
      });
    }

    if (req.method === "POST" && path === "/api/connect") {
      const body = await readJson(req);
      const ssid = typeof body.ssid === "string" ? body.ssid.trim() : "";
      if (!parseDemoSsid(ssid)) {
        return fail(res, 400, "DEMO_SSID_REQUIRED", "Provide a complete Pocket Option demo SSID. Live sessions are rejected.");
      }
      if (sessions.size >= MAX_SESSIONS) {
        return fail(res, 409, "SESSION_LIMIT", "One demo session is already connected. Disconnect it first.");
      }

      let client;
      try {
        client = await PocketOption.create(ssid);
        const isDemo = await client.isDemo();
        if (isDemo !== true) {
          await client.shutdown().catch(() => {});
          return fail(res, 403, "DEMO_ONLY", "The platform did not confirm this is a demo session. Connection rejected.");
        }
        const id = crypto.randomBytes(32).toString("hex");
        sessions.set(id, { client, touchedAt: Date.now(), demo: true });
        return send(res, 201, { ok: true, sessionId: id, connected: true, demo: true });
      } catch (error) {
        if (client) await client.shutdown().catch(() => {});
        console.error("[bridge] connection failed:", error && error.name ? error.name : "Error");
        return fail(res, 502, "UPSTREAM_CONNECTION_FAILED", "Could not establish the demo data connection. Check the session validity and try again.");
      }
    }

    const statusMatch = path.match(/^\/api\/session\/([a-f0-9]{64})\/status$/);
    if (req.method === "GET" && statusMatch) {
      const session = getSession(statusMatch[1]);
      if (!session) return fail(res, 404, "SESSION_NOT_FOUND", "Session expired. Reconnect the demo account.");
      const connected = await session.client.isConnected().catch(() => false);
      return send(res, 200, { ok: true, connected, demo: true });
    }

    const heartbeatMatch = path.match(/^\/api\/session\/([a-f0-9]{64})\/heartbeat$/);
    if (req.method === "POST" && heartbeatMatch) {
      const session = getSession(heartbeatMatch[1]);
      if (!session) return fail(res, 404, "SESSION_NOT_FOUND", "Session expired. Reconnect the demo account.");
      return send(res, 200, { ok: true, heartbeat: Date.now() });
    }

    const candlesMatch = path.match(/^\/api\/session\/([a-f0-9]{64})\/candles$/);
    if (req.method === "GET" && candlesMatch) {
      const session = getSession(candlesMatch[1]);
      if (!session) return fail(res, 404, "SESSION_NOT_FOUND", "Session expired. Reconnect the demo account.");
      const asset = url.searchParams.get("asset") || "EURUSD_otc";
      const period = validPeriod(url.searchParams.get("period") || "60");
      const count = Math.min(300, Math.max(20, Number(url.searchParams.get("count") || 120)));
      if (!validAsset(asset) || !period || !Number.isFinite(count)) {
        return fail(res, 400, "INVALID_PARAMETERS", "Use a valid asset and period: 1, 5, 15, 30, 60 or 300 seconds.");
      }
      const candles = await session.client.candles(asset, period);
      session.touchedAt = Date.now();
      return send(res, 200, {
        ok: true, source: "PocketOption demo feed", asset, period,
        count: Math.min(candles.length, count),
        candles: candles.slice(-count)
      });
    }

    const streamMatch = path.match(/^\/api\/session\/([a-f0-9]{64})\/stream$/);
    if (req.method === "GET" && streamMatch) {
      const session = getSession(streamMatch[1]);
      if (!session) return fail(res, 404, "SESSION_NOT_FOUND", "Session expired. Reconnect the demo account.");
      const asset = url.searchParams.get("asset") || "EURUSD_otc";
      const period = validPeriod(url.searchParams.get("period") || "60");
      if (!validAsset(asset) || !period) {
        return fail(res, 400, "INVALID_PARAMETERS", "Use a valid asset and period: 1, 5, 15, 30, 60 or 300 seconds.");
      }

      const stream = await session.client.subscribe(asset, period);
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-store",
        "connection": "keep-alive",
        "access-control-allow-origin": "*",
        "x-accel-buffering": "no"
      });
      res.write("event: ready\ndata: " + JSON.stringify({ asset, period, demo: true }) + "\n\n");

      let live = true;
      const keepAlive = setInterval(() => {
        if (live) res.write(": keep-alive\n\n");
      }, 20000);
      res.on("close", () => {
        live = false;
        clearInterval(keepAlive);
        session.client.unsubscribe(asset).catch(() => {});
      });

      try {
        for await (const candle of stream) {
          if (!live) break;
          session.touchedAt = Date.now();
          res.write("data: " + JSON.stringify(candle) + "\n\n");
        }
      } catch (error) {
        if (live) {
          res.write("event: stream-error\ndata: " + JSON.stringify({ message: "Market data stream interrupted. Reconnect to resume." }) + "\n\n");
        }
        console.error("[bridge] candle stream interrupted:", error && error.name ? error.name : "Error");
      } finally {
        clearInterval(keepAlive);
        if (!res.writableEnded) res.end();
      }
      return;
    }

    const disconnectMatch = path.match(/^\/api\/session\/([a-f0-9]{64})$/);
    if (req.method === "DELETE" && disconnectMatch) {
      const id = disconnectMatch[1];
      const session = sessions.get(id);
      if (!session) return send(res, 200, { ok: true, disconnected: true });
      sessions.delete(id);
      await session.client.shutdown().catch(() => {});
      return send(res, 200, { ok: true, disconnected: true });
    }

    return fail(res, 404, "NOT_FOUND", "Unknown endpoint.");
  } catch (error) {
    if (error && error.message === "BODY_TOO_LARGE") return fail(res, 413, "BODY_TOO_LARGE", "Request body is too large.");
    if (error && error.message === "INVALID_JSON") return fail(res, 400, "INVALID_JSON", "Request body must be valid JSON.");
    console.error("[bridge] request failed:", error && error.name ? error.name : "Error");
    return fail(res, 502, "REQUEST_FAILED", "The data request failed. Check the connection and retry.");
  }
});

server.listen(PORT, HOST, () => {
  console.log("[Luvora Data Bridge] listening on port " + PORT);
  console.log("[Luvora Data Bridge] demo-only, read-only API; no trade route is exposed.");
});

async function shutdown() {
  server.close();
  for (const session of sessions.values()) await session.client.shutdown().catch(() => {});
  sessions.clear();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
