/**
 * Reader View deep link.
 *
 * The docs page is URL-driven (`?tab=manage-docs&viewer=1&viewerArt=<id>`),
 * so the same link works after refresh and when shared with another user.
 * Built from the current location so the app basename is never hardcoded.
 */
export function buildReaderLink(articleId: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('tab', 'manage-docs');
  url.searchParams.set('viewer', '1');
  url.searchParams.set('viewerArt', articleId);
  return url.toString();
}

/**
 * Editor deep link for the same article.
 *
 * Used by copyable links. The in-app "Edit article" action uses the
 * `onEditArticle` callback instead, so it does not reload the SPA.
 */
export function buildEditorPath(articleId: string): string {
  const url = new URL(window.location.href);
  return `${url.pathname}?tab=manage-docs&art=${encodeURIComponent(articleId)}`;
}

/** Returns false when the Clipboard API is unavailable (insecure context). */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
