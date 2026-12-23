const SQL_IDENT_RE = /^[A-Za-z0-9_]+$/;

function toSqlColumn(field, cfg) {
  const mapped = field === "_id" || field === "id" ? cfg.sqlPrimaryKey || "id" : field.replace(/\./g, "_");
  return SQL_IDENT_RE.test(mapped) ? mapped : null;
}

function normalizeSqlValue(v) {
  if (typeof v === "boolean") return v ? 1 : 0;
  return v;
}

export function toSqlOperation(parsed, cfg, dialect = "mysql") {
  const allowed = new Set(cfg.allowedFilters || []);
  const pk = cfg.sqlPrimaryKey || "id";
  const quote = dialect === "postgres" ? '"' : "`";
  const placeholder = (idx) => (dialect === "postgres" ? `$${idx}` : "?");

  const clauses = [];
  const params = [];

  if (parsed.id !== undefined && ["get", "update", "delete"].includes(parsed.action)) {
    params.push(parsed.id);
    clauses.push(`${quote}${pk}${quote} = ${placeholder(params.length)}`);
  }

  const safeFilters = parsed.filters.filter(
    (f) => ["locationId", "userId", "isDeleted"].includes(f.field) || allowed.has(f.field)
  );

  for (const f of safeFilters) {
    const col = toSqlColumn(f.field, cfg);
    if (!col) continue;
    if (f.op === "in" && Array.isArray(f.value) && f.value.length) {
      const ph = f.value.map((v) => {
        params.push(normalizeSqlValue(v));
        return placeholder(params.length);
      });
      clauses.push(`${quote}${col}${quote} IN (${ph.join(",")})`);
    } else if (f.op === "contains") {
      params.push(`%${String(f.value ?? "")}%`);
      clauses.push(`${quote}${col}${quote} LIKE ${placeholder(params.length)}`);
    } else {
      const op = { eq: "=", ne: "!=", gt: ">", gte: ">=", lt: "<", lte: "<=" }[f.op] || "=";
      params.push(normalizeSqlValue(f.value));
      clauses.push(`${quote}${col}${quote} ${op} ${placeholder(params.length)}`);
    }
  }

  if (parsed.search && !["create", "update", "delete", "insertMany"].includes(parsed.action)) {
    const searchFields = (cfg.allowedFilters || [])
      .filter((k) => !["_id", "id", "locationId", "userId", "isActive", "isDeleted"].includes(k))
      .map((k) => toSqlColumn(k, cfg))
      .filter(Boolean);

    if (searchFields.length) {
      const orParts = searchFields.map((col) => {
        params.push(`%${parsed.search}%`);
        return `${quote}${col}${quote} LIKE ${placeholder(params.length)}`;
      });
      clauses.push(`(${orParts.join(" OR ")})`);
    }
  }

  const whereSql = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
  const tableRef = `${quote}${cfg.table}${quote}`;
  let sql = "";

  if (parsed.action === "count") {
    sql = `SELECT COUNT(*) AS total FROM ${tableRef}${whereSql}`;
  } else if (parsed.action === "create") {
    const doc = parsed.doc || {};
    const keys = Object.keys(doc).filter((k) => SQL_IDENT_RE.test(k));
    if (!keys.length) throw new Error("doc object is required for create action");
    const cols = keys.map((k) => `${quote}${k}${quote}`).join(", ");
    const vals = keys.map((k) => {
      params.push(normalizeSqlValue(doc[k]));
      return placeholder(params.length);
    });
    sql = `INSERT INTO ${tableRef} (${cols}) VALUES (${vals.join(", ")})`;
  } else if (parsed.action === "insertMany") {
    const docs = parsed.docs || [];
    if (!docs.length) throw new Error("docs array is required for insertMany action");
    const keys = Object.keys(docs[0] || {}).filter((k) => SQL_IDENT_RE.test(k));
    if (!keys.length) throw new Error("Valid columns required for insertMany");
    const cols = keys.map((k) => `${quote}${k}${quote}`).join(", ");
    const rowGroups = docs.map((d) => {
      const ph = keys.map((k) => {
        params.push(normalizeSqlValue(d[k] ?? null));
        return placeholder(params.length);
      });
      return `(${ph.join(", ")})`;
    });
    sql = `INSERT INTO ${tableRef} (${cols}) VALUES ${rowGroups.join(", ")}`;
  } else if (parsed.action === "update") {
    const doc = parsed.doc || {};
    const keys = Object.keys(doc).filter((k) => SQL_IDENT_RE.test(k) && k !== pk);
    if (!keys.length) throw new Error("doc fields are required for update action");
    const setParams = [];
    const sets = keys.map((k) => {
      setParams.push(normalizeSqlValue(doc[k]));
      return `${quote}${k}${quote} = ${placeholder(setParams.length)}`;
    });
    const mergedParams = [...setParams, ...params];
    params.length = 0;
    params.push(...mergedParams);
    sql = `UPDATE ${tableRef} SET ${sets.join(", ")}${whereSql}`;
  } else if (parsed.action === "delete") {
    sql = `DELETE FROM ${tableRef}${whereSql}`;
  } else if (parsed.action === "get") {
    sql = `SELECT * FROM ${tableRef}${whereSql} LIMIT 1`;
  } else {
    const allowedSort = new Set(cfg.allowedSort || ["createdAt"]);
    const orderParts = parsed.sort
      .filter((s) => allowedSort.has(s.field))
      .map((s) => ({ col: toSqlColumn(s.field, cfg), dir: s.dir === "asc" ? "ASC" : "DESC" }))
      .filter((x) => x.col)
      .map((x) => `${quote}${x.col}${quote} ${x.dir}`);
    const orderBy = orderParts.length ? orderParts.join(", ") : `${quote}${pk}${quote} DESC`;
    sql = `SELECT * FROM ${tableRef}${whereSql} ORDER BY ${orderBy} LIMIT ${parsed.limit} OFFSET ${parsed.skip}`;
  }

  return {
    target: dialect,
    table: cfg.table,
    action: parsed.action,
    sql,
    params,
    page: parsed.page,
    limit: parsed.limit,
  };
}
