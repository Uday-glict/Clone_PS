-- Phase 2C (Groups D1-D4): relations, engagement, feedback, scheduling.
-- Idempotent: safe to re-run.

-- D4: scheduled publishing
ALTER TABLE tbl_articles_details
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_articles_scheduled
  ON tbl_articles_details (scheduled_at)
  WHERE scheduled_at IS NOT NULL;

-- D2: related articles / categories. Polymorphic on both ends because a
-- category can be related to articles and vice versa; read paths join both
-- tables and drop rows whose target no longer exists.
CREATE TABLE IF NOT EXISTS tbl_knowledge_relations (
  relation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL,
  workspace_id UUID NOT NULL,
  source_id UUID NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('article', 'category')),
  target_id UUID NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('article', 'category')),
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_id, target_id)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_relations_source
  ON tbl_knowledge_relations (source_id);

-- D3: per-user favorite / follow / rating.
CREATE TABLE IF NOT EXISTS tbl_article_engagement (
  article_id UUID NOT NULL REFERENCES tbl_articles_details(article_id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  is_following BOOLEAN NOT NULL DEFAULT FALSE,
  rating INTEGER CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (article_id, user_id)
);

-- D3: free-text feedback entries (rating is optional here; the aggregate
-- rating lives in tbl_article_engagement).
CREATE TABLE IF NOT EXISTS tbl_article_feedback (
  feedback_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES tbl_articles_details(article_id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  rating INTEGER CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_article_feedback_article
  ON tbl_article_feedback (article_id, created_at DESC);
