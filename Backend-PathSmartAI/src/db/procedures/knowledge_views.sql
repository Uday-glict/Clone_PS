-- Phase 2: Quick Access workspace views.
--
-- "Recently opened" is a read signal scoped to one user, so it lives on the
-- engagement row that already keys (article_id, user_id) instead of a new table.
ALTER TABLE tbl_article_engagement
  ADD COLUMN IF NOT EXISTS last_opened_at TIMESTAMPTZ;

-- Views and the tree both filter a workspace by status; keep that path indexed.
CREATE INDEX IF NOT EXISTS idx_articles_workspace_status
  ON tbl_articles_details (product_id, workspace_id, article_status);
