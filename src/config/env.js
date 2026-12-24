import "dotenv/config";

const rawKeys = String(process.env.MEDIATOR_API_KEYS || process.env.MEDIATOR_API_KEY || "")
  .split(",")
  .map((k) => k.trim())
  .filter(Boolean);

export const mediatorEnv = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || "development",
  isProd: (process.env.NODE_ENV || "").toLowerCase() === "production",
  apiKeys: new Set(rawKeys),
  corsAllowedOrigins: String(process.env.CORS_ALLOWED_ORIGINS || "*")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 500),
  jsonBodyLimit: process.env.JSON_BODY_LIMIT || "10mb",
  dbCheckCacheTtlMs: Number(process.env.DB_CHECK_CACHE_TTL_MS || 30000),
};
