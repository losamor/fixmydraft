# Light AI

A framework-free writing editor and Cloudflare Pages Function. No database or accounts.

## Deploy on Cloudflare Pages (GitHub)
1. Extract this ZIP. Upload the **contents** of the extracted folder (including public/ and functions/) to the root of a new GitHub repository. Do not commit your Groq key.
2. In Cloudflare Dashboard, choose Workers & Pages → Create application → Pages → Connect to Git (or Import an existing Git repository). Select the repository and branch.
3. Framework preset: None. Build command: leave empty. Build output directory: **public**. Root directory: repository root. Deploy.
4. Open the Pages project → Settings → Variables and Secrets → Add. Set the name exactly to **GROQ_API_KEY**, paste your Groq API key as its value, choose Encrypt/Secret, and save in Production. Set the same secret separately for Preview only if you use preview deployments.
5. Redeploy from Deployments (retry the latest deployment or trigger a fresh commit).
6. Open your Pages URL. Paste a sentence, click Fix my text, and try Rewrite → Professional. If you receive a configuration error, check the secret and redeploy.

Use Git integration (or Wrangler CLI); dashboard drag-and-drop does not reliably support Pages Functions. Your API key belongs only in Cloudflare's encrypted server-side secret, never in HTML, GitHub or browser storage.

## Local development
Install Node.js, then run npm install. Create a **.dev.vars** file containing GROQ_API_KEY=your_actual_key (do not commit it). Run npm run dev and open the URL printed by Wrangler. npm test runs API handler tests with mocked Groq.

## Model and limits
Default: openai/gpt-oss-20b. Optionally set GROQ_MODEL as a normal Cloudflare variable to a supported Groq chat model. The editor limits inputs to 12,000 characters; upstream token limits and account quotas also apply. AI output may contain errors; review it before publishing.
 
## Public launch
The key stays server-side, but this is an intentionally anonymous endpoint. Origin and payload checks do not prevent all bots or quota abuse. Before promoting it publicly, configure Cloudflare rate limiting for /api/rewrite, set Groq account usage controls, and consider Turnstile if abuse occurs. The app does not store drafts or rewrite results on the server; requests are sent to Groq for processing, subject to its privacy and retention terms. Keep confidential text out of the editor unless your Groq account settings permit it.

## Files
- public/index.html: full UI
- public/_headers: security headers
- functions/api/rewrite.js: secure server endpoint
- tests/rewrite.test.js: mocked tests
- package.json: developer scripts
