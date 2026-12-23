import { mediatorEnv } from "../../config/env.js";

export function apiKeyAuth(req, res, next) {
  if (!mediatorEnv.apiKey) return next();

  const provided = req.headers["x-api-key"];
  if (!provided || provided !== mediatorEnv.apiKey) {
    return res.status(401).json({
      ok: false,
      requestId: req.requestId,
      code: "UNAUTHORIZED",
      error: "Invalid or missing x-api-key header.",
    });
  }
  next();
}
