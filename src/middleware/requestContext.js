import crypto from "crypto";

export function requestContext(req, res, next) {
  const id = req.headers["x-request-id"] || crypto.randomUUID();
  req.requestId = String(id);
  res.setHeader("x-request-id", req.requestId);
  next();
}
