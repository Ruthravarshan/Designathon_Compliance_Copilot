import "server-only";
import { isIP } from "node:net";
import { env } from "@/lib/env";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { RateLimiter, rateLimitHeaders } from "@/lib/rate-limit";

// Playwright runs one worker per spec file and each worker signs in once, so a
// full suite exceeds the production auth budget in a single minute. The e2e
// webServer sets E2E_RELAXED_RATE_LIMITS=1; unset everywhere else.
const authLimit = process.env.E2E_RELAXED_RATE_LIMITS === "1" ? 1_000 : 10;

export const authLimiter = new RateLimiter({ limit: authLimit, windowMs: 60_000, name: "auth" });
export const reviewLimiter = new RateLimiter({ limit: 20, windowMs: 60_000, name: "review" });
export const assistantLimiter = new RateLimiter({ limit: 15, windowMs: 60_000, name: "assistant" });
export const scanLimiter = new RateLimiter({ limit: 10, windowMs: 60_000, name: "scan" });
export const ingestLimiter = new RateLimiter({ limit: 5, windowMs: 5 * 60_000, name: "ingest" });
export const watchLimiter = new RateLimiter({ limit: 3, windowMs: 10 * 60_000, name: "watch" });
export const storageLimiter = new RateLimiter({ limit: 10, windowMs: 60_000, name: "storage" });

export function clientKey(request: Request): string {
  // Forwarding headers are attacker-controlled unless a trusted proxy or the
  // hosting platform overwrites them. Trust them in dev/test or only when
  // explicitly enabled in production; key authenticated routes by user id.
  const trustProxyHeaders =
    env.NODE_ENV !== "production" || env.TRUST_PROXY_HEADERS === "true" || Boolean(env.VERCEL);

  if (trustProxyHeaders) {
    const forwarded = request.headers.get("x-forwarded-for");
    const candidate = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
    if (candidate) {
      return env.NODE_ENV === "production" && !isIP(candidate) ? "local" : candidate;
    }
  }

  return "local";
}

export async function enforceLimit(limiter: RateLimiter, key: string): Promise<void> {
  const result = await limiter.check(key);
  if (!result.allowed) {
    throw new AppError(ERROR_CODES.RATE_LIMITED, "Too many requests. Try again shortly.", {
      details: { retryAfterSeconds: result.retryAfterSeconds },
      headers: rateLimitHeaders(result),
    });
  }
}

/** Block cross-site browser posts. Non-browser clients without an Origin are allowed. */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) {
    return;
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AppError(ERROR_CODES.FORBIDDEN, "Request origin is not allowed.");
  }

  if (originHost !== request.headers.get("host")) {
    throw new AppError(ERROR_CODES.FORBIDDEN, "Request origin is not allowed.");
  }
}
