import sanitizeHtml from "sanitize-html";

export class HtmlFormatterUtil {
  /**
   * Cleans and formats extracted text into semantic HTML.
   */
  static formatToHtml(text: string): string {
    if (!text) return "";

    // 1. Remove invalid unicode characters and normalize whitespace
    let cleanText = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "");
    
    // Normalize line breaks and remove duplicate spaces
    cleanText = cleanText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    cleanText = cleanText.replace(/[ \t]+/g, " ");
    cleanText = cleanText.trim();

    if (!cleanText) return "";

    // 2. Handle paragraphs and headings
    const lines = cleanText.split(/\n\s*\n/);
    
    const rawHtml = lines
      .map(line => {
        const trimmed = line.trim();
        if (!trimmed) return "";
        
        // Simple heuristic for headings
        if (trimmed.length < 100 && !/[.!?]$/.test(trimmed) && !trimmed.includes("<")) {
          return `<h3>${trimmed}</h3>`;
        }
        
        // Convert single newlines to <br/>
        const withBreaks = trimmed.replace(/\n/g, "<br/>");
        return `<p>${withBreaks}</p>`;
      })
      .filter(p => p !== "")
      .join("\n");

    // 3. Sanitize HTML to prevent script injection
    return sanitizeHtml(rawHtml, {
      allowedTags: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'ul', 'ol', 'li', 'b', 'i', 'strong', 'em', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
      allowedAttributes: {},
      selfClosing: ['br'],
      allowedSchemes: ['http', 'https', 'mailto']
    });
  }

  /**
   * Calculates word count of the text.
   */
  static getWordCount(text: string): number {
    if (!text) return 0;
    return text.trim().split(/\s+/).length;
  }

  /**
   * Estimates read time in minutes.
   */
  static getEstimatedReadTime(wordCount: number): string {
    const wordsPerMinute = 200;
    const minutes = Math.max(1, Math.ceil(wordCount / wordsPerMinute));
    return `${minutes} min`;
  }
}
