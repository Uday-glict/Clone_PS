export function buildDomPrompt(el: any) {
  return `
User clicked a UI element.

Tag: ${el.tag}

Visible text:
"${el.text || "none"}"

ARIA label:
"${el.ariaLabel || "none"}"

Role:
"${el.role || "none"}"

Attributes:
${Object.entries(el.attributes || {})
  .map(([k, v]) => `${k}="${v}"`)
  .join("\n")}

HTML:
${el.html}
`.trim();
}
