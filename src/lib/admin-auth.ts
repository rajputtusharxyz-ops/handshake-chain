import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import {
  DEFAULT_DEV_ADMIN_PATH,
  DEFAULT_DEV_ADMIN_SECRET,
  getAdminSlug,
  getAdminStartupError,
} from "./admin-config";

export {
  DEFAULT_DEV_ADMIN_PATH,
  DEFAULT_DEV_ADMIN_SECRET,
  getAdminSlug,
  getAdminStartupError,
};

export const ADMIN_COOKIE_NAME = "hc_admin_session";

const RATE_LIMIT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

interface RateEntry {
  count: number;
  resetAt: number;
}

const failedLoginBuckets = new Map<string, RateEntry>();

function getSecret(): string | null {
  if (getAdminStartupError()) return null;
  const configured = process.env.ADMIN_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV !== "production") {
    return DEFAULT_DEV_ADMIN_SECRET;
  }
  return null;
}

export function isAdminConfigured(): boolean {
  return getSecret() !== null && getAdminSlug() !== null;
}

export function verifyAdminPasscode(passcode: string): boolean {
  const secret = getSecret();
  if (!secret) return false;
  const a = Buffer.from(passcode);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function createAdminSessionToken(): string {
  const secret = getSecret();
  if (!secret) throw new Error("ADMIN_SECRET is not configured.");
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  const payload = String(exp);
  const sig = createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function isValidAdminSession(token: string | undefined): boolean {
  if (!token) return false;
  const secret = getSecret();
  if (!secret) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const exp = Number(payload);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;

  const expected = createHmac("sha256", secret).update(payload).digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function isRequestAdmin(request: NextRequest): boolean {
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return isValidAdminSession(token);
}

export function getClientIp(request: NextRequest): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export function checkLoginRateLimit(
  key: string,
  now: number = Date.now()
): { allowed: boolean; retryAfterSeconds: number } {
  const entry = failedLoginBuckets.get(key);
  if (!entry) return { allowed: true, retryAfterSeconds: 0 };
  if (now >= entry.resetAt) {
    failedLoginBuckets.delete(key);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFailedLogin(key: string, now: number = Date.now()): void {
  const entry = failedLoginBuckets.get(key);
  if (!entry || now >= entry.resetAt) {
    failedLoginBuckets.set(key, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
    return;
  }
  entry.count += 1;
}

export function clearLoginRateLimit(key: string): void {
  failedLoginBuckets.delete(key);
}
