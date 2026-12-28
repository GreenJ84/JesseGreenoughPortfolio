# Hosting the portfolio

The application is a Next.js Node server backed by MongoDB. Vercel is one hosting option; the standalone build and Dockerfile support a VM, container platform, or cloud service that runs long-lived Node processes. The application does not run its data migrations at startup.

## Choose a deployment path

| Host | Build | Runtime | Daily integrity check |
| --- | --- | --- | --- |
| Vercel | Import the Next.js source | Vercel functions | `vercel.json` cron |
| VM or Node service | `npm ci` and `npm run build` | Standalone `server.js` behind HTTPS | External scheduler |
| Container platform | Build the Dockerfile with a BuildKit secret | Non-root container behind HTTPS | External scheduler |

For a new portfolio, follow **Fresh installation** below before starting any of these runtimes. For this portfolio's existing records, use the reviewed manual import in [document storage](DOCUMENT_STORAGE.md) instead of creating a new empty database.

## Requirements shared by every host

- Node.js 26.15.1 and npm 11 for a source or standalone build, or a container runtime for the Docker image. Provide HTTPS at the public edge. The Node server can listen on HTTP behind a trusted TLS reverse proxy.
- A reachable MongoDB database with the canonical `project`, `certification`, `education`, `work`, `resume`, `skill`, and `pdfData` collections. The default database is `PersonalPortfolio`; a fork can explicitly select another safe name with `PORTFOLIO_DB_NAME`. An empty database is useful for development, but `/api/health` returns 503 until the required collections exist.
- A database user able to read and write portfolio records and create indexes for sessions, rate limits, metrics, and operational checks. Use a separate, least-privilege account for each environment. Data copy and migration commands are manual; see [document storage](DOCUMENT_STORAGE.md).
- Secret values supplied by the host's environment or secret manager. Use [`.env-template`](../.env-template) as the variable inventory, not as a production credential file. The minimum application configuration is `DB_CONN_STRING`, `JWT_SECRET`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD`. Configure `ADMIN_PASSKEY_ORIGIN` and `ADMIN_PASSKEY_RP_ID` before enrolling passkeys. Contact mail, Cloudinary admin uploads, alert mail, and the scheduled integrity check need the corresponding variables in the template.
- Outbound access to MongoDB and, when used, Gmail SMTP, Cloudinary, and the public services displayed on the site. The public `/api/health` endpoint checks database readiness; the owner Analytics page shows configuration and scheduled integrity status.

Production cookies require HTTPS in the browser. `ADMIN_PASSKEY_ORIGIN` must be the exact public HTTPS origin, such as `https://portfolio.example.com`, and `ADMIN_PASSKEY_RP_ID` its hostname, such as `portfolio.example.com`. Keep the public host stable after enrolling passkeys. At a reverse proxy, preserve the external host and origin for same-origin checks. Do not expose the Node port directly if you configure `TRUSTED_CLIENT_IP_HEADER`; the proxy must overwrite that header with one validated address.

## Fresh installation

1. Fork or clone the repository and replace the authored identity, images, links, and canonical URL described under **Host and content customization**. Use an isolated database, owner account, signing secret, and Cloudinary tenant; do not use this portfolio's credentials or data.
2. Create a MongoDB database named `PersonalPortfolio` for production, or set `PORTFOLIO_DB_NAME` to the name chosen for a fork. Create the seven canonical collections listed above, even if they initially have zero records. In `mongosh`, after selecting the target database, `db.createCollection('project')` creates one collection; repeat for `certification`, `education`, `work`, `resume`, `skill`, and `pdfData`. Check `db.getCollectionNames()` before starting the app. The application creates its operational collections and indexes on first use.
3. Configure the host's secrets from [`.env-template`](../.env-template). Point `DB_CONN_STRING` at that database, set a random `JWT_SECRET`, and set the sole `ADMIN_USERNAME` and a unique `ADMIN_PASSWORD`. Set the passkey origin and RP ID to the final HTTPS host. Configure contact mail, Cloudinary, alert mail, and `CRON_SECRET` if those features will be used; missing optional integrations appear as owner Analytics warnings.
4. Build and start using one hosting path below. Confirm `/api/health` returns `200 ok`. An empty portfolio can be edited through the admin UI once the collections exist.
5. Sign in at `/admin/login` with the owner password, then register a passkey at `/admin/settings`. Register a second authenticator before ending the bootstrap session. After the first enrollment, password-only sign-in is disabled. See [owner access](OWNER_ACCESS.md) for the recovery and session model.
6. Add projects and other content through the admin UI, then run the [deployment review](RELEASE_REVIEW.md). Schedule the daily integrity check and confirm its last result in owner Analytics.

The app does not create a database or seed public profile records automatically. Home and About still contain authored static content, while resource lists read MongoDB.

## Vercel

Import the repository as a Next.js project and set production and preview variables in the Vercel project environment settings. Select Node.js 26 in the project's Build and Deployment settings, and verify the build log uses Node 26 and npm 11. Vercel builds the source; it does not use the Dockerfile or its pinned runtime image. Set the production passkey origin to the production domain. A preview domain needs its own passkey registration if owner access is tested there. `vercel.json` registers the daily document-integrity cron; set `CRON_SECRET` so its bearer check succeeds.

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

When starting from a source checkout, `npm run start` copies the public assets into the standalone output, removes build-time `.env*` files from its root, and starts its `server.js`. Supply runtime variables in the process environment. A copied standalone artifact can run `node server.js` directly as shown above.

The example assumes secrets are already present in the build and runtime environments. `HOSTNAME=127.0.0.1` keeps the Node process local to the VM; the reverse proxy terminates TLS and forwards requests to port 3000. Keep the public `Host` and HTTPS scheme when forwarding requests, since admin mutations compare origins. Use your service manager to set `NODE_ENV=production`, `PORT`, `HOSTNAME`, and the application secrets on restart.

## Containers and cloud platforms

The multi-stage [Dockerfile](../Dockerfile) builds the standalone app and runs it as a non-root user. BuildKit is required because the build mounts an environment file as a secret. The file must contain build-time values needed by the Next.js build; keep it outside the image and repository:

```sh
docker build --secret id=build_env,src=/secure/path/build.env -t portfolio:release .
docker run --rm -p 3000:3000 --env-file /secure/path/runtime.env portfolio:release
```

The paths are examples. Create `build.env` and `runtime.env` from the variable inventory, place them outside the repository, and restrict their filesystem permissions. The build secret is mounted only during `npm run build`; the final image does not include it. The container needs the runtime variables again when it starts. Do not put secrets in Docker `ARG`, `ENV`, or a tracked Compose file. For a local-only test, publish `127.0.0.1:3000:3000`; for remote access, publish through the platform's HTTPS ingress.

On a managed container service, use its secret injection rather than an `--env-file` stored in the image. Expose container port 3000 behind the platform's HTTPS ingress. Configure health checks against `/api/health`, a restart policy, logs, and an external daily scheduler. Container replicas share MongoDB-backed sessions and rate limits; do not give each replica a separate database. The Docker image does not run migration commands or a cron daemon.

Any cloud host that supports Node 26 and an HTTPS ingress can use the standalone procedure instead of Docker. Provide persistent MongoDB separately; local filesystem writes are not the portfolio data store.

## Scheduling and monitoring outside Vercel

Invoke `GET /api/cron/document-integrity` once per day from a scheduler that stores `CRON_SECRET` privately and sends `Authorization: Bearer <secret>`. Treat non-200 responses as failures. The endpoint records its last outcome in MongoDB; the owner Analytics page warns if it has not completed in 36 hours. The scheduler should alert independently if the application or database is unreachable, since application email alerts cannot be sent during every outage.

Use `/api/health` for readiness, process/container status for liveness, and the owner Analytics page for content integrity, contact/media/alert configuration, and traffic. Gmail remains the default mail service; set `SMTP_HOST` and optionally `SMTP_PORT` for another SMTP provider. Confirm delivery with the [manual release review](RELEASE_REVIEW.md); configuration checks alone do not prove SMTP delivery. Vercel Speed Insights is included in the UI, but on other hosts use the platform's field performance tool if Vercel reporting is unavailable.

## Troubleshooting first deployment

| Symptom | Check |
| --- | --- |
| `/api/health` returns 503 | Confirm the database URI, network access, permissions, and all seven canonical collection names. An empty collection is acceptable; a missing one is not. |
| Owner login is unavailable | Confirm `JWT_SECRET` length, owner credentials, database access for session and rate-limit collections, and server logs. |
| Passkey enrollment or login fails | Confirm HTTPS, the exact `ADMIN_PASSKEY_ORIGIN`, matching `ADMIN_PASSKEY_RP_ID`, and that the browser uses the same hostname. |
| Contact form returns 503 | Confirm `USER_EMAIL`, Gmail application password, `CONTACT_EMAIL`, and SMTP egress. Configuration presence alone does not prove delivery. |
| Admin image upload is unavailable | Confirm all three Cloudinary variables and outbound HTTPS access. Public images may still load without admin upload credentials. |
| Integrity status is stale | Confirm `CRON_SECRET`, the external scheduler or Vercel cron, its bearer header, and the last scheduler response. |

## Host and content customization

This repository contains Jesse's authored content. For another portfolio, replace the Home/About copy, images, social links, and SEO metadata. Set `PORTFOLIO_SITE_URL` to the public HTTPS origin for canonical and sitemap URLs. Set `PORTFOLIO_DB_NAME` if a fork uses a database name other than `PersonalPortfolio`; when the URI names a database, the two names must match. Review authored links for the original hostname before deployment.

## Release check

Run `npm ci`, typecheck, lint, tests, build, and the dependency audit before release. Then run the read-only deployment probe and the manual checks in [RELEASE_REVIEW.md](RELEASE_REVIEW.md). Keep a record of the deployed commit, host, database target, cron status, and any exceptions without recording secret values.
