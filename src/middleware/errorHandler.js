export function errorHandler(err, req, res, _next) {
  const status = Number(err?.status || 500);
  const code = err?.code || "INTERNAL_ERROR";
  const message = err?.message || "Unexpected mediator error";

  if (status >= 500) {
    console.error(`[Mediator Error][${req.requestId}]`, err);
  }

  res.status(status).json({
    ok: false,
    requestId: req.requestId,
    code,
    error: message,
  });
}
