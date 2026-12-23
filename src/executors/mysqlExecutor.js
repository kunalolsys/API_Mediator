import mysql from "mysql2/promise";
import { mediatorEnv } from "../../config/env.js";

let pool = null;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...mediatorEnv.mysql,
      waitForConnections: true,
      connectionLimit: 10,
    });
  }
  return pool;
}

export async function executeMysql(op) {
  const db = getPool();
  const [result] = await db.execute(op.sql, op.params);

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
    return { data: { insertedId: result.insertId, affectedRows: result.affectedRows } };
  }
  return { data: { affectedRows: result.affectedRows } };
}
