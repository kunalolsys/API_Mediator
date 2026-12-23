export class UniversalMediatorClient {
  constructor({ baseUrl, apiKey = "", timeoutMs = 8000 }) {
    this.baseUrl = String(baseUrl || "http://localhost:4000").replace(/\/$/, "");
    this.apiKey = apiKey;
    this.timeoutMs = timeoutMs;
  }

  async _post(path, payload) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const headers = { "Content-Type": "application/json" };
      if (this.apiKey) headers["x-api-key"] = this.apiKey;
      const res = await fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `Mediator HTTP ${res.status}`);
      }
      return json;
    } finally {
      clearTimeout(timer);
    }
  }

  convert(payload) {
    return this._post("/mediate", payload);
  }

  execute(payload) {
    return this._post("/execute", payload);
  }
}
