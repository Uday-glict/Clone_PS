-- Group C: article metadata (tags, labels, SEO).
-- Shape validated by articleMetadataSchema:
--   { "summary": "", "tags": [], "labels": [],
--     "seo": { "title": "", "description": "", "keywords": [],
--              "canonicalUrl": null, "ogImageUrl": null, "noIndex": false } }
-- Idempotent: safe to re-run on an existing database.

ALTER TABLE tbl_articles_details
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Supports tag/label facets without scanning the whole table.
CREATE INDEX IF NOT EXISTS idx_articles_metadata
  ON tbl_articles_details USING GIN (metadata jsonb_path_ops);
