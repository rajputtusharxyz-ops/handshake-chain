export const DEFAULT_DEV_ADMIN_SECRET = "dev-handshake-admin";
export const DEFAULT_DEV_ADMIN_PATH = "ops-k7x2q9";

export function getAdminStartupError(): string | null {
  if (process.env.NODE_ENV === "production") {
    const secret = process.env.ADMIN_SECRET?.trim() ?? "";
    if (!secret || secret === DEFAULT_DEV_ADMIN_SECRET) {
      return "Admin console refused in production: set a strong non-default ADMIN_SECRET environment variable.";
    }
    const adminPath =
      process.env.ADMIN_PATH?.trim().replace(/^\/+|\/+$/g, "") ?? "";
    if (!adminPath || adminPath === "admin") {
      return "Admin console refused in production: set a secret ADMIN_PATH environment variable (not /admin).";
    }
  }
  return null;
}

export function getAdminSlug(): string | null {
  if (getAdminStartupError()) return null;
  const configured = process.env.ADMIN_PATH?.trim().replace(/^\/+|\/+$/g, "");
  if (configured) {
    if (configured === "admin") return null;
    return configured;
  }
  if (process.env.NODE_ENV !== "production") {
    return DEFAULT_DEV_ADMIN_PATH;
  }
  return null;
}
