import { getSqlPool, inspectSqlSchema } from "../executors/sqlExecutor.js";
import { getMongoDb, inspectMongoSchema } from "../executors/mongoExecutor.js";
import { sanitizeFieldName, sanitizeIdentifier } from "../utils/sanitize.js";

function mapNeutralToSqlType(meta = {}) {
  const t = String(meta.type || "string").toLowerCase();
  if (meta.primary) return "VARCHAR(64) PRIMARY KEY";
  if (t === "decimal" || t === "number") return "DOUBLE";
  if (t === "boolean") return "TINYINT(1)";
  if (t === "date") return "DATETIME";
  if (t === "json" || t === "array") return "JSON";
  return meta.unique ? "VARCHAR(191)" : "TEXT";
}

function deduplicateFields(rawFields = {}) {
  const seen = new Map();
  for (const [rawName, meta] of Object.entries(rawFields)) {
    const clean = sanitizeFieldName(rawName);
    if (!clean || seen.has(clean)) continue;
    seen.set(clean, meta || { type: "string" });
  }
  return seen;
}

export async function syncSchemaToTarget({ target, dbConfig, schemas = {} }) {
  const norm = String(target || "").toLowerCase();
  const report = {};

  if (norm === "mysql" || norm === "sql") {
    const pool = await getSqlPool(dbConfig);
    const dbName = String(dbConfig.database).trim();

    for (const [rawTable, def] of Object.entries(schemas)) {
      const table = sanitizeIdentifier(rawTable);
      if (!table) continue;
      const fields = deduplicateFields(def?.fields || {});
      if (!fields.has("_id")) {
        fields.set("_id", { type: "string", primary: true, required: true });
      }

      // Check existing columns
      const [existingCols] = await pool.query(
        "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?",
        [dbName, table]
      );
      const existingSet = new Set(existingCols.map((r) => r.COLUMN_NAME));

      if (existingSet.size === 0) {
        const colDefs = [];
        for (const [col, meta] of fields.entries()) {
          let sqlDef = `\`${col}\` ${mapNeutralToSqlType(meta)}`;
          if (meta.unique && !meta.primary && !["json", "array"].includes(String(meta.type))) {
            sqlDef += " UNIQUE";
          }
          colDefs.push(sqlDef);
        }
        await pool.query(`CREATE TABLE IF NOT EXISTS \`${table}\` (${colDefs.join(", ")}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        report[table] = { action: "created", columns: colDefs.length };
      } else {
        const added = [];
        for (const [col, meta] of fields.entries()) {
          if (existingSet.has(col)) continue;
          await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${col}\` ${mapNeutralToSqlType(meta)}`);
          added.push(col);
        }
        report[table] = { action: added.length ? "altered" : "unchanged", addedColumns: added };
      }
    }
    return { target: "mysql", report };
  }

  if (norm === "mongodb" || norm === "mongo") {
    const db = await getMongoDb(dbConfig);
    const existing = await db.listCollections().toArray();
    const existingNames = new Set(existing.map((c) => c.name));

    for (const [rawCol, def] of Object.entries(schemas)) {
      const colName = sanitizeIdentifier(rawCol);
      if (!colName) continue;

      if (!existingNames.has(colName)) {
        await db.createCollection(colName);
        report[colName] = { action: "created", indexes: [] };
      } else {
        report[colName] = { action: "exists", indexes: [] };
      }

      const fields = deduplicateFields(def?.fields || {});
      for (const [fName, meta] of fields.entries()) {
        if (meta.unique && fName !== "_id") {
          try {
            await db.collection(colName).createIndex({ [fName]: 1 }, { unique: true });
            report[colName].indexes.push(fName);
          } catch {
            // Skip duplicate index errors safely
          }
        }
      }
    }
    return { target: "mongodb", report };
  }

  const err = new Error(`Unsupported sync target '${target}'.`);
  err.status = 400;
  throw err;
}

export async function syncSchemaBetweenDbs({ sourceTarget, sourceDbConfig, destTarget, destDbConfig, tableMap = {} }) {
  const srcNorm = String(sourceTarget || "").toLowerCase();
  const sourceSchemas =
    srcNorm === "mysql" || srcNorm === "sql"
      ? await inspectSqlSchema(sourceDbConfig)
      : await inspectMongoSchema(sourceDbConfig);

  const mappedSchemas = {};
  for (const [tbl, def] of Object.entries(sourceSchemas)) {
    const destName = tableMap[tbl] || tbl;
    mappedSchemas[destName] = def;
  }

  return syncSchemaToTarget({ target: destTarget, dbConfig: destDbConfig, schemas: mappedSchemas });
}
