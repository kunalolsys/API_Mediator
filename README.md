# Universal API Query Mediator v4 (Final Stateless Edition)

A complete, standalone, **zero-DB-config** query mediator service. Any project (Node.js, PHP, Python, etc.) can dynamically select its target database (`mongodb`, `mysql`, `postgres`, `sql`, `rest`) and send its own `dbConfig` per request — without ever editing or restarting the mediator.

## Quick Start
```bash
npm install
npm start
```
Server runs on `http://localhost:4000` (health check: `GET /health`).

## Endpoints
- `GET /health` — Public health check
- `GET /policy` — Current target policy (requires `x-api-key`)
- `GET /resources` — Registered resources (requires `x-api-key`)
- `POST /mediate` — Translate query without executing
- `POST /mediate/batch` — Translate up to 50 queries in one call
- `POST /execute` — Translate & execute live against MongoDB or MySQL using request `dbConfig`

## Example: MySQL
```json
{
  "resource": "users",
  "action": "list",
  "target": "mysql",
  "limit": 10,
  "dbConfig": {
    "host": "127.0.0.1",
    "port": 3307,
    "user": "root",
    "password": "",
    "database": "himaira_erp"
  }
}
```

## Example: MongoDB
```json
{
  "resource": "users",
  "action": "list",
  "target": "mongodb",
  "limit": 10,
  "dbConfig": {
    "uri": "mongodb://127.0.0.1:27017",
    "dbName": "twm"
  }
}
```
