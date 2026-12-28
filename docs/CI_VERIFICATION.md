# CI verification

The `Quality and deployment smoke` GitHub Actions workflow runs on pushes, pull requests, and manual dispatch. It uses a disposable MongoDB service seeded with synthetic canonical records. The workflow does not connect to production MongoDB or run the manual migration command.

The older Cypress specs in `src/cypress/e2e` are outside this workflow. They still target pre-refactor markup and are not a release gate; update or replace them before relying on `npm run cypress`. The maintained browser checks below use Playwright.

Checks include `npm ci`, typecheck, lint, unit tests, a high-severity npm dependency audit, a production build, standalone route smoke tests, rendered SEO checks, and browser checks at 390, 768, and 1365 px. The build runs before fixture seeding to catch accidental build-time data reads. Route smoke tests include the health endpoint and resume PDF/preview delivery. The browser matrix covers the Home carousel, searchable filters, contact dialog, mobile navigation, themes, reduced motion, focus, screen-reader names, CSP violations, overflow, and a real project image.

Performance reports include LCP, CLS, route JavaScript transfer, an interaction timing proxy, and MongoDB query timings against the disposable fixture. The interaction proxy is not field INP. The workflow also checks pinned container base digests, smokes the final runtime image, and scans OS and library vulnerabilities. Screenshots and reports are uploaded as `portfolio-quality-evidence`.

The image optimizer derives the static portrait's Cloudinary tenant from the shared portrait asset, so preview and container builds use the same allowlist without a tenant variable. Unit tests cover migration transforms and the historical skill seed; running the copy against real data remains a separate operator action.

The repository pins Node 26.15.1 and rejects incompatible local npm installs. ESLint 9 and TypeScript 6 remain on their newest compatible majors because the installed Next.js ESLint stack does not yet accept ESLint 10 or TypeScript 7. Recheck those peer ranges with each Next.js update; do not bypass them with `--force` or `--legacy-peer-deps`.

The CI lab performance gate takes three cold samples per route at 390, 768, and 1440 px. Its absolute budgets are 2.5 seconds mobile LCP, 2 seconds tablet LCP, 1.5 seconds desktop LCP, 0.1 CLS, 200 ms interaction proxy, 400 KB route JavaScript, and 100 ms p95 for fixture database queries. These are release regression guards, not production field thresholds. Review the measurements and the deployment checklist in [RELEASE_REVIEW.md](RELEASE_REVIEW.md).
