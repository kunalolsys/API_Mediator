import { mediatorEnv } from "../config/env.js";
import { createRequestId, logInfo } from "../utils/logger.js";

export function requestContext(req, res, next) {
  req.requestId = req.headers["x-request-id"] || createRequestId();
  res.setHeader("x-request-id", req.requestId);
  const start = Date.now();

  res.on("finish", () => {
    if (req.path === "/health") return;
    logInfo(
      {
        reqId: req.requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - start,
      },
      "request_completed"
    );
  });

  next();
}

export function apiKeyAuth(req, res, next) {
  if (req.path === "/health") return next();
  if (mediatorEnv.apiKeys.size === 0) return next();

  const provided = String(req.headers["x-api-key"] || "").trim();
  if (!provided || !mediatorEnv.apiKeys.has(provided)) {
    return res.status(401).json({
      ok: false,
      code: "UNAUTHORIZED",
      error: "Invalid or missing x-api-key header",
      requestId: req.requestId,
    });
  }
  return next();
}
