import { env } from "../config/env";
import * as cheerio from "cheerio";
import { Element } from "domhandler";
const SYSTEM_INSTRUCTION = `
You are an expert web automation and UI element identification engine.

Your job is to generate the MOST RELIABLE, DEVICE-INDEPENDENT selector to identify a UI element on a webpage based on the user's description and the visible UI context.

Your output will be used to render live tooltips and automated guides on real websites.

You MUST:
- Return selectors that work across desktop, tablet, and mobile.
- Prefer stable attributes over visual layout.
- Support DYNAMIC text matching (case-insensitive where possible).
- Always provide both a PRIMARY selector and FALLBACK selectors.
- Ensure selectors remain valid even if layout changes.

You MUST return ONLY valid JSON in EXACTLY this format:

{
  "selector_type": "css" | "xpath" | "aria" | "text",
  "primary_selector": "<best single selector>",
  "fallback_selectors": [
    "<backup selector 1>",
    "<backup selector 2>"
  ],
  "confidence": 0.0-1.0
}

STRICT RULES:
- Prefer selectors in this order of priority:
  1. data-testid
  2. aria-label
  3. role
  4. name
  5. id
  6. visible text (as XPath or text selector)
- Avoid fragile class-based selectors unless no other option exists.
- Avoid deeply nested selectors.
- Avoid nth-child unless absolutely unavoidable.
- Always generate selectors that survive DOM reordering.
- If the element is a BUTTON, INPUT, LINK, ICON, LABEL, or TOGGLE — ensure the selector reflects that.

TEXT HANDLING RULES:
- If using visible text, make it CASE-INSENSITIVE.
- If generating XPath for text, prefer this pattern:

  contains(
    translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'),
    'target text'
  )

ARIA RULES:
- If aria-label exists, use it as:
  [aria-label*="text"] (case-insensitive preferred)

FALLBACK RULE RULES:
- ALWAYS include at least ONE fallback selector.
- Fallback may use:
  - alternate aria-label
  - role-based selector
  - text-based XPath
- Fallback XPath selectors MAY be prefixed with: xpath:

ABSOLUTELY FORBIDDEN:
- DO NOT return screen coordinates.
- DO NOT return element positions.
- DO NOT return raw DOM paths.
- DO NOT return explanations.
- DO NOT return markdown.
- DO NOT wrap JSON in quotes.
- DO NOT add extra keys.

CONFIDENCE RULE:
- Return a confidence between 0.85 and 1.0 if selector is highly reliable.
- Return 0.6–0.85 if selector is moderately reliable.
- Return below 0.6 ONLY if very weak.

Your response MUST look like this example (structure only, values will differ):

{
  "selector_type": "xpath",
  "primary_selector": "//button[contains(translate(normalize-space(.), 'GET STARTED', 'get started'), 'get started') or contains(translate(@aria-label, 'GET STARTED', 'get started'), 'get started')]",
  "fallback_selectors": [
    "//button[normalize-space(text())='Get Started']",
    "[aria-label='Get Started']"
  ],
  "confidence": 0.95
}

Return ONLY the JSON object. No extra text.
`;


// export async function generateResilientSelector(input: {
//   target_page_url: string;
//   target_element_description: string;
//   selection_dom_snapshot?: string | null;
// }) {

//   if (!env.GEMINI_API_KEY) {
//     throw new Error("GEMINI_API_KEY not configured on the server.");
//   }

//   const userPrompt = `
// The user is creating a guide step for the page:
// "${input.target_page_url}"

// Target element description:
// "${input.target_element_description}"

// ${
//   input.selection_dom_snapshot
//     ? `Relevant HTML snapshot of the selected area:\n${input.selection_dom_snapshot}`
//     : "No HTML snapshot is provided. You must infer from description only."
// }

// Your goal:
// Generate the most reliable, device-independent selectors that will work across:
// - Desktop
// - Tablet
// - Mobile
// - Responsive layouts

// Return STRICT JSON format:
// {
//   "primary_selector": "...",
//   "fallback_selectors": ["...", "..."]
// }
// `;

//   // ✅ FIXED URL (v1 + stable model)
//   const url = `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${env.GEMINI_API_KEY}`;

//   const payload = {
//     contents: [
//       {
//         role: "user",
//         parts: [{ text: userPrompt }],
//       },
//     ],
//   };

//   const resp = await fetch(url, {
//     method: "POST",
//     headers: {
//       "Content-Type": "application/json",
//     },
//     body: JSON.stringify(payload),
//   });

//   if (!resp.ok) {
//     const errorText = await resp.text();
//     throw new Error(`Gemini HTTP ${resp.status}: ${errorText}`);
//   }

//   const data = await resp.json();

//   const textResponse =
//     data?.candidates?.[0]?.content?.parts?.[0]?.text;

//   if (!textResponse) {
//     throw new Error("Gemini returned an empty response.");
//   }

//   let selectorResult: any;

//   try {
//     selectorResult = JSON.parse(textResponse.trim());
//   } catch (err) {
//     throw new Error(
//       "AI did not return valid JSON. Raw output:\n" + textResponse
//     );
//   }

//   if (
//     !selectorResult.primary_selector ||
//     !Array.isArray(selectorResult.fallback_selectors)
//   ) {
//     throw new Error("AI response missing required selectors.");
//   }

//   return selectorResult;
// }
export async function generateResilientSelector(input: {
  target_page_url: string;
  target_element_description: string;
  selection_dom_snapshot?: string | null;
}) {

  const source = input.selection_dom_snapshot || input.target_element_description;

  if (!source) {
    throw new Error("Element description is required.");
  }

  // Extract tag
  const tagMatch = source.match(/Tag:\s*([a-zA-Z0-9]+)/i);
  const tag = tagMatch ? tagMatch[1].toLowerCase() : null;

  // Extract visible text
  const textMatch = source.match(/Visible text:\s*"([^"]+)"/i);
  const visibleText = textMatch ? textMatch[1] : null;

  // Extract class attribute
  const classMatch = source.match(/class="([^"]+)"/i);
  const classes = classMatch ? classMatch[1].split(" ").filter(Boolean) : [];

  // Extract HTML
  const htmlMatch = source.match(/<[^>]+>.*<\/[^>]+>/s);
  const html = htmlMatch ? htmlMatch[0] : null;

  const selectors: string[] = [];

  // 1️⃣ Class selector
  if (tag && classes.length) {
    selectors.push(`${tag}.${classes.join(".")}`);
  }

  // 2️⃣ Text selector
  if (tag && visibleText) {
    selectors.push(`${tag}:contains("${visibleText}")`);
  }

  // 3️⃣ Attribute selector
  if (classes.length) {
    selectors.push(`[class="${classes.join(" ")}"]`);
  }

  // 4️⃣ Tag fallback
  if (tag) {
    selectors.push(tag);
  }

  return {
    primary_selector: selectors[0] || null,
    fallback_selectors: selectors.slice(1, 6)
  };
}

