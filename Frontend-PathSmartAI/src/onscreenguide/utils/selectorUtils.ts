export type ElementMeta = {
  id?: string;
  tag: string;
  text: string;
  ariaLabel: string;
  classList: string[];
};

export type SelectorCandidates = {
  primarySelector: string;
  fallbackSelectors: string[];
};

export function buildElementMeta(el: HTMLElement): ElementMeta {
  return {
    id: el.id || "",
    tag: el.tagName.toLowerCase(),
    text: (el.innerText || "").slice(0, 100),
    ariaLabel: el.getAttribute("aria-label") || "",
    classList: Array.from(el.classList || []),
  };
}

export function buildSelectorCandidates(meta: ElementMeta): SelectorCandidates {
  const fallbackSelectors: string[] = [];
  let primarySelector = "";

  if (meta.id) {
    primarySelector = `#${meta.id}`;
    fallbackSelectors.push(primarySelector);
  }

  if (meta.ariaLabel) {
    const ariaSel = `[aria-label="${meta.ariaLabel.replace(/"/g, '\\"')}"]`;
    if (!primarySelector) primarySelector = ariaSel;
    if (!fallbackSelectors.includes(ariaSel)) fallbackSelectors.push(ariaSel);
  }

  if (meta.classList.length > 0) {
    const classSel = `${meta.tag}.${meta.classList.join(".")}`;
    if (!primarySelector) primarySelector = classSel;
    if (!fallbackSelectors.includes(classSel)) fallbackSelectors.push(classSel);
  }

  const tagSel = meta.tag;
  if (!primarySelector) primarySelector = tagSel;
  if (!fallbackSelectors.includes(tagSel)) fallbackSelectors.push(tagSel);

  return { primarySelector, fallbackSelectors };
}
