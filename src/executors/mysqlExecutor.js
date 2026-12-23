import mysql from "mysql2/promise";
import { mediatorEnv } from "../../config/env.js";

const poolMap = new Map();

function getPool(dbConfig = {}) {
  const safeCfg = dbConfig && typeof dbConfig === "object" ? dbConfig : {};
  const fallback = mediatorEnv?.mysql || {};

  const host = String(safeCfg.host || fallback.host || "").trim();
  const port = Number(safeCfg.port || fallback.port || 3306);
  const user = String(safeCfg.user || fallback.user || "root").trim();
  const password = safeCfg.password ?? fallback.password ?? "";
  const database = String(safeCfg.database || fallback.database || "").trim();

  if (!host || !database) {
    const err = new Error("Missing dbConfig.host or dbConfig.database in request payload");
    err.status = 400;
    err.code = "MISSING_DB_CONFIG";
    throw err;
  }

  const poolKey = `${host}:${port}:${user}:${database}`;
  if (!poolMap.has(poolKey)) {
    const pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 5000,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
    });
    poolMap.set(poolKey, pool);
  }
  return poolMap.get(poolKey);
}

export async function executeMysql(op, dbConfig = {}) {
  if (!op?.sql) {
    const err = new Error("Missing SQL query in execution plan");
    err.status = 400;
    throw err;
  }

  const db = getPool(dbConfig);
  const params = Array.isArray(op.params) ? op.params : [];
  const [result] = await db.execute(op.sql, params);

  if (op.action === "count") {
    return { total: Number(result?.[0]?.total || 0), data: result };
  }
  if (op.action === "get") {
    const row = Array.isArray(result) ? result[0] || null : null;
    return { data: row ? { ...row, _id: row._id ?? row.id } : null };
  }
  if (op.action === "list") {
    const rows = (Array.isArray(result) ? result : []).map((r) => ({
      ...r,
      _id: r._id ?? r.id,
    }));
    return { data: rows };
  }
  if (op.action === "create") {
    return {
      data: {
        insertedId: result?.insertId ?? null,
        affectedRows: Number(result?.affectedRows || 0),
      },
    };
  }
  return {
    data: {
      affectedRows: Number(result?.affectedRows || 0),
    },
  };
}

export async function closeAllMysqlPools() {
  for (const pool of poolMap.values()) {
    await pool.end().catch(() => {});
  }
  poolMap.clear();
}
