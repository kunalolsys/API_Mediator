import { mediatorEnv } from "../../config/env.js";

const buckets = new Map();

export function memoryRateLimit(req, res, next) {
  const now = Date.now();
  const windowMs = mediatorEnv.rateLimitWindowMs;
  const max = mediatorEnv.rateLimitMax;
  const key = req.ip || "local";

  let entry = buckets.get(key);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(key, entry);
  }
  entry.count += 1;
  if (entry.count > max) {
    return res.status(429).json({ ok: false, code: "RATE_LIMITED", error: "Too many requests" });
  }
  next();
}
