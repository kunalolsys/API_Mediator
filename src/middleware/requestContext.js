import crypto from "node:crypto";

export function requestContext(req, res, next) {
  const reqId = String(req.headers["x-request-id"] || crypto.randomUUID());
  req.requestId = reqId;
  res.setHeader("x-request-id", reqId);
  next();
}
