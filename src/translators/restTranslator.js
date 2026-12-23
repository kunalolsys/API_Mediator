export function translateToRest(parsed, resCfg) {
  const query = new URLSearchParams();
  query.set("page", String(parsed.page));
  query.set("limit", String(parsed.limit));
  query.set("sort", `${parsed.sortDir === "desc" ? "-" : ""}${parsed.sortField}`);
  if (parsed.search) query.set("search", parsed.search);

  for (const f of parsed.filters) {
    query.append(`filter[${f.field}][${f.op}]`, Array.isArray(f.value) ? f.value.join(",") : String(f.value ?? ""));
  }

  return {
    ok: true,
    target: "rest",
    resource: resCfg.collection,
    action: parsed.action,
    endpoint: `/${parsed.resource}${parsed.id ? `/${parsed.id}` : ""}?${query.toString()}`,
    query: query.toString(),
  };
}
