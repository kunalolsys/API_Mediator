import express from "express";
import cors from "cors";
import helmet from "helmet";
import { mediatorEnv } from "./config/env.js";
import { requestContext } from "./src/middleware/requestContext.js";
import { memoryRateLimit } from "./src/middleware/rateLimit.js";
import { apiKeyAuth } from "./src/middleware/apiKeyAuth.js";
import { errorHandler } from "./src/middleware/errorHandler.js";
import { mediateRoutes } from "./src/routes/mediateRoutes.js";
import { getHealth } from "./src/controllers/mediateController.js";
import { closeAllMongoPools } from "./src/executors/mongoExecutor.js";
import { closeAllMysqlPools } from "./src/executors/mysqlExecutor.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: mediatorEnv.corsOrigin }));
app.use(express.json({ limit: mediatorEnv.jsonBodyLimit }));
app.use(requestContext);
app.use(memoryRateLimit);

// Public health check
app.get("/health", getHealth);

// Secured routes
app.use(apiKeyAuth);
app.use("/", mediateRoutes);

// 404 fallback
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    requestId: req.requestId,
    code: "NOT_FOUND",
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use(errorHandler);

const server = app.listen(mediatorEnv.port, mediatorEnv.host, () => {
  console.log(
    `[Mediator v4 Stateless] Running on http://${mediatorEnv.host}:${mediatorEnv.port}`
  );
  console.log(
    `[Mediator Policy] strictEnvTarget=${mediatorEnv.strictEnvTarget}, allowedTargets=${[...mediatorEnv.allowedTargets].join(",")}`
  );
});

async function shutdown(signal) {
  console.log(`[Mediator] ${signal} received, closing DB pools...`);
  server.close(async () => {
    await Promise.allSettled([closeAllMongoPools(), closeAllMysqlPools()]);
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
