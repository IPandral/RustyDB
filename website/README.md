# RustyDB Website

Public-facing website, interactive REPL playground, benchmark explorer, and reference docs for **[RustyDB](https://github.com/IPandral/RustyDB)** (Apache-2.0, `v1.0.0`, built by Matthew Revill).

## Highlights

- **Multi-interface overview** — MySQL Wire Protocol v10 (`:3307`), Key-Value REPL, and Axum HTTPS REST API (`:8080`)
- **Interactive in-browser REPL** — Live `sql>` and `kv>` simulator with `JOIN`, `GROUP BY`, `EXPLAIN`, `CREATE INDEX`, and staged `BEGIN`/`COMMIT`/`ROLLBACK` transactions
- **Interactive System Architecture** — Clickable SVG pipeline linked directly to RustyDB's Rust source modules
- **Transparent Benchmark Explorer** — All 22 workloads from `benches/compare/results-0.3.0-beta-2026-06-21.csv` plus Criterion SQL optimization and nanosecond KV benchmarks
- **Multi-stack Quick Start & Reference Docs** — Build/Docker/MySQL/Python/Rust/REST/PITR snippets, SQL capabilities & limitations, 14 REST endpoints, 13 `RUSTYDB_*` environment variables, and Phases 1–6 roadmap

## Local Development

Run all commands inside the `website/` directory:

```bash
cd website
npm install
npm run dev
```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start local Vite dev server with HMR |
| `npm run typecheck` | Run TypeScript type checks (`tsc -b --noEmit`) |
| `npm test` | Run Vitest simulator and dataset unit tests |
| `npm run build` | Typecheck and build static production bundle into `website/dist/` |
| `npm run preview` | Preview the production build locally |

## Updating Content & Benchmarks

- Project copy, links, features, architecture metadata, quickstart snippets, REST endpoints, and env vars: `website/src/data/rustydb.ts`
- Wire-protocol, SQL optimization, and KV benchmark figures: `website/src/data/benchmarks.ts`

## Deployment (GitHub Pages)

The workflow at `../.github/workflows/pages.yml` automatically tests, builds, and deploys `website/dist/` to GitHub Pages whenever files under `website/**` or `.github/workflows/pages.yml` are pushed to `main` (or triggered manually via `workflow_dispatch`), without triggering `docker.yml` or `rust.yml`.

### Custom Domain (e.g. `rustydb.matthewrevill.dev`)

1. Add a DNS `CNAME` record for `rustydb` pointing to `ipandral.github.io`.
2. In **Settings → Pages**, enter `rustydb.matthewrevill.dev` under **Custom domain** and enable **Enforce HTTPS** once DNS verifies.
3. *(Optional)* Add `website/public/CNAME` containing `rustydb.matthewrevill.dev` so every build includes the `CNAME` file automatically.
