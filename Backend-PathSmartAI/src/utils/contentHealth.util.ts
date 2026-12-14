import * as cheerio from "cheerio";

export type HealthStatus = "pass" | "warn" | "fail";

export interface HealthCheck {
  id: string;
  label: string;
  status: HealthStatus;
  detail: string;
}

export interface ContentHealthMetrics {
  wordCount: number;
  readingMinutes: number;
  headingCount: number;
  maxHeadingDepth: number;
  emptyHeadings: number;
  imageCount: number;
  imagesMissingAlt: number;
  imagesMissingSource: number;
  tableCount: number;
  tablesMissingHeader: number;
  linkCount: number;
  emptyLinks: number;
  codeBlockCount: number;
  listCount: number;
}

export interface ContentHealthResult extends ContentHealthMetrics {
  score: number;
  staleDays: number | null;
  checks: HealthCheck[];
}

const WORDS_PER_MINUTE = 200;
const STALE_DAYS = 90;
const THIN_CONTENT_WORDS = 100;

function countWords(text: string): number {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed) return 0;
  return trimmed.split(" ").length;
}

/**
 * Analyse stored article HTML. Read-only, never mutates and never touches the
 * database: the caller supplies the markup and the last-modified timestamp.
 */
export function analyzeArticleContent(
  html: string,
  modifiedAt?: string | Date | null
): ContentHealthResult {
  const $ = cheerio.load(html || "");
  $("script, style, noscript").remove();

  const text = $.root().text();
  const wordCount = countWords(text);
  const readingMinutes = wordCount > 0 ? Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE)) : 0;

  const headings = $("h1, h2, h3, h4, h5, h6").toArray();
  const headingDepths = headings.map((el) => Number((el as any).tagName?.slice(1)) || 0);
  const emptyHeadings = headings.filter((el) => !$(el).text().trim()).length;

  const images = $("img").toArray();
  const imagesMissingAlt = images.filter((el) => !($(el).attr("alt") || "").trim()).length;
  const imagesMissingSource = images.filter((el) => !($(el).attr("src") || "").trim()).length;

  const tables = $("table").toArray();
  const tablesMissingHeader = tables.filter(
    (el) => $(el).find("th").length === 0 && $(el).find("thead").length === 0
  ).length;

  const links = $("a").toArray();
  const emptyLinks = links.filter((el) => {
    const label = $(el).text().trim() || ($(el).attr("aria-label") || "").trim();
    const hasImage = $(el).find("img").length > 0;
    return !label && !hasImage;
  }).length;

  const staleDays = (() => {
    if (!modifiedAt) return null;
    const when = new Date(modifiedAt).getTime();
    if (Number.isNaN(when)) return null;
    return Math.max(0, Math.floor((Date.now() - when) / 86_400_000));
  })();

  const metrics: ContentHealthMetrics = {
    wordCount,
    readingMinutes,
    headingCount: headings.length,
    maxHeadingDepth: headingDepths.length ? Math.max(...headingDepths) : 0,
    emptyHeadings,
    imageCount: images.length,
    imagesMissingAlt,
    imagesMissingSource,
    tableCount: tables.length,
    tablesMissingHeader,
    linkCount: links.length,
    emptyLinks,
    codeBlockCount: $("pre").length,
    listCount: $("ul, ol").length,
  };

  const { headingCount, maxHeadingDepth, imageCount, tableCount, linkCount } = metrics;

  const checks: HealthCheck[] = [];

  if (wordCount === 0) {
    checks.push({
      id: "content",
      label: "Content",
      status: "fail",
      detail: "This article has no readable text yet.",
    });
  } else if (wordCount < THIN_CONTENT_WORDS) {
    checks.push({
      id: "content",
      label: "Content length",
      status: "warn",
      detail: `${wordCount} words — under the ${THIN_CONTENT_WORDS}-word guidance for a standalone article.`,
    });
  } else {
    checks.push({
      id: "content",
      label: "Content length",
      status: "pass",
      detail: `${wordCount.toLocaleString()} words.`,
    });
  }

  checks.push(
    headingCount === 0
      ? { id: "headings", label: "Headings", status: "warn", detail: "No headings, so the page has no outline." }
      : {
          id: "headings",
          label: "Headings",
          status: "pass",
          detail: `${headingCount} heading${headingCount === 1 ? "" : "s"}, deepest level h${maxHeadingDepth}.`,
        }
  );

  if (emptyHeadings > 0) {
    checks.push({
      id: "empty-headings",
      label: "Empty headings",
      status: "warn",
      detail: `${emptyHeadings} heading${emptyHeadings === 1 ? " has" : "s have"} no text.`,
    });
  }

  if (imageCount > 0) {
    checks.push(
      imagesMissingAlt > 0
        ? {
            id: "image-alt",
            label: "Image descriptions",
            status: "warn",
            detail: `${imagesMissingAlt} of ${imageCount} images have no alt text.`,
          }
        : { id: "image-alt", label: "Image descriptions", status: "pass", detail: `All ${imageCount} images have alt text.` }
    );
    if (imagesMissingSource > 0) {
      checks.push({
        id: "image-source",
        label: "Image sources",
        status: "warn",
        detail: `${imagesMissingSource} image${imagesMissingSource === 1 ? " has" : "s have"} no source.`,
      });
    }
  }

  if (tableCount > 0) {
    checks.push(
      tablesMissingHeader > 0
        ? {
            id: "table-headers",
            label: "Table headers",
            status: "warn",
            detail: `${tablesMissingHeader} of ${tableCount} tables have no header row, which breaks screen-reader navigation.`,
          }
        : { id: "table-headers", label: "Table headers", status: "pass", detail: `All ${tableCount} tables have header cells.` }
    );
  }

  checks.push(
    linkCount === 0
      ? { id: "links", label: "Internal links", status: "warn", detail: "No links — the article is a dead end." }
      : { id: "links", label: "Links", status: "pass", detail: `${linkCount} link${linkCount === 1 ? "" : "s"}.` }
  );

  if (emptyLinks > 0) {
    checks.push({
      id: "empty-links",
      label: "Link labels",
      status: "warn",
      detail: `${emptyLinks} link${emptyLinks === 1 ? " has" : "s have"} no readable text.`,
    });
  }

  if (staleDays !== null) {
    checks.push(
      staleDays > STALE_DAYS
        ? {
            id: "stale",
            label: "Freshness",
            status: "warn",
            detail: `Last edited ${staleDays} days ago (over ${STALE_DAYS} days).`,
          }
        : { id: "stale", label: "Freshness", status: "pass", detail: `Last edited ${staleDays} day${staleDays === 1 ? "" : "s"} ago.` }
    );
  }

  const penalties: Record<string, number> = {
    content: wordCount === 0 ? 25 : wordCount < THIN_CONTENT_WORDS ? 10 : 0,
    headings: headingCount === 0 ? 10 : 0,
    "empty-headings": emptyHeadings > 0 ? 5 : 0,
    "image-alt": imagesMissingAlt > 0 ? 8 : 0,
    "image-source": imagesMissingSource > 0 ? 5 : 0,
    "table-headers": tablesMissingHeader > 0 ? 5 : 0,
    links: linkCount === 0 ? 5 : 0,
    "empty-links": emptyLinks > 0 ? 5 : 0,
    stale: staleDays !== null && staleDays > STALE_DAYS ? 10 : 0,
  };
  const penalty = Object.values(penalties).reduce((sum, value) => sum + value, 0);
  const score = Math.max(0, Math.min(100, 100 - penalty));

  return { ...metrics, score, staleDays, checks };
}
