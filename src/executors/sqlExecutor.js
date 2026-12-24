import mysql from "mysql2/promise";
import { mediatorEnv } from "../config/env.js";
import { sanitizeFieldName, sanitizeIdentifier } from "../utils/sanitize.js";

const poolMap = new Map();
const dbExistsCache = new Map();

function poolKey(cfg) {
  return `${cfg.host}:${cfg.port}:${cfg.user}:${cfg.database}`;
}

export async function getSqlPool(dbConfig = {}) {
  const host = dbConfig.host || "127.0.0.1";
  const port = Number(dbConfig.port || 3306);
  const user = dbConfig.user || "root";
  const password = dbConfig.password || "";
  const database = String(dbConfig.database || "").trim();

  if (!database) {
    const err = new Error("MySQL database name is required in dbConfig.database (auto-DB creation disabled).");
    err.status = 400;
    err.code = "DB_NAME_REQUIRED";
    throw err;
  }

  const cfg = { host, port, user, password, database };
  const key = poolKey(cfg);

  // Strict DB existence check (cached with TTL)
  const cached = dbExistsCache.get(key);
  if (!cached || Date.now() - cached.ts > mediatorEnv.dbCheckCacheTtlMs) {
    const adminConn = await mysql.createConnection({ host, port, user, password });
    try {
      const [rows] = await adminConn.query(
        "SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?",
        [database]
      );
      if (!rows || rows.length === 0) {
        const err = new Error(`MySQL database '${database}' does not exist. Create it manually first (autoDbCreation=false).`);
        err.status = 404;
        err.code = "DB_NOT_FOUND";
        throw err;
      }
      dbExistsCache.set(key, { ts: Date.now() });
    } finally {
      await adminConn.end();
    }
  }

  if (!poolMap.has(key)) {
    poolMap.set(
      key,
      mysql.createPool({
        host,
        port,
        user,
        password,
        database,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
      })
    );
  }
  return poolMap.get(key);
}

function buildWhereClause(filters = [], search = "", searchFields = []) {
  const clauses = [];
  const params = [];

  for (const f of filters) {
    const col = `\`${sanitizeFieldName(f.field)}\``;
    if (!col || col === "``") continue;

    switch (f.op) {
      case "eq":
        clauses.push(`${col} = ?`);
        params.push(f.value);
        break;
      case "ne":
        clauses.push(`${col} != ?`);
        params.push(f.value);
        break;
      case "gt":
        clauses.push(`${col} > ?`);
        params.push(f.value);
        break;
      case "gte":
        clauses.push(`${col} >= ?`);
        params.push(f.value);
        break;
      case "lt":
        clauses.push(`${col} < ?`);
        params.push(f.value);
        break;
      case "lte":
        clauses.push(`${col} <= ?`);
        params.push(f.value);
        break;
      case "in":
        if (Array.isArray(f.value) && f.value.length > 0) {
          clauses.push(`${col} IN (${f.value.map(() => "?").join(",")})`);
          params.push(...f.value);
        }
        break;
      case "nin":
        if (Array.isArray(f.value) && f.value.length > 0) {
          clauses.push(`${col} NOT IN (${f.value.map(() => "?").join(",")})`);
          params.push(...f.value);
        }
        break;
      case "contains":
        clauses.push(`${col} LIKE ?`);
        params.push(`%${f.value}%`);
        break;
      case "startsWith":
        clauses.push(`${col} LIKE ?`);
        params.push(`${f.value}%`);
        break;
      case "endsWith":
        clauses.push(`${col} LIKE ?`);
        params.push(`%${f.value}`);
        break;
      default:
        break;
    }
  }

  if (search && searchFields.length > 0) {
    const likes = searchFields.map((sf) => `\`${sf}\` LIKE ?`);
    clauses.push(`(${likes.join(" OR ")})`);
    for (let i = 0; i < searchFields.length; i++) params.push(`%${search}%`);
  }

  return {
    sql: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

function serializeValue(v) {
  if (v === undefined) return null;
  if (v === null) return null;
  if (v instanceof Date) return v;
  if (typeof v === "object") return JSON.stringify(v);
  return v;
}

export async function executeSql(plan, dbConfig = {}) {
  const pool = await getSqlPool(dbConfig);
  const table = sanitizeIdentifier(plan.resource);
  const { sql: whereSql, params } = buildWhereClause(plan.filters, plan.search, plan.searchFields);

  if (plan.action === "count") {
    const [rows] = await pool.query(`SELECT COUNT(*) AS total FROM \`${table}\` ${whereSql}`, params);
    return { data: [], total: Number(rows[0]?.total || 0) };
  }

  if (plan.action === "distinct") {
    const col = sanitizeFieldName(plan.sortField);
    const [rows] = await pool.query(
      `SELECT DISTINCT \`${col}\` AS val FROM \`${table}\` ${whereSql} LIMIT ?`,
      [...params, plan.limit]
    );
    const values = rows.map((r) => r.val);
    return { data: values, total: values.length };
  }

  if (plan.action === "get") {
    const q = plan.id
      ? { sql: `SELECT * FROM \`${table}\` WHERE _id = ? LIMIT 1`, p: [plan.id] }
      : { sql: `SELECT * FROM \`${table}\` ${whereSql} LIMIT 1`, p: params };
    const [rows] = await pool.query(q.sql, q.p);
    return { data: rows[0] || null, total: rows[0] ? 1 : 0 };
  }

  if (plan.action === "create") {
    const doc = plan.doc || {};
    const keys = Object.keys(doc).map(sanitizeFieldName).filter(Boolean);
    const cols = keys.map((k) => `\`${k}\``).join(", ");
    const placeholders = keys.map(() => "?").join(", ");
    const values = keys.map((k) => serializeValue(doc[k]));
    const [res] = await pool.query(
      `INSERT INTO \`${table}\` (${cols}) VALUES (${placeholders})`,
      values
    );
    return { data: { ...doc, insertId: res.insertId }, total: 1 };
  }

  if (plan.action === "insertMany") {
    const docs = plan.docs || [];
    if (docs.length === 0) return { data: [], total: 0 };
    const keys = Object.keys(docs[0]).map(sanitizeFieldName).filter(Boolean);
    const cols = keys.map((k) => `\`${k}\``).join(", ");
    const placeholders = docs.map(() => `(${keys.map(() => "?").join(", ")})`).join(", ");
    const values = docs.flatMap((d) => keys.map((k) => serializeValue(d[k])));
    const [res] = await pool.query(
      `INSERT INTO \`${table}\` (${cols}) VALUES ${placeholders}`,
      values
    );
    return { data: { insertedCount: res.affectedRows }, total: res.affectedRows };
  }

  if (plan.action === "update") {
    const doc = plan.doc || {};
    const keys = Object.keys(doc).map(sanitizeFieldName).filter((k) => k && k !== "_id");
    if (keys.length === 0) return { data: null, total: 0 };
    const setSql = keys.map((k) => `\`${k}\` = ?`).join(", ");
    const setParams = keys.map((k) => serializeValue(doc[k]));

    if (plan.id) {
      const [res] = await pool.query(`UPDATE \`${table}\` SET ${setSql} WHERE _id = ?`, [...setParams, plan.id]);
      return { data: { updated: res.affectedRows }, total: res.affectedRows };
    }
    const [res] = await pool.query(`UPDATE \`${table}\` SET ${setSql} ${whereSql}`, [...setParams, ...params]);
    return { data: { updated: res.affectedRows }, total: res.affectedRows };
  }

  if (plan.action === "delete") {
    if (plan.id) {
      const [res] = await pool.query(`DELETE FROM \`${table}\` WHERE _id = ?`, [plan.id]);
      return { data: { deleted: res.affectedRows }, total: res.affectedRows };
    }
    const [res] = await pool.query(`DELETE FROM \`${table}\` ${whereSql}`, params);
    return { data: { deleted: res.affectedRows }, total: res.affectedRows };
  }

  // Default: list
  const sortCol = sanitizeFieldName(plan.sortField) || "_id";
  const order = plan.sortDir === "asc" ? "ASC" : "DESC";
  const [rows] = await pool.query(
    `SELECT * FROM \`${table}\` ${whereSql} ORDER BY \`${sortCol}\` ${order} LIMIT ? OFFSET ?`,
    [...params, plan.limit, plan.skip]
  );
  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM \`${table}\` ${whereSql}`,
    params
  );
  return { data: rows, total: Number(countRows[0]?.total || 0) };
}

export async function inspectSqlSchema(dbConfig = {}) {
  const pool = await getSqlPool(dbConfig);
  const database = String(dbConfig.database).trim();
  const [cols] = await pool.query(
    `SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_KEY
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ?
     ORDER BY TABLE_NAME, ORDINAL_POSITION`,
    [database]
  );

  const schemas = {};
  for (const r of cols) {
    if (!schemas[r.TABLE_NAME]) schemas[r.TABLE_NAME] = { fields: {} };
    const dt = String(r.DATA_TYPE || "").toLowerCase();
    let neutral = "string";
    if (["int", "bigint", "smallint", "tinyint", "decimal", "float", "double"].includes(dt)) neutral = "decimal";
    else if (dt === "boolean") neutral = "boolean";
    else if (["date", "datetime", "timestamp"].includes(dt)) neutral = "date";
    else if (["json"].includes(dt)) neutral = "json";

    schemas[r.TABLE_NAME].fields[r.COLUMN_NAME] = {
      type: neutral,
      required: r.IS_NULLABLE === "NO",
      primary: r.COLUMN_KEY === "PRI",
      unique: r.COLUMN_KEY === "UNI",
    };
  }
  return schemas;
}

export async function pingSqlHealth() {
  return { activePools: poolMap.size };
}

export async function closeAllSqlPools() {
  for (const pool of poolMap.values()) {
    await pool.end().catch(() => {});
  }
  poolMap.clear();
  dbExistsCache.clear();
}
