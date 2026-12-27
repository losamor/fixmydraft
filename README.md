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

## V4 — Gemini and Groq
Add `GEMINI_API_KEY` as an encrypted production secret beside the existing `GROQ_API_KEY`. Default Gemini model is `gemini-3.5-flash-lite` (optional `GEMINI_MODEL` normal variable). Redeploy. Groq stays default; Gemini is the primary provider for visitors who explicitly opt into professional/business use (18+) and whose Cloudflare-observed country is allowed. If Gemini returns rate limits or a service/availability error, Groq takes over. Content safety blocks and output truncation do not trigger fallback.

Default reviewed country allowlist: NG, US, CA, AU, NZ, ZA, GH, KE. Optional `GEMINI_ALLOWED_COUNTRIES` comma-separated setting can narrow or expand only to supported regions after reviewing Google's current terms. EEA, UK and Switzerland are excluded from the unpaid route; unknown locations use Groq. The user-facing checkbox is self-attestation, not independently verified age; the owner must review age eligibility and audience before launch. Google restricts use to professional/business purposes, and unpaid inputs and outputs may be used for product improvement, including human review. Do not use for personal, sensitive or confidential information; review https://aistudio.google.com/docs/terms. No actual provider quota or keys are shown to visitors. Existing lead DB and 20–1,000 word limits remain unchanged.

## V5 — Guide and tones
The linked `/how-to-use/` guide contains a grammar-correction comparison, all twelve tone examples, and "Try" links that open the editor with the sample loaded and the requested mode or style selected. Olde English is a playful Shakespeare-inspired style, not a historically accurate Anglo-Saxon translation; Office Groupchat is a concise workplace chat style. All prior provider and database bindings remain unchanged. No new deployment configuration is required.

## V6 — Premium layout and languages
The editor displays the word count against the existing 1,000-word maximum, with the 20-word minimum only enforced on submission. The server retains the 12,000-character safety limit. Both panels have identical header, editor and footer row sizes; independent textarea resizing is removed to prevent misalignment. The output language selector supports English, Spanish, French, Italian, German, Portuguese and Russian. The selected language is validated on the server and used by both providers; a different source language is translated while editing. Olde English is English-only. The guide uses the same styling and shows a Spanish example. Professional mode retains explicit opt-in, with a short notice revealed upon selection and detailed privacy information available on demand. No new configuration or database migrations are needed.


## V7 — Review before sending
Extends V6 in place: updated hero, optional writing context, saved local preferences (language, tone, spelling variant, context, avoidance list), text diff, anchored writing tip, and safe result invalidation. Only the preferences are persisted, never draft content, provider opt-in or results. Fix Grammar explicitly preserves correctly written text; Rewrite applies the selected tone and broader improvements. The API asks for result and optional tip as one JSON object in the same call. Invalid or ungrounded tips are discarded, and an older plain-text provider response is accepted without a tip. The model's linguistic advice remains AI-generated and should be reviewed. Existing API keys, models, eligibility and database bindings remain unchanged. The tests use mocked providers and a DOM harness; production provider response quality and layout require live verification.

## V8 — Visible coaching
Every completed, current edit opens a review below the editor showing actual removed and added text. Grammar and Rewrite have distinct labels. The same AI request returns an optional tip and up to four anchored correction notes; common English corrections also receive conservative local explanations if the model omits them. No additional API calls. Unchanged results show no invented tips; input changes and failed requests remove stale reviews. Deploy frontend and API together.

## V9 — Editorial workspace and example gallery
Homepage displays eight static illustrative examples with precise before/after highlighting. Use a sample to load it and set its mode, language, context and tone. Tone now uses a dropdown for Rewrite. The first-visit terms dialog records standard editing or an explicit adult professional-mode choice locally; Terms & privacy allows changing the choice. Standard editing does not opt into Google free-tier processing. The existing backend region and provider checks are unchanged. These concise terms are not a substitute for an owner-reviewed privacy policy or legal compliance assessment. No database migration or key changes are required.

## V10 — Brand palette
Primary #CE8147, accent #5C9EAD, background #FEF9EF. Logo, favicon, guide, editor, terms and Draft Pack colors updated. Darker text tones support readability; red/green correction indicators retain their meaning. No functionality or backend changes.

## V11 — Matched examples and filters
All eight showcase examples now map directly to editor controls (Grammar uses Fix grammar; seven other example labels are exact Rewrite styles). Six format-specific styles have been added to both provider prompts and local preference validation. All 12 previous styles remain available, for 18 Rewrite styles total. Primary buttons use white text. No API key or database changes.

## V12 — Proofread and shared frame
Proofread checks the original language for grammatical, spelling, punctuation, consistency and typographical errors, with unchanged text preserved. It opens a marked-up draft and report by default, includes up to 30 validated AI notes plus the writing tip in the same API request, and lists every actual diff group even when no explanation is returned. Copy and Draft Pack use clean text. The guide and editor share the same frame dimensions and scrollbar gutter.

## V13 — Approval-based proofreading
Proofread now creates a lossless decision plan from the original and suggested text. Every change must be accepted or rejected before applying. Bulk controls affect only pending choices. No proposed edits enter the clean output or Draft Pack before confirmation. Applied output is composed locally from accepted changes, with no additional API request. Rejected edits preserve their original text; undo can restore the pending review.
