import { mediatorEnv } from "../../config/env.js";

const buckets = new Map();

export function memoryRateLimit(req, res, next) {
  const now = Date.now();
  const key = req.ip || req.socket?.remoteAddress || "global";
  const windowMs = mediatorEnv.rateLimitWindowMs;
  const max = mediatorEnv.rateLimitMax;

  let entry = buckets.get(key);
  if (!entry || now - entry.start > windowMs) {
    entry = { start: now, count: 0 };
    buckets.set(key, entry);
  }
  entry.count += 1;

  if (entry.count > max) {
    return res.status(429).json({
      ok: false,
      requestId: req.requestId,
      code: "RATE_LIMITED",
      error: "Too many requests, please retry later.",
    });
  }
  next();
}
