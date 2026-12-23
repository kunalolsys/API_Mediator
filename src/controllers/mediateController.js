import { mediatorEnv } from "../../config/env.js";
import { listRegisteredResources } from "../core/registry.js";
import { verifyAndConvertQuery } from "../core/mediatorEngine.js";
import { executeMysql } from "../executors/mysqlExecutor.js";
import { executeMongo } from "../executors/mongoExecutor.js";

export function getHealth(req, res) {
  res.json({
    ok: true,
    requestId: req.requestId,
    service: "universal-api-query-mediator",
    version: "4.0.0",
    mode: "stateless-dynamic-db",
    defaultTarget: mediatorEnv.defaultTarget,
    strictEnvTarget: mediatorEnv.strictEnvTarget,
  });
}

export function getPolicy(req, res) {
  res.json({
    ok: true,
    requestId: req.requestId,
    defaultTarget: mediatorEnv.defaultTarget,
    allowedTargets: [...mediatorEnv.allowedTargets],
    strictEnvTarget: mediatorEnv.strictEnvTarget,
  });
}

export function getResources(req, res) {
  res.json({
    ok: true,
    requestId: req.requestId,
    resources: listRegisteredResources(),
  });
}

export function postMediate(req, res) {
  const out = verifyAndConvertQuery(req.body || {});
  if (!out.ok) {
    return res.status(out.status || 400).json({ ...out, requestId: req.requestId });
  }
  res.json({ ...out, requestId: req.requestId });
}

export function postMediateBatch(req, res) {
  const items = req.body?.items;
  if (!Array.isArray(items) || !items.length) {
    return res.status(400).json({
      ok: false,
      requestId: req.requestId,
      code: "INVALID_BATCH",
      error: "items array is required",
    });
  }
  if (items.length > 50) {
    return res.status(400).json({
      ok: false,
      requestId: req.requestId,
      code: "BATCH_LIMIT",
      error: "Maximum 50 items per batch",
    });
  }
  const results = items.map((item) => verifyAndConvertQuery(item));
  const allOk = results.every((r) => r.ok);
  res.status(allOk ? 200 : 207).json({ ok: allOk, requestId: req.requestId, results });
}

export async function postExecute(req, res, next) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const plan = verifyAndConvertQuery(body);
    if (!plan.ok) {
      return res.status(plan.status || 400).json({ ...plan, requestId: req.requestId });
    }

    const dbConfig = body.dbConfig && typeof body.dbConfig === "object" ? body.dbConfig : {};

    let execResult;
    if (plan.target === "mysql" || plan.target === "sql") {
      execResult = await executeMysql(plan, dbConfig);
    } else if (plan.target === "mongodb") {
      execResult = await executeMongo(plan, dbConfig);
    } else {
      return res.status(400).json({
        ok: false,
        requestId: req.requestId,
        code: "EXECUTOR_UNSUPPORTED",
        error: `Live execution is not implemented for target '${plan.target}'.`,
      });
    }

    res.json({
      ok: true,
      requestId: req.requestId,
      target: plan.target,
      resource: body.resource,
      action: plan.action,
      ...execResult,
    });
  } catch (err) {
    if (err?.status) {
      return res.status(err.status).json({
        ok: false,
        requestId: req.requestId,
        code: err.code || "EXECUTION_ERROR",
        error: err.message,
      });
    }
    next(err);
  }
}
