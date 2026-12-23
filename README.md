# Universal API Query Mediator (v4.0.0)

Translate **and** execute queries across **MongoDB**, **MySQL**, **Postgres**, **SQL**, and **REST** using one unified JSON payload.

## Quick Start
1. Copy `.env.example` to `.env` and fill in your DB credentials.
2. Install dependencies:
   ```bash
   npm install
   ```
3. (Optional) Import `sql/himaira_mysql_schema.sql` into MySQL for quick testing.
4. Start the server:
   ```bash
   npm start
   ```

## Endpoints
- `GET  /health` — Public health check
- `GET  /policy` — View active target policy
- `GET  /resources` — List registered resources
- `POST /mediate` — Translate query only (Mongo / SQL / REST)
- `POST /mediate/batch` — Batch translate (up to 50)
- `POST /execute` — Translate **and execute** directly against MongoDB or MySQL
