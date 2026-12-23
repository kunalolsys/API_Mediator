export function errorHandler(err, req, res, _next) {
  const status = err.status || (err.type === "entity.parse.failed" ? 400 : 500);
  res.status(status).json({
    ok: false,
    requestId: req.requestId,
    code: err.code || (status === 400 ? "BAD_JSON" : "INTERNAL_ERROR"),
    error: err.message || "Internal server error",
  });
}
