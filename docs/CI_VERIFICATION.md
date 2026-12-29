# CI verification

The `Quality and deployment smoke` GitHub Actions workflow runs on pushes, pull requests, and manual dispatch. It uses a disposable MongoDB service seeded with synthetic canonical records. The workflow does not connect to production MongoDB or run the manual migration command.

The workflow has separate `verify` and `cypress` jobs. Each has its own disposable MongoDB service and seeds synthetic records after building. Cypress covers the seven current public routes at 390, 768, and 1365 px, plus the Home carousel, skills scale, searchable filters, theme persistence, mobile navigation, contact dialog, resume links, and representative owner project CRUD. The maintained Playwright checks in `verify` retain deeper accessibility, passkey, PDF, and performance coverage. Both jobs must pass.

Checks include `npm ci`, typecheck, lint, unit tests, a high-severity npm dependency audit, a production build, standalone route smoke tests, rendered SEO checks, and browser checks at 390, 768, and 1365 px. The build runs before fixture seeding to catch accidental build-time data reads. Route smoke tests include the health endpoint and resume PDF/preview delivery. The browser matrix covers the Home carousel, searchable filters, contact dialog, mobile navigation, themes, reduced motion, focus, screen-reader names, CSP violations, overflow, and a real project image.

Performance reports include LCP, CLS, route JavaScript transfer, an interaction timing proxy, and MongoDB query timings against the disposable fixture. The interaction proxy is not field INP. The workflow also checks pinned container base digests, smokes the final runtime image, and scans OS and library vulnerabilities. Screenshots and reports are uploaded as `portfolio-quality-evidence`.

## Run Cypress locally

Use a disposable MongoDB instance on a nondefault loopback port. The fixture seeder refuses an existing portfolio collection, and the Cypress runner refuses remote hosts or a default local MongoDB port outside CI. These commands require Node from `.nvmrc`, Docker, and Chrome:

```sh
docker run -d --name portfolio-cypress-mongo -p 127.0.0.1:27019:27017 mongo:8.0
export PORTFOLIO_CI_FIXTURE=1 PORTFOLIO_LOCAL_FIXTURE=1 PORTFOLIO_CI_MONGO_PORT=27019
export PORTFOLIO_DB_NAME=PersonalPortfolio
export DB_CONN_STRING='mongodb://127.0.0.1:27019/?serverSelectionTimeoutMS=2000'
export JWT_SECRET='ci-only-fixture-key-at-least-thirty-two-bytes-long'
export ADMIN_USERNAME=ci-admin ADMIN_PASSWORD=ci-only-fixture-password
npm ci
npm run build
node scripts/seed-ci-portfolio.cjs
npm run start
```

In another terminal with the same exported variables, run `npm run cypress`. The app defaults to port 3000; set `CYPRESS_BASE_URL` if it uses another loopback port. To restart from a clean fixture, remove the container and repeat the commands. Cypress videos and failure screenshots are in `test-results/cypress`; CI uploads them on failure. Keep the local developer database and production credentials out of this fixture environment.

The image optimizer derives the static portrait's Cloudinary tenant from the shared portrait asset, so preview and container builds use the same allowlist without a tenant variable. Unit tests cover migration transforms and the historical skill seed; running the copy against real data remains a separate operator action.

The repository pins Node 26.15.1 and rejects incompatible local npm installs. ESLint 9 and TypeScript 6 remain on their newest compatible majors because the installed Next.js ESLint stack does not yet accept ESLint 10 or TypeScript 7. Recheck those peer ranges with each Next.js update; do not bypass them with `--force` or `--legacy-peer-deps`.

The CI lab performance gate takes three cold samples per route at 390, 768, and 1440 px. Its absolute budgets are 2.5 seconds mobile LCP, 2 seconds tablet LCP, 1.5 seconds desktop LCP, 0.1 CLS, 200 ms interaction proxy, 400 KB route JavaScript, and 100 ms p95 for fixture database queries. These are release regression guards, not production field thresholds. Review the measurements and the deployment checklist in [RELEASE_REVIEW.md](RELEASE_REVIEW.md).
