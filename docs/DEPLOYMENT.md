# Hosting the portfolio

The application is a Next.js Node server backed by MongoDB. Vercel is one hosting option; the standalone build and Dockerfile support a VM, container platform, or cloud service that runs long-lived Node processes. The application does not run its data migrations at startup.

## Requirements shared by every host

- Node.js 22.23.5 and npm for a source or standalone build, or a container runtime for the Docker image. Provide HTTPS at the public edge. The Node server can listen on HTTP behind a trusted TLS reverse proxy.
- A reachable MongoDB database with the canonical `project`, `certification`, `education`, `work`, `resume`, `skill`, and `pdfData` collections. The application currently accepts the database name `PersonalPortfolio` or a named development copy matching `PersonalPortfolioDev_YYYYMMDD_XXXXXXXX`. An empty database is useful for development, but `/api/health` returns 503 until the required collections exist.
- A database user able to read and write portfolio records and create indexes for sessions, rate limits, metrics, and operational checks. Use a separate, least-privilege account for each environment. Data copy and migration commands are manual; see [document storage](DOCUMENT_STORAGE.md).
- Secret values supplied by the host's environment or secret manager. Use [`.env-template`](../.env-template) as the variable inventory, not as a production credential file. The minimum application configuration is `DB_CONN_STRING`, `JWT_SECRET`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD`. Configure `ADMIN_PASSKEY_ORIGIN` and `ADMIN_PASSKEY_RP_ID` before enrolling passkeys. Contact mail, Cloudinary admin uploads, alert mail, and the scheduled integrity check need the corresponding variables in the template.
- Outbound access to MongoDB and, when used, Gmail SMTP, Cloudinary, and the public services displayed on the site. The public `/api/health` endpoint checks database readiness; the owner Analytics page shows configuration and scheduled integrity status.

Production cookies require HTTPS in the browser. `ADMIN_PASSKEY_ORIGIN` must be the exact public HTTPS origin, such as `https://portfolio.example.com`, and `ADMIN_PASSKEY_RP_ID` its hostname, such as `portfolio.example.com`. Keep the public host stable after enrolling passkeys. At a reverse proxy, preserve the external host and origin for same-origin checks. Do not expose the Node port directly if you configure `TRUSTED_CLIENT_IP_HEADER`; the proxy must overwrite that header with one validated address.

## Vercel

Import the repository as a Next.js project and set production and preview variables in the Vercel project environment settings. Vercel builds the source; it does not use the Dockerfile. Set the production passkey origin to the production domain. A preview domain needs its own passkey registration if owner access is tested there. `vercel.json` registers the daily document-integrity cron; set `CRON_SECRET` so its bearer check succeeds.

Deploy only after the target database contains verified canonical data. Run the [deployment review](RELEASE_REVIEW.md) against the preview and then the production URL. Keep preview database credentials separate from production when preview writes are possible.

## Self-hosted Node server

Install the locked dependencies and build on a machine with the required build environment variables. Next.js emits a standalone server. Copy static assets into that output before starting it:

```sh
npm ci
npm run build
cp -R .next/static .next/standalone/.next/static
cp -R public .next/standalone/public
cd .next/standalone
NODE_ENV=production HOSTNAME=127.0.0.1 PORT=3000 node server.js
```

Supply secrets through a service manager or secret store at runtime. Keep `.env*` files out of the standalone artifact if the build host had access to them. Run the process under an unprivileged account, restart it on failure, and put a TLS reverse proxy in front of it. Route readiness checks to `/api/health`; a 503 means the database or required collections are unavailable. If using multiple instances, all must use the same database and signing secret.

## Containers and cloud platforms

The multi-stage [Dockerfile](../Dockerfile) builds the standalone app and runs it as a non-root user. BuildKit is required because the build mounts an environment file as a secret. The file must contain build-time values needed by the Next.js build; keep it outside the image and repository:

```sh
docker build --secret id=build_env,src=/secure/path/build.env -t portfolio:release .
docker run --rm -p 3000:3000 --env-file /secure/path/runtime.env portfolio:release
```

On a managed container service, use its secret injection rather than an `--env-file` stored in the image. Expose container port 3000 behind the platform's HTTPS ingress. Configure health checks against `/api/health`, a restart policy, logs, and an external daily scheduler. Container replicas share MongoDB-backed sessions and rate limits; do not give each replica a separate database. The Docker image does not run migration commands or a cron daemon.

Any cloud host that supports Node 22 and an HTTPS ingress can use the standalone procedure instead of Docker. Provide persistent MongoDB separately; local filesystem writes are not the portfolio data store.

## Scheduling and monitoring outside Vercel

Invoke `GET /api/cron/document-integrity` once per day from a scheduler that stores `CRON_SECRET` privately and sends `Authorization: Bearer <secret>`. Treat non-200 responses as failures. The endpoint records its last outcome in MongoDB; the owner Analytics page warns if it has not completed in 36 hours. The scheduler should alert independently if the application or database is unreachable, since application email alerts cannot be sent during every outage.

Use `/api/health` for readiness, process/container status for liveness, and the owner Analytics page for content integrity, contact/media/alert configuration, and traffic. The contact and alert mail settings are Gmail-specific today. Confirm delivery with the [manual release review](RELEASE_REVIEW.md); configuration checks alone do not prove SMTP delivery. Vercel Speed Insights is included in the UI, but on other hosts use the platform's field performance tool if Vercel reporting is unavailable.

## Host and content customization

This repository contains Jesse's authored content. For another portfolio, replace the Home/About copy, images, social links, and SEO metadata. Canonical and sitemap URLs currently use `APP_URL` in [`sharedMetadata.ts`](../src/app/(portfolio)/sharedMetadata.ts); change that constant to the intended public origin before deploying a fork. Review the hardcoded hostname in any authored links as well. The database-name constraint is implemented in [`Database.ts`](../src/app/_utils/Database.ts) and must be changed deliberately if a fork uses a different name.

## Release check

Run `npm ci`, typecheck, lint, tests, build, and the dependency audit before release. Then run the read-only deployment probe and the manual checks in [RELEASE_REVIEW.md](RELEASE_REVIEW.md). Keep a record of the deployed commit, host, database target, cron status, and any exceptions without recording secret values.
