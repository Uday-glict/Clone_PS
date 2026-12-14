import React from "react";
import tippy, { type Instance } from "tippy.js";
import "tippy.js/dist/tippy.css";
import "tippy.js/themes/light-border.css";

/**
 * Mounts glossary hover popups on `.glossary-term` spans inside `root`.
 * Popup content comes from each span's `data-definition` attribute
 * (written server-side by POST /shared-components/resolve).
 * Returns a cleanup function that destroys all popups.
 */
export function mountGlossaryHover(root: HTMLElement | null): () => void {
  if (!root) return () => {};
  const instances: Instance[] = [];
  const terms = root.querySelectorAll<HTMLElement>(".glossary-term");
  terms.forEach((el) => {
    if (el.getAttribute("data-tippy-mounted") === "1") return;
    el.setAttribute("data-tippy-mounted", "1");
    const definition = el.getAttribute("data-definition") || "";
    const term = el.getAttribute("data-term") || el.textContent || "";
    instances.push(
      tippy(el, {
        content: `<div style="max-width:260px"><div style="font-weight:700;margin-bottom:4px">${escapeHtml(term)}</div><div style="font-size:12px;opacity:.9">${escapeHtml(definition)}</div></div>`,
        allowHTML: true,
        interactive: true,
        placement: "top",
        theme: "light-border",
        appendTo: () => document.body,
      })
    );
  });
  return () => {
    instances.forEach((i) => i.destroy());
    root
      .querySelectorAll<HTMLElement>('.glossary-term[data-tippy-mounted="1"]')
      .forEach((el) => el.removeAttribute("data-tippy-mounted"));
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * React wrapper: re-mounts glossary hover popups whenever the rendered
 * article HTML changes. Attach `containerRef` to the element that receives
 * the resolved article HTML via dangerouslySetInnerHTML.
 */
export function GlossaryHover({
  containerRef,
  html,
}: {
  containerRef: React.RefObject<HTMLElement>;
  html: string;
}) {
  React.useEffect(() => {
    const cleanup = mountGlossaryHover(containerRef.current);
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, html]);
  return null;
}

export default GlossaryHover;
