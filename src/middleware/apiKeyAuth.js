import crypto from "node:crypto";
import { mediatorEnv } from "../../config/env.js";

export function apiKeyAuth(req, res, next) {
  if (!mediatorEnv.apiKey) return next();
  const provided = String(req.headers["x-api-key"] || "");
  const a = Buffer.from(provided);
  const b = Buffer.from(mediatorEnv.apiKey);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ ok: false, code: "UNAUTHORIZED", error: "Invalid mediator API key." });
  }
  next();
}
