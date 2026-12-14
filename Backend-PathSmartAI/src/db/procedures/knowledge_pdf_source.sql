-- 2026-09-30 PDF import fidelity: article-level source PDF reference.
--
-- The imported PDF is stored as the article's source of truth; the frontend
-- renders its pages with pdf.js so preview/Reader View are pixel-identical to
-- the original (backgrounds, images, spacing). The editable text extracted
-- from the PDF remains the article's normal versioned content.
--
-- All columns are nullable and additive: existing articles (NULL) keep their
-- current behaviour exactly.
--
-- Apply manually: the stored-procedure auto-loader in src/db/index.ts is
-- commented out, so run:
--   psql -U postgres -d pathsmart_ai -f knowledge_pdf_source.sql

ALTER TABLE tbl_articles_details
  ADD COLUMN IF NOT EXISTS source_pdf_url  TEXT,
  ADD COLUMN IF NOT EXISTS source_pdf_name TEXT,
  ADD COLUMN IF NOT EXISTS page_count      INTEGER,
  ADD COLUMN IF NOT EXISTS pdf_headings    TEXT;

COMMENT ON COLUMN tbl_articles_details.source_pdf_url  IS 'Stored source PDF (exact-fidelity view); NULL for non-PDF articles';
COMMENT ON COLUMN tbl_articles_details.source_pdf_name IS 'Original uploaded file name of the source PDF';
COMMENT ON COLUMN tbl_articles_details.page_count      IS 'Page count of the source PDF';
COMMENT ON COLUMN tbl_articles_details.pdf_headings    IS 'JSON array of headings extracted from the source PDF: [{text,level,page}]';