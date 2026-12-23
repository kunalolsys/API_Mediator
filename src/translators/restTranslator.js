export function toRestOperation(parsed, cfg) {
  const basePath = `/api/${parsed.resource}`;
  const query = { page: parsed.page, limit: parsed.limit };
  if (parsed.search) query.search = parsed.search;
  for (const f of parsed.filters) {
    query[`filter[${f.field}]`] = f.value;
  }

  const methodMap = {
    list: "GET",
    get: "GET",
    count: "GET",
    distinct: "GET",
    create: "POST",
    insertMany: "POST",
    update: "PATCH",
    delete: "DELETE",
  };

  return {
    target: "rest",
    method: methodMap[parsed.action] || "GET",
    path: parsed.id ? `${basePath}/${encodeURIComponent(parsed.id)}` : basePath,
    query,
    body: parsed.doc || (parsed.docs.length ? { rows: parsed.docs } : undefined),
    collection: cfg.collection,
  };
}
