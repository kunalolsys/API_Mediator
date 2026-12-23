import { mediatorEnv } from "../../config/env.js";
import { getResourceConfig } from "./registry.js";
import { parseQueryPayload } from "./parser.js";
import { translateToMongo } from "../translators/mongoTranslator.js";
import { translateToSql } from "../translators/sqlTranslator.js";
import { translateToRest } from "../translators/restTranslator.js";

export function verifyAndConvertQuery(body = {}) {
  const target = String(body.target || mediatorEnv.defaultTarget).toLowerCase();

  if (!mediatorEnv.allowedTargets.has(target)) {
    return {
      ok: false,
      status: 400,
      code: "TARGET_NOT_ALLOWED",
      error: `Target '${target}' is not allowed. Allowed: ${[...mediatorEnv.allowedTargets].join(", ")}`,
    };
  }

  if (mediatorEnv.strictEnvTarget && target !== mediatorEnv.defaultTarget) {
    return {
      ok: false,
      status: 403,
      code: "TARGET_MISMATCH",
      error: `Strict env mode enabled. Expected '${mediatorEnv.defaultTarget}', got '${target}'.`,
    };
  }

  const parsed = parseQueryPayload(body);
  if (!parsed.ok) return parsed;

  if (!parsed.resource) {
    return {
      ok: false,
      status: 400,
      code: "MISSING_RESOURCE",
      error: "Field 'resource' is required.",
    };
  }

  const resCfg = getResourceConfig(parsed.resource);
  if (!resCfg) {
    return {
      ok: false,
      status: 404,
      code: "UNKNOWN_RESOURCE",
      error: `Resource '${parsed.resource}' is not registered.`,
    };
  }

  if (target === "mongodb") return translateToMongo(parsed, resCfg);
  if (target === "mysql" || target === "sql" || target === "postgres") {
    return translateToSql(parsed, resCfg, target);
  }
  if (target === "rest") return translateToRest(parsed, resCfg);

  return {
    ok: false,
    status: 400,
    code: "UNSUPPORTED_TARGET",
    error: `Target '${target}' is not supported.`,
  };
}
