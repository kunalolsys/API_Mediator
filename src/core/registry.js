import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mediatorEnv } from "../../config/env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultCfgPath = path.join(__dirname, "../../config/resources.config.json");

let cachedRegistry = null;
let cachedPath = null;

function loadRegistry() {
  const targetPath = mediatorEnv.resourcesFile ? path.resolve(mediatorEnv.resourcesFile) : defaultCfgPath;
  if (cachedRegistry && cachedPath === targetPath) return cachedRegistry;
  const raw = fs.readFileSync(targetPath, "utf-8");
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid resources registry JSON");
  }
  cachedRegistry = parsed;
  cachedPath = targetPath;
  return cachedRegistry;
}

export function resolveResource(resource) {
  const reg = loadRegistry();
  const key = String(resource || "").trim();
  return Object.prototype.hasOwnProperty.call(reg, key) ? reg[key] : null;
}

export function listRegisteredResources() {
  const reg = loadRegistry();
  return Object.keys(reg);
}
