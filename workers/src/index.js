/**
 * Segma Edge Worker (Cloudflare Workers Free)
 * 1. HTTPS-only, allowlisted, RAM-only CORS streaming proxy for /v1/tile-proxy
 * 2. 12-hour Cron Trigger calling /health and /v1/internal/bandit-run
 *    (keeps Supabase Free awake < 7d and avoids GitHub Actions 60-day schedule disablement)
 */

const MAX_TILE_BYTES = 2 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 5000;
const CRON_TIMEOUT_MS = 20000;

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
  if (target.username || target.password) {
    return jsonError("CREDENTIALS_NOT_ALLOWED", "Embedded URL credentials are not permitted.", 403, corsOrigin);
  }
  if (target.port && target.port !== "443") {
    return jsonError("PORT_NOT_ALLOWED", "Only standard HTTPS port 443 is permitted.", 403, corsOrigin);
  }

  // Note (ADR-0005): Cloudflare Workers platform blocks private/RFC1918 egress at the runtime layer,
  // paired with the strict HTTPS + allowlisted host + manual-redirect checks below.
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

    let out;
    if (!upstream.body) {
      out = new Uint8Array(0);
    } else {
      const reader = upstream.body.getReader();
      const chunks = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_TILE_BYTES) {
          try {
            await reader.cancel();
          } catch {
            // Ignore cancel errors while aborting oversized stream
          }
          controller.abort();
          return jsonError("TILE_TOO_LARGE", "Tile exceeds 2 MB limit.", 413, corsOrigin);
        }
        chunks.push(value);
      }
      out = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
      }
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
    return new Response(out, { status: 200, headers });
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

async function fetchWithTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/v1/tile-proxy") {
      if (request.method === "OPTIONS") {
        const corsOrigin = resolveAllowedOrigin(request, env);
        if (request.headers.get("Origin") && !corsOrigin) {
          return jsonError("FORBIDDEN_ORIGIN", "Origin is not in ALLOWED_ORIGINS.", 403, "");
        }
        const headers = {
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Max-Age": "86400",
          "Cache-Control": "no-store",
        };
        if (corsOrigin) {
          headers["Access-Control-Allow-Origin"] = corsOrigin;
          headers["Vary"] = "Origin";
        }
        return new Response(null, { status: 204, headers });
      }
      if (request.method === "GET") {
        return handleTileProxy(request, env);
      }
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
        const errors = [];
        try {
          const healthResp = await fetchWithTimeout(`${base}/health`, { method: "GET" }, CRON_TIMEOUT_MS);
          if (!healthResp.ok) {
            errors.push(`GET /health returned HTTP ${healthResp.status}`);
          }
        } catch (err) {
          errors.push(`GET /health failed: ${err && err.message ? err.message : String(err)}`);
        }

        if (cronSecret) {
          try {
            const banditResp = await fetchWithTimeout(
              `${base}/v1/internal/bandit-run`,
              {
                method: "POST",
                headers: { "X-Segma-Cron-Secret": cronSecret },
              },
              CRON_TIMEOUT_MS
            );
            if (!banditResp.ok) {
              errors.push(`POST /v1/internal/bandit-run returned HTTP ${banditResp.status}`);
            }
          } catch (err) {
            errors.push(`POST /v1/internal/bandit-run failed: ${err && err.message ? err.message : String(err)}`);
          }
        }

        if (errors.length > 0) {
          throw new Error(`Scheduled maintenance errors: ${errors.join("; ")}`);
        }
      })()
    );
  },
};
