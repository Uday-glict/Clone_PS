-- =============================================================================
-- Phase 7A - extraction fidelity storage (tbl_articles_details)
--
-- Additive only. Verified against the live schema on 2026-11-18:
--   table   : tbl_articles_details (227 rows, PK article_id)
--   timestamp column is modified_date (there is no updated_at)
--   none of the four columns existed before this script
--
-- Apply: psql "$DATABASE_URL" -f knowledge_content.sql
-- =============================================================================

ALTER TABLE tbl_articles_details
  ADD COLUMN IF NOT EXISTS content_blocks jsonb,
  ADD COLUMN IF NOT EXISTS import_report  jsonb,
  ADD COLUMN IF NOT EXISTS summary        text,
  ADD COLUMN IF NOT EXISTS word_count     integer;

COMMENT ON COLUMN tbl_articles_details.content_blocks IS
  'Phase 7A canonical DocBlock[] derived from the imported document. NULL = not derived yet.';
COMMENT ON COLUMN tbl_articles_details.import_report IS
  'Extraction report: block counts, media totals, fidelity warnings.';
COMMENT ON COLUMN tbl_articles_details.summary IS
  'Optional author summary; the reader falls back to the first paragraph of content_blocks.';
COMMENT ON COLUMN tbl_articles_details.word_count IS
  'Word count of content_blocks, used for read time and search ranking.';

-- content_blocks must be a JSON array when present.
ALTER TABLE tbl_articles_details
  DROP CONSTRAINT IF EXISTS chk_tbl_articles_details_content_blocks_array;
ALTER TABLE tbl_articles_details
  ADD CONSTRAINT chk_tbl_articles_details_content_blocks_array
  CHECK (content_blocks IS NULL OR jsonb_typeof(content_blocks) = 'array');

-- Cheap filter for "has this article's blocks been derived yet?".
CREATE INDEX IF NOT EXISTS idx_tbl_articles_details_has_blocks
  ON tbl_articles_details ((content_blocks IS NOT NULL));

-- -----------------------------------------------------------------------------
-- Persist a derived block document in one call.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sp_set_article_content_blocks(
  p_article_id uuid,
  p_blocks jsonb,
  p_report jsonb DEFAULT NULL,
  p_summary text DEFAULT NULL,
  p_word_count integer DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_blocks IS NOT NULL AND jsonb_typeof(p_blocks) <> 'array' THEN
    RAISE EXCEPTION 'content_blocks must be a JSON array';
  END IF;

  UPDATE tbl_articles_details
     SET content_blocks = p_blocks,
         import_report  = COALESCE(p_report, import_report),
         summary        = COALESCE(p_summary, summary),
         word_count     = COALESCE(p_word_count, word_count),
         modified_date  = NOW()
   WHERE article_id = p_article_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Article % not found', p_article_id;
  END IF;
END;
$$;

COMMENT ON FUNCTION sp_set_article_content_blocks IS
  'Phase 7A: store the canonical DocBlock[] and import report for an article.';
