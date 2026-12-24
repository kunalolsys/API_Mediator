import { MongoClient } from "mongodb";
import { mediatorEnv } from "../config/env.js";
import { escapeRegex, sanitizeIdentifier } from "../utils/sanitize.js";

const clientMap = new Map();
const dbExistsCache = new Map();

export async function getMongoDb(dbConfig = {}) {
  const uri = String(dbConfig.uri || "mongodb://127.0.0.1:27017").trim();
  const dbName = String(dbConfig.dbName || "").trim();

  if (!dbName) {
    const err = new Error("MongoDB dbName is required in dbConfig.dbName (auto-DB creation disabled).");
    err.status = 400;
    err.code = "DB_NAME_REQUIRED";
    throw err;
  }

  if (!clientMap.has(uri)) {
    const client = new MongoClient(uri, { maxPoolSize: 10 });
    await client.connect();
    clientMap.set(uri, client);
  }
  const client = clientMap.get(uri);

  // Strict DB existence check (cached with TTL)
  const cacheKey = `${uri}::${dbName}`;
  const cached = dbExistsCache.get(cacheKey);
  if (!cached || Date.now() - cached.ts > mediatorEnv.dbCheckCacheTtlMs) {
    const admin = client.db("admin").admin();
    const { databases } = await admin.listDatabases({ nameOnly: true });
    const exists = databases.some((d) => d.name === dbName);
    if (!exists) {
      const err = new Error(`MongoDB database '${dbName}' does not exist. Create it manually first (autoDbCreation=false).`);
      err.status = 404;
      err.code = "DB_NOT_FOUND";
      throw err;
    }
    dbExistsCache.set(cacheKey, { ts: Date.now() });
  }

  return client.db(dbName);
}

function buildMongoFilter(filters = [], search = "", searchFields = []) {
  const query = {};
  for (const f of filters) {
    const { field, op, value } = f;
    if (op === "eq") query[field] = value;
    else if (op === "ne") query[field] = { $ne: value };
    else if (op === "gt") query[field] = { $gt: value };
    else if (op === "gte") query[field] = { $gte: value };
    else if (op === "lt") query[field] = { $lt: value };
    else if (op === "lte") query[field] = { $lte: value };
    else if (op === "in") query[field] = { $in: Array.isArray(value) ? value : [value] };
    else if (op === "nin") query[field] = { $nin: Array.isArray(value) ? value : [value] };
    else if (op === "contains") query[field] = { $regex: escapeRegex(value), $options: "i" };
    else if (op === "startsWith") query[field] = { $regex: `^${escapeRegex(value)}`, $options: "i" };
    else if (op === "endsWith") query[field] = { $regex: `${escapeRegex(value)}$`, $options: "i" };
  }

  if (search && searchFields.length > 0) {
    const regex = new RegExp(escapeRegex(search), "i");
    const orList = searchFields.map((sf) => ({ [sf]: regex }));
    if (query.$or) {
      query.$and = [{ $or: query.$or }, { $or: orList }];
      delete query.$or;
    } else {
      query.$or = orList;
    }
  }
  return query;
}

export async function executeMongo(plan, dbConfig = {}) {
  const db = await getMongoDb(dbConfig);
  const col = db.collection(sanitizeIdentifier(plan.resource));
  const filter = buildMongoFilter(plan.filters, plan.search, plan.searchFields);
  const sort = { [plan.sortField || "createdAt"]: plan.sortDir === "asc" ? 1 : -1 };

  if (plan.action === "count") {
    const total = await col.countDocuments(filter);
    return { data: [], total };
  }
  if (plan.action === "distinct") {
    const values = await col.distinct(plan.sortField, filter);
    return { data: values, total: values.length };
  }
  if (plan.action === "get") {
    const doc = await col.findOne(plan.id ? { _id: plan.id } : filter);
    return { data: doc, total: doc ? 1 : 0 };
  }
  if (plan.action === "create") {
    const doc = { ...(plan.doc || {}), createdAt: new Date(), updatedAt: new Date() };
    const res = await col.insertOne(doc);
    return { data: { ...doc, _id: res.insertedId }, total: 1 };
  }
  if (plan.action === "insertMany") {
    const res = await col.insertMany(plan.docs || []);
    return { data: { insertedCount: res.insertedCount }, total: res.insertedCount };
  }
  if (plan.action === "update") {
    const res = await col.findOneAndUpdate(
      plan.id ? { _id: plan.id } : filter,
      { $set: { ...(plan.doc || {}), updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    return { data: res, total: res ? 1 : 0 };
  }
  if (plan.action === "delete") {
    const res = await col.findOneAndDelete(plan.id ? { _id: plan.id } : filter);
    return { data: res, total: res ? 1 : 0 };
  }

  const [rows, total] = await Promise.all([
    col.find(filter).sort(sort).skip(plan.skip).limit(plan.limit).toArray(),
    col.countDocuments(filter),
  ]);
  return { data: rows, total };
}

export async function inspectMongoSchema(dbConfig = {}) {
  const db = await getMongoDb(dbConfig);
  const cols = await db.listCollections().toArray();
  const schemas = {};

  for (const c of cols) {
    const sample = await db.collection(c.name).findOne({});
    const fields = {};
    if (sample) {
      for (const [k, v] of Object.entries(sample)) {
        if (k === "__v") continue;
        let type = "string";
        if (typeof v === "number") type = "decimal";
        else if (typeof v === "boolean") type = "boolean";
        else if (v instanceof Date) type = "date";
        else if (Array.isArray(v)) type = "array";
        else if (v && typeof v === "object") type = "json";
        fields[k] = { type, primary: k === "_id", required: k === "_id", unique: k === "_id" };
      }
    }
    schemas[c.name] = { fields };
  }
  return schemas;
}

export async function pingMongoHealth() {
  return { activeClients: clientMap.size };
}

export async function closeAllMongoPools() {
  for (const client of clientMap.values()) {
    await client.close().catch(() => {});
  }
  clientMap.clear();
  dbExistsCache.clear();
}
