import "dotenv/config";

const VALID_TARGETS = new Set(["mongodb", "mysql", "postgres", "sql", "rest"]);

function parseTargets(raw) {
  const list = String(raw || "mongodb,mysql,postgres,sql,rest")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((t) => VALID_TARGETS.has(t));
  return new Set(list.length ? list : ["mongodb"]);
}

const defaultTargetRaw = String(process.env.MEDIATOR_DEFAULT_TARGET || "mongodb").trim().toLowerCase();
const defaultTarget = VALID_TARGETS.has(defaultTargetRaw) ? defaultTargetRaw : "mongodb";
const allowedTargets = parseTargets(process.env.MEDIATOR_ALLOWED_TARGETS);
allowedTargets.add(defaultTarget);

export const mediatorEnv = {
  nodeEnv: process.env.NODE_ENV || "production",
  host: process.env.HOST || "0.0.0.0",
  port: Math.max(1, Number.parseInt(process.env.PORT || "4000", 10) || 4000),
  corsOrigin: process.env.CORS_ORIGIN || "*",
  jsonBodyLimit: process.env.JSON_BODY_LIMIT || "2mb",
  rateLimitWindowMs: Math.max(1000, Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS || "60000", 10) || 60000),
  rateLimitMax: Math.max(10, Number.parseInt(process.env.RATE_LIMIT_MAX || "600", 10) || 600),
  apiKey: String(process.env.MEDIATOR_API_KEY || "").trim(),
  defaultTarget,
  allowedTargets,
  strictEnvTarget: String(process.env.MEDIATOR_STRICT_ENV_TARGET || "false").trim().toLowerCase() === "true",
  resourcesFile: String(process.env.MEDIATOR_RESOURCES_FILE || "").trim(),

  // DB Executor Connections
  mongoUri: String(process.env.MONGO_URI || "").trim(),
  mongoDbName: String(process.env.MONGO_DB_NAME || "").trim(),
  mysql: {
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Math.max(1, Number.parseInt(process.env.MYSQL_PORT || "3306", 10) || 3306),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DB || "himaira_erp",
  },
};
