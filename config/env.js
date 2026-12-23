import dotenv from "dotenv";

dotenv.config();

const allowedRaw = process.env.MEDIATOR_ALLOWED_TARGETS || "mongodb,mysql,postgres,sql,rest";

export const mediatorEnv = {
  nodeEnv: process.env.NODE_ENV || "development",
  host: process.env.HOST || "0.0.0.0",
  port: Number(process.env.PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || "*",
  jsonBodyLimit: process.env.JSON_BODY_LIMIT || "2mb",
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 600),
  apiKey: process.env.MEDIATOR_API_KEY || "",
  defaultTarget: (process.env.MEDIATOR_DEFAULT_TARGET || "mongodb").toLowerCase(),
  allowedTargets: new Set(
    allowedRaw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  ),
  strictEnvTarget:
    String(process.env.MEDIATOR_STRICT_ENV_TARGET || "false").toLowerCase() === "true",
  resourcesFile: process.env.MEDIATOR_RESOURCES_FILE || "",
  // Optional fallbacks (kept empty in stateless mode — caller sends dbConfig)
  mongoUri: process.env.MONGO_URI || "",
  mongoDbName: process.env.MONGO_DB_NAME || "",
  mysql: {
    host: process.env.MYSQL_HOST || "",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DB || "",
  },
};
