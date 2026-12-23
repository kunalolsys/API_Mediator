import { MongoClient, ObjectId } from "mongodb";
import { mediatorEnv } from "../../config/env.js";

let client = null;
let dbInstance = null;

async function getDb() {
  if (!dbInstance) {
    if (!mediatorEnv.mongoUri) {
      throw new Error("MONGO_URI is not configured in mediator .env");
    }
    client = new MongoClient(mediatorEnv.mongoUri);
    await client.connect();
    dbInstance = client.db(mediatorEnv.mongoDbName || undefined);
  }
  return dbInstance;
}

function maybeObjectId(v) {
  return typeof v === "string" && /^[a-f\d]{24}$/i.test(v) ? new ObjectId(v) : v;
}

export async function executeMongo(op) {
  const db = await getDb();
  const col = db.collection(op.collection);

  const filter = { ...(op.filter || {}) };
  if (typeof filter._id === "string") {
    filter._id = maybeObjectId(filter._id);
  }

  if (op.action === "count") {
    const total = await col.countDocuments(filter);
    return { total, data: [{ total }] };
  }
  if (op.action === "get") {
    const doc = await col.findOne(filter);
    return { data: doc };
  }
  if (op.action === "create") {
    const res = await col.insertOne(op.doc || {});
    return { data: { insertedId: res.insertedId } };
  }
  if (op.action === "insertMany") {
    const res = await col.insertMany(op.docs || []);
    return { data: { insertedCount: res.insertedCount } };
  }
  if (op.action === "update") {
    const res = await col.updateMany(filter, { $set: op.doc || {} });
    return { data: { matchedCount: res.matchedCount, modifiedCount: res.modifiedCount } };
  }
  if (op.action === "delete") {
    const res = await col.deleteMany(filter);
    return { data: { deletedCount: res.deletedCount } };
  }

  const data = await col
    .find(filter)
    .sort(op.sort || { createdAt: -1 })
    .skip(op.skip || 0)
    .limit(op.limit || 25)
    .toArray();
  return { data };
}
