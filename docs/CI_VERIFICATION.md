# CI verification

The `Quality and deployment smoke` GitHub Actions workflow runs on pushes, pull requests, and manual dispatch. It uses a disposable MongoDB service seeded with synthetic canonical records. The workflow does not connect to production MongoDB or run the manual migration command.

The workflow has separate `verify` and `cypress` jobs. Each has its own disposable MongoDB service and a dedicated `PortfolioFixture_*` database. The fixture check rejects existing collections, mismatched database names, and repeated seeds before the main fixture is loaded. Browser write checks read a random marker through the running app before owner login. Cypress covers the seven current public routes at 390, 768, and 1365 px, plus the Home carousel, skills scale, searchable filters, theme persistence, mobile navigation, contact dialog, and resume delivery. Owner browser tests create, edit, and delete projects, education, work, skills, certifications, and resumes; they reload listings and check public reads where applicable. PDF references use the synthetic seeded document. The maintained Playwright checks in `verify` retain deeper accessibility, passkey, PDF upload, and performance coverage. Both jobs must pass.

Checks include `npm ci`, typecheck, lint across application code and maintained scripts, tests, migration, and root configuration, unit tests, a high-severity npm dependency audit, a production build, standalone route smoke tests, rendered SEO checks, and browser checks at 390, 768, and 1365 px. The build runs before fixture seeding to catch accidental build-time data reads. Route smoke tests include the health endpoint and resume PDF/preview delivery. The browser matrix covers the Home carousel, searchable filters, contact dialog, mobile navigation, themes, reduced motion, focus, screen-reader names, CSP violations, overflow, and a real project image.

Performance reports include LCP, CLS, route JavaScript transfer, an interaction timing proxy, and MongoDB query timings against the disposable fixture. The interaction proxy is not field INP. The workflow also checks pinned container base digests, smokes the final runtime image, and scans OS and library vulnerabilities. Cypress saves screenshots on failure; video recording is opt-in. Reports are uploaded as `portfolio-quality-evidence`, and Cypress failure evidence is uploaded separately.

## Run Cypress locally

Use Node from `.nvmrc`, Docker, and Chrome. The local runner creates its own MongoDB container and named database, chooses loopback ports, builds the app, checks seeder rejection cases, seeds synthetic records, runs deployment smoke and Cypress, then removes the container. Child processes receive only the fixture settings and the system variables needed for tooling. Keys found in local `.env*` files are blanked before Next's build-time environment loading, so local migration, mail, and cloud credentials do not enter the fixture app. It refuses a remote app or database and verifies the app's fixture marker before owner writes:

```sh
npm run test:cypress:local
```

Run `npm run test:cypress:local -- --owner` to include the owner PDF browser check, or `npm run test:cypress:local -- --full` for typecheck, lint, unit tests, build, smoke, public and owner browser checks, passkey flow, and performance checks. Set `PORTFOLIO_CYPRESS_VIDEO=1` when a diagnostic video is needed. Failure screenshots and server logs are in `test-results/cypress`. The runner removes its container after success or failure; it does not touch the local developer database or production data.

The two CI jobs build independently so a browser fixture cannot influence compilation. This costs an additional build but lets both jobs start in parallel. Reconsider sharing a build artifact only after measuring the workflow on GitHub and confirming the artifact contains no environment-specific data or secrets.

The image optimizer derives the static portrait's Cloudinary tenant from the shared portrait asset, so preview and container builds use the same allowlist without a tenant variable. Unit tests cover migration transforms and the historical skill seed; running the copy against real data remains a separate operator action.

The repository pins Node 26.15.1 and rejects incompatible local npm installs. ESLint 9 and TypeScript 6 remain on their newest compatible majors because the installed Next.js ESLint stack does not yet accept ESLint 10 or TypeScript 7. Recheck those peer ranges with each Next.js update; do not bypass them with `--force` or `--legacy-peer-deps`.

The CI lab performance gate takes three cold samples per route at 390, 768, and 1440 px. Its absolute budgets are 2.5 seconds mobile LCP, 2 seconds tablet LCP, 1.5 seconds desktop LCP, 0.1 CLS, 200 ms interaction proxy, 400 KB route JavaScript, and 100 ms p95 for fixture database queries. These are release regression guards, not production field thresholds. Review the measurements and the deployment checklist in [RELEASE_REVIEW.md](RELEASE_REVIEW.md).
