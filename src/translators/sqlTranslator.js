function safeIdent(name) {
  return String(name).replace(/[^a-zA-Z0-9_]/g, "");
}

function buildWhere(parsed, resCfg, isPostgres = false) {
  const clauses = [];
  const params = [];
  const ph = () => (isPostgres ? `$${params.length + 1}` : "?");

  for (const f of parsed.filters) {
    const col = safeIdent(f.field === "_id" ? "id" : f.field);
    if (!col) continue;
    const { op, value } = f;

    if (op === "eq") {
      clauses.push(`\`${col}\` = ${ph()}`);
      params.push(value);
    } else if (op === "ne") {
      clauses.push(`\`${col}\` != ${ph()}`);
      params.push(value);
    } else if (op === "gt") {
      clauses.push(`\`${col}\` > ${ph()}`);
      params.push(value);
    } else if (op === "gte") {
      clauses.push(`\`${col}\` >= ${ph()}`);
      params.push(value);
    } else if (op === "lt") {
      clauses.push(`\`${col}\` < ${ph()}`);
      params.push(value);
    } else if (op === "lte") {
      clauses.push(`\`${col}\` <= ${ph()}`);
      params.push(value);
    } else if (op === "contains") {
      clauses.push(`\`${col}\` LIKE ${ph()}`);
      params.push(`%${value}%`);
    } else if (op === "in" || op === "nin") {
      const arr = Array.isArray(value) ? value : [value];
      if (!arr.length) continue;
      const placeholders = arr.map(() => {
        const p = ph();
        params.push(undefined); // placeholder reserved below
        return p;
      });
      // Replace reserved placeholders with real values
      for (let i = 0; i < arr.length; i++) {
        params[params.length - arr.length + i] = arr[i];
      }
      clauses.push(`\`${col}\` ${op === "nin" ? "NOT IN" : "IN"} (${placeholders.join(", ")})`);
    }
  }

  if (parsed.id && !parsed.filters.some((f) => f.field === "id" || f.field === "_id")) {
    clauses.push(`\`id\` = ${ph()}`);
    params.push(parsed.id);
  }

  return {
    whereSql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

export function translateToSql(parsed, resCfg, target = "mysql") {
  const isPostgres = target === "postgres";
  const table = safeIdent(resCfg.table);
  const sortCol = safeIdent(parsed.sortField === "_id" ? "id" : parsed.sortField) || "createdAt";
  const sortDir = parsed.sortDir === "asc" ? "ASC" : "DESC";
  const { whereSql, params } = buildWhere(parsed, resCfg, isPostgres);

  if (parsed.action === "count") {
    return {
      ok: true,
      target,
      table,
      action: "count",
      sql: `SELECT COUNT(*) AS total FROM \`${table}\` ${whereSql}`.trim(),
      params,
    };
  }

  if (parsed.action === "get") {
    return {
      ok: true,
      target,
      table,
      action: "get",
      sql: `SELECT * FROM \`${table}\` ${whereSql} LIMIT 1`.trim(),
      params,
    };
  }

  if (parsed.action === "create") {
    const keys = Object.keys(parsed.doc || {}).map(safeIdent).filter(Boolean);
    const vals = keys.map((k) => parsed.doc[k]);
    const phs = keys.map(() => "?").join(", ");
    return {
      ok: true,
      target,
      table,
      action: "create",
      sql: `INSERT INTO \`${table}\` (${keys.map((k) => `\`${k}\``).join(", ")}) VALUES (${phs})`,
      params: vals,
    };
  }

  if (parsed.action === "update") {
    const keys = Object.keys(parsed.doc || {}).map(safeIdent).filter(Boolean);
    const setSql = keys.map((k) => `\`${k}\` = ?`).join(", ");
    const setVals = keys.map((k) => parsed.doc[k]);
    return {
      ok: true,
      target,
      table,
      action: "update",
      sql: `UPDATE \`${table}\` SET ${setSql} ${whereSql}`.trim(),
      params: [...setVals, ...params],
    };
  }

  if (parsed.action === "delete") {
    return {
      ok: true,
      target,
      table,
      action: "delete",
      sql: `DELETE FROM \`${table}\` ${whereSql}`.trim(),
      params,
    };
  }

  return {
    ok: true,
    target,
    table,
    action: "list",
    sql: `SELECT * FROM \`${table}\` ${whereSql} ORDER BY \`${sortCol}\` ${sortDir} LIMIT ${parsed.limit} OFFSET ${parsed.skip}`.trim(),
    params,
  };
}
