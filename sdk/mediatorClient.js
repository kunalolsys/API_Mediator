// Plug-and-Play Universal SDK for ANY Node/Express Project
export class MediatorClient {
  constructor(env = process.env) {
    this.baseUrl = String(env.MEDIATOR_URL || "http://localhost:4000").replace(/\/$/, "");
    this.apiKey = env.MEDIATOR_API_KEY || "";
    this.target = String(env.DB_TARGET || "mongodb").toLowerCase();
    this.dbConfig =
      this.target === "mysql" || this.target === "sql"
        ? {
            host: env.DB_HOST || "127.0.0.1",
            port: Number(env.DB_PORT || 3306),
            user: env.DB_USER || "root",
            password: env.DB_PASSWORD || "",
            database: env.DB_NAME,
          }
        : {
            uri: env.MONGO_URI || "mongodb://127.0.0.1:27017",
            dbName: env.DB_NAME,
          };
  }

  async call(path, payload = {}) {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.apiKey ? { "x-api-key": this.apiKey } : {}),
      },
      body: JSON.stringify({
        target: this.target,
        dbConfig: this.dbConfig,
        ...payload,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) throw new Error(json.error || `Mediator HTTP ${res.status}`);
    return json;
  }

  inspect() { return this.call("/inspect-schema"); }
  sync(schemas) { return this.call("/sync-schema", { schemas }); }
  syncBetween(opts) { return this.call("/sync-between-dbs", opts); }
  query(resource, action = "list", opts = {}) {
    return this.call("/execute", { resource, action, ...opts });
  }
}
