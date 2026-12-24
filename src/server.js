import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { mediatorEnv } from "./config/env.js";
import { requestContext, apiKeyAuth } from "./middleware/security.js";
import { logInfo, logError } from "./utils/logger.js";
import { buildExecutionPlan } from "./services/queryPlanner.js";
import { executeMongo, inspectMongoSchema, pingMongoHealth, closeAllMongoPools } from "./executors/mongoExecutor.js";
import { executeSql, inspectSqlSchema, pingSqlHealth, closeAllSqlPools } from "./executors/sqlExecutor.js";
import { syncSchemaToTarget, syncSchemaBetweenDbs } from "./services/schemaSyncService.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || mediatorEnv.corsAllowedOrigins.includes("*") || mediatorEnv.corsAllowedOrigins.includes(origin)) {
        return cb(null, true);
      }
      return cb(new Error(`Origin '${origin}' blocked by CORS`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: mediatorEnv.jsonBodyLimit }));
app.use(
  rateLimit({
    windowMs: mediatorEnv.rateLimitWindowMs,
    max: mediatorEnv.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
  })
);
app.use(requestContext);
app.use(apiKeyAuth);

app.get("/health", async (_req, res) => {
  const [mongo, mysql] = await Promise.all([pingMongoHealth(), pingSqlHealth()]);
  res.json({
    ok: true,
    service: "universal-api-query-mediator-v6",
    autoDbCreation: false,
    autoTableCreation: true,
    pools: { mongo, mysql },
    uptimeSec: Math.round(process.uptime()),
  });
});

app.post("/mediate", (req, res, next) => {
  try {
    res.json({ ok: true, ...buildExecutionPlan(req.body) });
  } catch (err) {
    next(err);
  }
});

app.post("/execute", async (req, res, next) => {
  try {
    const plan = buildExecutionPlan(req.body);
    const dbConfig = req.body.dbConfig || {};
    const result =
      plan.target === "mysql"
        ? await executeSql(plan, dbConfig)
        : await executeMongo(plan, dbConfig);

    res.json({
      ok: true,
      target: plan.target,
      resource: plan.resource,
      action: plan.action,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

app.post("/inspect-schema", async (req, res, next) => {
  try {
    const target = String(req.body.target || "").toLowerCase();
    const dbConfig = req.body.dbConfig || {};
    const schemas =
      target === "mysql" || target === "sql"
        ? await inspectSqlSchema(dbConfig)
        : await inspectMongoSchema(dbConfig);
    res.json({ ok: true, target, schemas });
  } catch (err) {
    next(err);
  }
});

app.post("/sync-schema", async (req, res, next) => {
  try {
    const result = await syncSchemaToTarget({
      target: req.body.target,
      dbConfig: req.body.dbConfig || {},
      schemas: req.body.schemas || {},
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

app.post("/sync-between-dbs", async (req, res, next) => {
  try {
    const result = await syncSchemaBetweenDbs({
      sourceTarget: req.body.sourceTarget,
      sourceDbConfig: req.body.sourceDbConfig || {},
      destTarget: req.body.destTarget,
      destDbConfig: req.body.destDbConfig || {},
      tableMap: req.body.tableMap || {},
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

// Centralized Error Handler (Crash-Proof)
app.use((err, req, res, _next) => {
  const status = err.status || 500;
  logError({ reqId: req.requestId, path: req.path, status }, "request_error", err);
  res.status(status).json({
    ok: false,
    code: err.code || "MEDIATOR_ERROR",
    error: err.message || "Internal server error",
    requestId: req.requestId,
  });
});

const server = app.listen(mediatorEnv.port, () => {
  logInfo({ port: mediatorEnv.port }, "Universal API Query Mediator v6 started (autoDbCreation=false, autoTableCreation=true)");
});

async function shutdown(sig) {
  logInfo({ sig }, "Shutting down gracefully...");
  await Promise.all([closeAllMongoPools(), closeAllSqlPools()]);
  server.close(() => process.exit(0));
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (err) => logError({}, "unhandled_rejection", err));
process.on("uncaughtException", (err) => logError({}, "uncaught_exception", err));
