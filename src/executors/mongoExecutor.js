import { MongoClient, ObjectId } from "mongodb";
import { mediatorEnv } from "../../config/env.js";

const clientPool = new Map();

async function getDb(dbConfig = {}) {
  const safeCfg = dbConfig && typeof dbConfig === "object" ? dbConfig : {};
  const uri = String(safeCfg.uri || mediatorEnv.mongoUri || "").trim();
  const dbName = String(safeCfg.dbName || mediatorEnv.mongoDbName || "").trim();

  if (!uri) {
    const err = new Error("Missing dbConfig.uri in request payload");
    err.status = 400;
    err.code = "MISSING_DB_CONFIG";
    throw err;
  }

  // 1. Refuse to fall back to default 'test' DB
  if (!dbName) {
    const err = new Error(
      "Missing dbConfig.dbName — refusing to fall back to default 'test' database",
    );
    err.status = 400;
    err.code = "MISSING_DB_NAME";
    throw err;
  }

  let client = clientPool.get(uri);
  if (!client) {
    client = new MongoClient(uri, {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    await client.connect();
    clientPool.set(uri, client);
  }

  // 2. Block auto-creation: verify DB already exists on MongoDB server
  const { databases } = await client.db().admin().listDatabases();
  const exists = databases.some((d) => d.name === dbName);

  if (!exists) {
    const err = new Error(
      `Database '${dbName}' does not exist in MongoDB. Auto-creation is disabled.`,
    );
    err.status = 404;
    err.code = "DB_NOT_FOUND";
    throw err;
  }

  return client.db(dbName);
}

function maybeObjectId(v) {
  return typeof v === "string" && /^[a-f\d]{24}$/i.test(v)
    ? new ObjectId(v)
    : v;
}

function normalizeFilter(rawFilter = {}) {
  const filter = {
    ...(rawFilter && typeof rawFilter === "object" ? rawFilter : {}),
  };
  if (typeof filter._id === "string") {
    filter._id = maybeObjectId(filter._id);
  } else if (filter._id && typeof filter._id === "object") {
    if (Array.isArray(filter._id.$in)) {
      filter._id.$in = filter._id.$in.map(maybeObjectId);
    }
    if (Array.isArray(filter._id.$nin)) {
      filter._id.$nin = filter._id.$nin.map(maybeObjectId);
    }
  }
  return filter;
}

export async function executeMongo(op, dbConfig = {}) {
  if (!op?.collection) {
    const err = new Error("Missing collection name in execution plan");
    err.status = 400;
    throw err;
  }

  const db = await getDb(dbConfig);
  const col = db.collection(op.collection);
  const filter = normalizeFilter(op.filter);

  if (op.action === "count") {
    const total = await col.countDocuments(filter);
    return { total, data: [{ total }] };
  }
  if (op.action === "get") {
    const doc = await col.findOne(filter);
    return { data: doc || null };
  }
  if (op.action === "create") {
    const res = await col.insertOne(
      op.doc && typeof op.doc === "object" ? op.doc : {},
    );
    return { data: { insertedId: res.insertedId } };
  }
  if (op.action === "insertMany") {
    const docs = Array.isArray(op.docs) ? op.docs : [];
    if (!docs.length) return { data: { insertedCount: 0 } };
    const res = await col.insertMany(docs);
    return { data: { insertedCount: res.insertedCount } };
  }
  if (op.action === "update") {
    const res = await col.updateMany(filter, {
      $set: op.doc && typeof op.doc === "object" ? op.doc : {},
    });
    return {
      data: {
        matchedCount: res.matchedCount,
        modifiedCount: res.modifiedCount,
      },
    };
  }
  if (op.action === "delete") {
    const res = await col.deleteMany(filter);
    return { data: { deletedCount: res.deletedCount } };
  }

  const data = await col
    .find(filter)
    .sort(op.sort || { createdAt: -1 })
    .skip(Math.max(0, Number(op.skip || 0)))
    .limit(Math.max(1, Math.min(500, Number(op.limit || 25))))
    .toArray();
  return { data };
}

export async function closeAllMongoPools() {
  for (const client of clientPool.values()) {
    await client.close().catch(() => {});
  }
  clientPool.clear();
}
