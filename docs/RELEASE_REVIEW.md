# Deployment review

Use this review for a preview before merging and for production after deployment, regardless of host. Record the deployed commit and URL with the results. CI uses synthetic data; these checks confirm the configured deployment and its real content. Do not paste secrets or private contact messages into the record.

## Read-only probe

```sh
node scripts/review-deployment.cjs https://your-preview.example
```

The command checks public routes, API responses, the database readiness endpoint, response headers, and the unauthenticated owner gate. It writes `test-results/deployment-review.json`. Run it again against the production origin after deployment. A preview protected by host authentication must be reviewed manually or through an authorized session; the probe does not bypass that protection.

## Manual checks

- Confirm the deployed commit, Node 26 build and function runtime, database target, and environment configuration in the hosting console. Do not expose secret values in the record.
- Open Home, About, Skills, Projects, Education, Work, and Resumes at mobile and desktop widths. Check both themes, keyboard navigation, carousel controls, filters, and the contact dialog.
- Open real project images, resume previews and downloads, and external project and certification links.
- Sign in as the owner with a passkey, review Analytics and its operational warnings, and sign out. Use a harmless test record only if CRUD needs verification; remove it afterward.
- Submit one contact message to the configured mailbox and confirm receipt. Check the admin alert mailbox using an intentional, controlled alert test when appropriate.
- Confirm the scheduled document integrity check ran within 36 hours and reported no issues. Check host and scheduler logs for the cron response and CSP or server errors.
- Review LCP, CLS, and INP in Speed Insights or the host's field performance tool once data is available. Compare the CI performance artifact for the deployed commit with prior releases.

## Review record

| Field | Result |
| --- | --- |
| Commit and deployment URL | |
| Node build and function runtime | |
| Probe report and time | |
| Public UI and assets | |
| Owner access and operations | |
| Contact delivery and cron | |
| Field performance | |
| Exceptions and follow-up | |
