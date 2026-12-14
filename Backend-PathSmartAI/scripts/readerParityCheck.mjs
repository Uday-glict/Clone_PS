/**
 * Reader View Document360 parity check.
 *
 *   node scripts/readerParityCheck.mjs
 *
 * Static verification of the reader UI surface: every Document360-style module
 * must be wired to real data and every action must have a real handler. This
 * does not need the backend or the database; the runtime behaviour is covered
 * by readerViewScenarios.mjs, smokeTest.mjs and smokeHierarchy.mjs.
 *
 * Exit code is non-zero if any check fails.
 */
import fs from "node:fs";
import path from "node:path";

const readerDir = path.join(
  process.cwd(),
  "..",
  "Frontend-PathSmartAI",
  "src",
  "modules",
  "knowledge-hub",
  "components",
  "DocBase"
);
const pageFile = path.join(
  process.cwd(),
  "..",
  "Frontend-PathSmartAI",
  "src",
  "modules",
  "knowledge-hub",
  "pages",
  "PathSmartDocBase.tsx"
);
const cssFile = path.join(
  process.cwd(),
  "..",
  "Frontend-PathSmartAI",
  "src",
  "index.css"
);

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

function read(relative) {
  const file = path.join(readerDir, relative);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}

const viewer = read("ViewerMode.tsx");
const header = read("reader/ReaderHeader.tsx");
const footer = read("reader/ReaderFooter.tsx");
const aside = read("reader/ReaderAside.tsx");
const lightbox = read("reader/ReaderImageLightbox.tsx");
const nav = read("reader/ReaderNav.tsx");
const types = read("reader/readerTypes.ts");
const page = fs.existsSync(pageFile) ? fs.readFileSync(pageFile, "utf8") : "";
const css = fs.existsSync(cssFile) ? fs.readFileSync(cssFile, "utf8") : "";

console.log("--- Right pane modules (Files -> Tags -> Related -> In this article) ---");
check("ReaderAside component exists", aside.length > 0);
check("Files module is real article media", /title="Files"/.test(aside) && /testId="reader-files"/.test(aside));
check("Tags module renders saved tags", /title="Tags"/.test(aside) && /testId="reader-tags"/.test(aside));
check(
  "Related articles module is present",
  /title="Related articles"/.test(aside) && /testId="reader-related"/.test(aside)
);
check("In this article module is present", /ReaderToc/.test(aside) && /reader-toc-module/.test(aside));
check(
  "module order is Files, Tags, Related, In this article",
  aside.indexOf('testId="reader-files"') > -1 &&
    aside.indexOf('testId="reader-files"') < aside.indexOf('testId="reader-tags"') &&
    aside.indexOf('testId="reader-tags"') < aside.indexOf('testId="reader-related"') &&
    aside.indexOf('testId="reader-related"') < aside.indexOf('data-testid="reader-toc-module"')
);
check(
  "modules are collapsible",
  /aria-expanded=\{open\}/.test(aside) && /setOpen\(\(value\) => !value\)/.test(aside)
);
check(
  "last module is pinned in its own container",
  /data-testid="reader-toc-module"/.test(aside) && /shrink-0/.test(aside)
);
check(
  "empty modules render nothing",
  /files\.length > 0/.test(aside) && /tags\.length > 0/.test(aside) && /related\.length > 0/.test(aside)
);

console.log("\n--- Real data wiring ---");
check("article contract includes files", /files:\s*ReaderFile\[\]/.test(types));
check("article contract includes related", /related:\s*ReaderRelated\[\]/.test(types));
check(
  "files come from the article media list",
  /Array\.isArray\(data\?\.media\)/.test(viewer) && /mediaId/.test(viewer)
);
check(
  "related come from the relations API",
  /getNodeRelations\('article'/.test(viewer)
);
check(
  "unpublished relations are filtered out of the reader",
  /relatedForReader/.test(viewer) && /allArticles\.some/.test(viewer)
);
check(
  "right rail no longer duplicates the article lead image",
  !/reader-lead-image/.test(viewer)
);

console.log("\n--- Header and article actions ---");
check("status badge is rendered", /data-testid="reader-status"/.test(header));
check("follow toggle calls the engagement API", /reader-follow-toggle/.test(header) && /toggleFollow/.test(viewer));
check("favorite toggle is retained", /reader-favorite-toggle/.test(header));
check("focus mode toggle is real", /reader-focus-toggle/.test(header) && /setFocusMode/.test(viewer));
check("export PDF is real", /reader-export-pdf/.test(header) && /downloadArticleExport/.test(viewer));
check("copy link is retained", /reader-copy-link/.test(header) && /onCopyLink/.test(viewer));
check("print is retained", /reader-print/.test(header) && /window\.print/.test(viewer));
check(
  "no fake handlers in the reader actions",
  !/onClick=\{\(\) => \{\}\}/.test(header) && !/TODO|FIXME/.test(header)
);

console.log("\n--- Focus mode and responsive panes ---");
check("focus mode hides the shell", /data-focus=/.test(viewer) && /!focusMode &&/.test(viewer));
check("focus mode has an exit control", /data-testid="reader-focus-exit"/.test(viewer));
check("navigation can be hidden", /reader-nav-hide/.test(viewer) && /navHidden/.test(viewer));
check("mobile in-this-article drawer exists", /reader-toc-drawer/.test(viewer));
check("product/workspace context is in the header", /reader-context/.test(viewer));
check(
  "page passes the product and workspace names",
  /productName=/.test(page) && /workspaceName=/.test(page)
);

console.log("\n--- Image viewer and heading anchors ---");
check("image viewer component exists", lightbox.length > 0);
check("image viewer zooms", /reader-image-zoom-in/.test(lightbox) && /reader-image-zoom-out/.test(lightbox));
check("image viewer downloads", /reader-image-download/.test(lightbox));
check("image viewer pages through images", /reader-image-prev/.test(lightbox) && /reader-image-next/.test(lightbox));
check("image viewer closes with Escape", /event\.key === 'Escape'/.test(lightbox));
check("body images open the viewer", /setLightbox\(\{ images, index/.test(viewer));
check("heading anchors are injected", /reader-anchor/.test(viewer) && /Copy link to this section/.test(viewer));
check("deep links scroll to the heading", /window\.location\.hash/.test(viewer));
check("heading scroll offset is styled", /scroll-margin-top: 5\.5rem/.test(css));

console.log("\n--- Feedback ---");
check("feedback has an optional comment box", /reader-feedback-comment/.test(footer));
check("feedback submits the comment", /reader-feedback-submit/.test(footer) && /comment/.test(footer));
check(
  "feedback payload sends the comment",
  /comment: comment \?\? null/.test(viewer)
);
check("helpful yes/no test ids are retained", /reader-helpful-yes/.test(footer) && /reader-helpful-no/.test(footer));

console.log("\n--- No parallel reader / no fake content ---");
check("reader nav is labelled Explore articles", /Explore articles/.test(nav));
check("no PDF viewer remains in the reader", !/PdfViewer|Original PDF/.test(viewer + header + aside));
check("no mock article data in the reader", !/mock|placeholder article|lorem ipsum/i.test(viewer));
check(
  "all reader modules are the existing reader implementation",
  [viewer, header, footer, aside, lightbox, nav].every((source) => source.length > 0)
);

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length === 0 ? 0 : 1);
