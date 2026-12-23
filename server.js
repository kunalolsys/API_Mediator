import express from "express";
import cors from "cors";
import helmet from "helmet";
import { mediatorEnv } from "./config/env.js";
import { requestContext } from "./src/middleware/requestContext.js";
import { memoryRateLimit } from "./src/middleware/rateLimit.js";
import { apiKeyAuth } from "./src/middleware/apiKeyAuth.js";
import { errorHandler } from "./src/middleware/errorHandler.js";
import mediateRoutes from "./src/routes/mediateRoutes.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: mediatorEnv.corsOrigin === "*" ? true : mediatorEnv.corsOrigin }));
app.use(express.json({ limit: mediatorEnv.jsonBodyLimit }));
app.use(requestContext);
app.use(memoryRateLimit);

// Public health check before API key auth
app.get("/health", (req, res) => {
  res.json({
    ok: true,
    requestId: req.requestId,
    service: "universal-api-query-mediator",
    version: "4.0.0",
    defaultTarget: mediatorEnv.defaultTarget,
    strictEnvTarget: mediatorEnv.strictEnvTarget,
  });
});

app.use(apiKeyAuth);
app.use("/", mediateRoutes);
app.use(errorHandler);

app.listen(mediatorEnv.port, mediatorEnv.host, () => {
  console.log(
    `[Mediator v4] running on http://${mediatorEnv.host}:${mediatorEnv.port} | defaultTarget=${mediatorEnv.defaultTarget} | strict=${mediatorEnv.strictEnvTarget}`
  );
});
