/**
 * Segma Edge Worker (Cloudflare Workers Free)
 * 1. HTTPS-only, allowlisted, RAM-only CORS streaming proxy for /v1/tile-proxy
 * 2. 12-hour Cron Trigger calling /health and /v1/internal/bandit-run
 *    (keeps Supabase Free awake < 7d and avoids GitHub Actions 60-day schedule disablement)
 */

const MAX_TILE_BYTES = 2 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 5000;

function parseCsvSet(raw) {
  return new Set(
    String(raw || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function jsonError(code, message, status, corsOrigin) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (corsOrigin) {
    headers["Access-Control-Allow-Origin"] = corsOrigin;
    headers["Vary"] = "Origin";
  }
  return new Response(JSON.stringify({ error: { code, message, details: {} } }), { status, headers });
}

function resolveAllowedOrigin(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return "";
  const allowed = parseCsvSet(env.ALLOWED_ORIGINS);
  return allowed.has(origin.toLowerCase()) ? origin : "";
}

async function handleTileProxy(request, env) {
  const corsOrigin = resolveAllowedOrigin(request, env);
  if (request.headers.get("Origin") && !corsOrigin) {
    return jsonError("FORBIDDEN_ORIGIN", "Origin is not in ALLOWED_ORIGINS.", 403, "");
  }

  const reqUrl = new URL(request.url);
  const targetRaw = reqUrl.searchParams.get("url");
  if (!targetRaw) {
    return jsonError("MISSING_URL", "Query parameter 'url' is required.", 400, corsOrigin);
  }

  let target;
  try {
    target = new URL(targetRaw);
  } catch {
    return jsonError("INVALID_URL", "Query parameter 'url' is malformed.", 400, corsOrigin);
  }

  if (target.protocol !== "https:") {
    return jsonError("INSECURE_SCHEME", "Only HTTPS tile URLs are permitted.", 403, corsOrigin);
  }

  const allowedHosts = parseCsvSet(env.ALLOWED_TILE_HOSTS);
  if (!allowedHosts.has(target.hostname.toLowerCase())) {
    return jsonError("HOST_NOT_ALLOWED", "Target tile host is not in ALLOWED_TILE_HOSTS.", 403, corsOrigin);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstream = await fetch(target.toString(), {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      return jsonError("REDIRECT_BLOCKED", "Upstream redirects are blocked.", 502, corsOrigin);
    }
    if (!upstream.ok) {
      return jsonError("UPSTREAM_ERROR", `Tile host returned HTTP ${upstream.status}.`, 502, corsOrigin);
    }

    const contentType = upstream.headers.get("Content-Type") || "";
    if (!contentType.toLowerCase().startsWith("image/")) {
      return jsonError("INVALID_MEDIA_TYPE", "Upstream response is not an image.", 502, corsOrigin);
    }

    const contentLength = Number(upstream.headers.get("Content-Length") || 0);
    if (contentLength > MAX_TILE_BYTES) {
      return jsonError("TILE_TOO_LARGE", "Tile exceeds 2 MB limit.", 413, corsOrigin);
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > MAX_TILE_BYTES) {
      return jsonError("TILE_TOO_LARGE", "Tile exceeds 2 MB limit.", 413, corsOrigin);
    }

    const headers = new Headers({
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (corsOrigin) {
      headers.set("Access-Control-Allow-Origin", corsOrigin);
      headers.set("Vary", "Origin");
    }
    return new Response(buf, { status: 200, headers });
  } catch (err) {
    const isTimeout = err && err.name === "AbortError";
    return jsonError(
      isTimeout ? "UPSTREAM_TIMEOUT" : "PROXY_FETCH_FAILED",
      isTimeout ? "Upstream tile request timed out." : "Failed to fetch upstream tile.",
      isTimeout ? 504 : 502,
      corsOrigin
    );
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/v1/tile-proxy") {
      return handleTileProxy(request, env);
    }
    return jsonError("NOT_FOUND", "Route not found.", 404, "");
  },

  async scheduled(_event, env, ctx) {
    const base = String(env.SEGMA_API_BASE_URL || "").replace(/\/+$/, "");
    if (!base || base.endsWith(".invalid")) {
      return;
    }
    const cronSecret = String(env.BANDIT_CRON_SECRET || "");
    ctx.waitUntil(
      (async () => {
        await fetch(`${base}/health`, { method: "GET" });
        if (cronSecret) {
          await fetch(`${base}/v1/internal/bandit-run`, {
            method: "POST",
            headers: { "X-Segma-Cron-Secret": cronSecret },
          });
        }
      })()
    );
  },
};
