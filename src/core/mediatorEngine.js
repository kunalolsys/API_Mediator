import { mediatorEnv } from "../../config/env.js";
import { resolveResource } from "./registry.js";
import { normalizeQueryRequest } from "./parser.js";
import { toMongoOperation } from "../translators/mongoTranslator.js";
import { toSqlOperation } from "../translators/sqlTranslator.js";
import { toRestOperation } from "../translators/restTranslator.js";

export function verifyAndConvertQuery(input = {}, policyOverride = null) {
  try {
    const defaultTarget = String(policyOverride?.defaultTarget || mediatorEnv.defaultTarget).toLowerCase();
    const allowedTargets = policyOverride?.allowedTargets || mediatorEnv.allowedTargets;
    const strictEnvTarget =
      typeof policyOverride?.strictEnvTarget === "boolean"
        ? policyOverride.strictEnvTarget
        : mediatorEnv.strictEnvTarget;

    const requestedTarget = String(input?.target || defaultTarget).trim().toLowerCase();
    if (!allowedTargets.has(requestedTarget)) {
      return {
        ok: false,
        status: 400,
        code: "TARGET_NOT_ALLOWED",
        error: `Target '${requestedTarget}' is not allowed by env.`,
      };
    }
    if (strictEnvTarget && requestedTarget !== defaultTarget) {
      return {
        ok: false,
        status: 403,
        code: "TARGET_POLICY_MISMATCH",
        error: `Target '${requestedTarget}' rejected; strict env target is '${defaultTarget}'.`,
      };
    }

    const parsed = normalizeQueryRequest(input);
    const cfg = resolveResource(parsed.resource);
    if (!cfg) {
      return {
        ok: false,
        status: 404,
        code: "UNKNOWN_RESOURCE",
        error: `Unknown resource '${parsed.resource}'.`,
      };
    }

    if (requestedTarget === "mysql" || requestedTarget === "postgres" || requestedTarget === "sql") {
      return { ok: true, ...toSqlOperation(parsed, cfg, requestedTarget) };
    }
    if (requestedTarget === "rest") {
      return { ok: true, ...toRestOperation(parsed, cfg) };
    }
    return { ok: true, ...toMongoOperation(parsed, cfg) };
  } catch (err) {
    return { ok: false, status: 400, code: "INVALID_QUERY", error: err.message || "Invalid query payload" };
  }
}
