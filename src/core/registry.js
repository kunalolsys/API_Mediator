import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { mediatorEnv } from "../../config/env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultFile = path.resolve(__dirname, "../../config/resources.config.json");

let registryCache = {};

function loadRegistry() {
  const targetFile = mediatorEnv.resourcesFile
    ? path.resolve(mediatorEnv.resourcesFile)
    : defaultFile;
  try {
    const raw = fs.readFileSync(targetFile, "utf-8");
    registryCache = JSON.parse(raw);
  } catch (err) {
    console.error("[Mediator Registry] Failed to load:", targetFile, err.message);
    registryCache = {};
  }
}

loadRegistry();

export function getResourceConfig(resource) {
  if (!resource) return null;
  if (registryCache[resource]) return registryCache[resource];
  // Stateless fallback: allow dynamic resources even if not pre-listed
  const safeName = String(resource).replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeName) return null;
  return {
    collection: safeName,
    table: safeName.replace(/-/g, "_"),
    allowedFilters: null,
    allowedSort: null,
    dynamic: true,
  };
}

export function listRegisteredResources() {
  return Object.entries(registryCache).map(([name, cfg]) => ({
    name,
    collection: cfg.collection,
    table: cfg.table,
    allowedFilters: cfg.allowedFilters || [],
    allowedSort: cfg.allowedSort || [],
  }));
}
