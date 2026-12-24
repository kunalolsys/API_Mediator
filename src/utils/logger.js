import crypto from "crypto";

export function createRequestId() {
  return crypto.randomBytes(6).toString("hex");
}

export function logInfo(meta = {}, msg = "info") {
  console.log(JSON.stringify({ ts: new Date().toISOString(), level: "info", msg, ...meta }));
}

export function logError(meta = {}, msg = "error", err = null) {
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "error",
      msg,
      ...meta,
      ...(err ? { error: err.message, code: err.code || "UNKNOWN" } : {}),
    })
  );
}
