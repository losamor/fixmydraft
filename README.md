# Fix My Draft v2

## Existing Cloudflare Pages project
Upload/overwrite the files from this ZIP in the root of the existing GitHub repo. Keep the Pages build output directory `public` and the existing encrypted `GROQ_API_KEY` secret. No new Groq key needed. Cloudflare will rebuild automatically. The application uses Groq (not xAI Grok).

## Enable Draft Pack leads
1. In the Cloudflare dashboard, open D1 SQL Database and create `fixmydraft-leads`.
2. Open its Console and run the SQL in `leads.sql`. 
3. Go to Workers & Pages > fixmydraft > Settings > Bindings > Add > D1 database. Name the binding `LEADS_DB` and select `fixmydraft-leads`. Apply to Production; apply to Preview separately if needed.
4. Redeploy. Use your own test email to download a Draft Pack after generating an improved draft.
5. Open the D1 console and execute:
   `SELECT email, source, marketing_opt_in, first_requested_at, last_requested_at, download_count FROM draft_pack_leads ORDER BY last_requested_at DESC;`
   You can view your leads there. Leads are deduplicated by email. This table records a request, not a verified email address or proof the document was saved successfully. No drafts are stored. Marketing opt-in is separate and unchecked by default. Before emailing, use a verified/double opt-in mailing flow, provide an unsubscribe option, and respect the latest preference. The app does not send emails itself.
6. Configure rate limiting for POST /api/rewrite and /api/leads before public promotion; these anonymous endpoints are otherwise open to quota abuse. Optional Turnstile can help. Review the privacy notice and retention practices before launch.

Without LEADS_DB the main editor remains functional; plain text download and copy are un-gated. The Word export is generated locally only after the lead endpoint confirms a successful record.

## Local tests
Run `npm test`. The backend tests mock Groq and D1. For actual AI requests, configure `GROQ_API_KEY` in a local .dev.vars file or the dashboard. Never commit secrets.

Fonts are Urbanist and Public Sans from Google Fonts; the UI falls back to sans-serif if unavailable. The favicon is a local SVG.

## V3 — Limits and natural writing
Both browser and server enforce 20–1,000 words and a maximum of 12,000 characters per request, in all editing modes. The editor displays the character limit; word-limit errors appear after submission. The Groq prompt preserves voice, avoids formulaic phrases, and uses a 5,000-token completion ceiling. Results are still AI-generated and no detection outcome is guaranteed.
Optional: set a normal Cloudflare variable named `GROQ_AVOID_PHRASES` to a comma-separated list of additional phrases you want the model to avoid introducing. Existing terms may be preserved when necessary for meaning or technical accuracy. This is a prompting preference, not a guaranteed word filter.
