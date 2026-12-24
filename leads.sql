CREATE TABLE IF NOT EXISTS draft_pack_leads (
 email TEXT PRIMARY KEY COLLATE NOCASE,
 source TEXT NOT NULL DEFAULT 'draft_pack',
 marketing_opt_in INTEGER NOT NULL DEFAULT 0 CHECK(marketing_opt_in IN (0,1)),
 first_requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 last_requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 download_count INTEGER NOT NULL DEFAULT 1
);
