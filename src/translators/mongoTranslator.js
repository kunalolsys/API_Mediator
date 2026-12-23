function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function translateToMongo(parsed, resCfg) {
  const filter = {};

  for (const f of parsed.filters) {
    const { field, op, value } = f;
    if (op === "eq") filter[field] = value;
    else if (op === "ne") filter[field] = { $ne: value };
    else if (op === "gt") filter[field] = { ...(filter[field] || {}), $gt: value };
    else if (op === "gte") filter[field] = { ...(filter[field] || {}), $gte: value };
    else if (op === "lt") filter[field] = { ...(filter[field] || {}), $lt: value };
    else if (op === "lte") filter[field] = { ...(filter[field] || {}), $lte: value };
    else if (op === "in") filter[field] = { $in: Array.isArray(value) ? value : [value] };
    else if (op === "nin") filter[field] = { $nin: Array.isArray(value) ? value : [value] };
    else if (op === "contains" && typeof value === "string") {
      filter[field] = { $regex: escapeRegex(value), $options: "i" };
    }
  }

  if (parsed.id && filter._id === undefined) {
    filter._id = parsed.id;
  }

  if (parsed.search && Array.isArray(resCfg.allowedFilters)) {
    const regex = { $regex: escapeRegex(parsed.search), $options: "i" };
    const orClauses = resCfg.allowedFilters
      .filter((k) => k !== "_id" && k !== "id" && k !== "createdAt")
      .map((k) => ({ [k]: regex }));
    if (orClauses.length) {
      filter.$or = orClauses;
    }
  }

  return {
    ok: true,
    target: "mongodb",
    collection: resCfg.collection,
    action: parsed.action,
    filter,
    doc: parsed.doc,
    docs: parsed.docs,
    sort: { [parsed.sortField]: parsed.sortDir === "asc" ? 1 : -1 },
    skip: parsed.skip,
    limit: parsed.limit,
    page: parsed.page,
  };
}
