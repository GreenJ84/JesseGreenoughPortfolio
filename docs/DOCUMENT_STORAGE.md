# PDF storage and data release

Resumes and certificate PDFs live in MongoDB's `pdfData` collection. Each record has a UUID `_id`, filename, content type, size, SHA-256 digest, PDF bytes, and a first-page WebP preview. Resumes require a `document` UUID; certifications may include one. Public document and preview routes serve the stored bytes with fixed content types and cache headers. The owner PDF library can upload, open, rename, and delete unlinked documents. Resume and certification forms select a stored PDF. PDF.js renders the first page in the admin browser during upload; public pages do not load PDF.js.

The default upload limit is 3 MB for the PDF and 1 MB for its preview. Together with multipart framing, this stays below Vercel's default 4.5 MB function payload limit. Larger files need a separate upload path and a review of MongoDB's document size limit. Project images and source links continue to point to the projects' GitHub repositories. Uploaded resource images continue to use Cloudinary.

Public resource JSON requests require revalidation so an admin edit is visible on the next request. UUID-addressed PDF bytes and previews can be cached for one hour because their content does not change. Admin document responses are private and never cached. The old PDFs and resume screenshots live under `migration/assets/` for the manual release; they are no longer copied into the public site.

## Development copy

Set `PORTFOLIO_SOURCE_URI` to the legacy source and `DB_CONN_STRING` to a named development database. Keep both credentials outside Git. A new development database can be populated with the existing legacy import first:

```sh
npm run data:preview
npm run data:copy
npm run data:verify
```

Run `data:verify` before upgrading the canonical resource fields; it checks exact parity with the old transform. The document upgrade uses only `DB_CONN_STRING` and local PDF fixtures in `migration/assets/`:

```sh
npm run documents:plan
npm run documents:apply
npm run documents:verify
npm run data:audit
npm run data:snapshot
```

`documents:apply` is repeatable. It copies the bundled PDFs and their first-page previews into `pdfData`, links resume and certificate records, and renames resource image fields. It never removes legacy collections or source files. PDF.js and the installed canvas package render migration previews locally; no system PDF utility is required. `data:audit` checks every canonical record, document reference, PDF digest, preview, required URL shape, icon, and date. The snapshot is stored as BSON files and a digest manifest under gitignored `dump/` with restricted permissions. Copy that archive to a secure backup location before any production cleanup.

## Production switch

Run the same document plan, apply, and verify commands with `DB_CONN_STRING` pointing to production. Production apply is additive: it retains old resource fields while the deployed application still uses them. Take a `data:snapshot` archive immediately after verification; it includes both canonical and legacy collections. Do not run the old `data:copy` command over upgraded canonical collections.

After the new application deployment passes route, PDF, preview, admin, health, and metrics checks, run `npm run documents:finalize` to remove old resource fields. Then run `npm run documents:verify`, `npm run data:audit`, and `npm run data:snapshot` again. Review the archive and record counts before calling:

```sh
node migration/verify-snapshot-cleanup.cjs --drop-legacy /absolute/path/to/dump/snapshot-directory
```

Cleanup revalidates the current canonical records and checks that every BSON file's digest and the live collection data still match the snapshot. It drops only the six named legacy collections. If data changed since the snapshot, take a fresh snapshot. Application startup and CI do not perform migration or cleanup.
