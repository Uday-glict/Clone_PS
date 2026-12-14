import { buildDomPrompt } from "./buildDomPrompt";
import { generateResilientSelector } from "./generateResilientSelector";

export const PICKER_SCRIPT_CONTENT = `
(function () {
   let isPicking = false;
   let overlay = null;
   let previewOverlay = null;

   function createOverlay() {
     if (document.getElementById("pathsmart-picker-overlay-injected")) {
        overlay = document.getElementById("pathsmart-picker-overlay-injected");
     } else {
        overlay = document.createElement("div");
        overlay.id = "pathsmart-picker-overlay-injected";
        overlay.style.position = "absolute";
        overlay.style.pointerEvents = "none";
        overlay.style.border = "2px solid #4f46e5";
        overlay.style.background = "rgba(79,70,229,0.12)";
        overlay.style.zIndex = "2147483647";
        document.body.appendChild(overlay);
     }

     if (document.getElementById("pathsmart-preview-overlay-injected")) {
        previewOverlay = document.getElementById("pathsmart-preview-overlay-injected");
     } else {
        previewOverlay = document.createElement("div");
        previewOverlay.id = "pathsmart-preview-overlay-injected";
        previewOverlay.style.position = "absolute";
        previewOverlay.style.pointerEvents = "none";
        previewOverlay.style.border = "4px solid #f97316";
        previewOverlay.style.background = "linear-gradient(135deg, rgba(249,115,22,0.28), rgba(255,160,64,0.22))";
        previewOverlay.style.boxShadow = "0 10px 30px rgba(249, 115, 22, 0.35)";
        previewOverlay.style.borderRadius = "10px";
        previewOverlay.style.zIndex = "2147483646";
        previewOverlay.style.display = "none";
        previewOverlay.style.transition = "all 0.3s ease-out";
        document.body.appendChild(previewOverlay);
     }
   }

   function highlight(el) {
     if (!overlay) return;
     const r = el.getBoundingClientRect();
     overlay.style.top = (r.top + window.scrollY) + "px";
     overlay.style.left = (r.left + window.scrollX) + "px";
     overlay.style.width = r.width + "px";
     overlay.style.height = r.height + "px";
   }

   function showPreview(selectors) {
      if (!previewOverlay) createOverlay();
      
      let el = null;
      // Try selectors in order
      for (const sel of selectors) {
         if (!sel) continue;
         try {
             // Try CSS
             try {
                const found = document.querySelector(sel);
                if (found) { el = found; break; }
             } catch {}
             
             // Try XPath
             const xpathResult = document.evaluate(sel, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
             if (xpathResult.singleNodeValue) {
                el = xpathResult.singleNodeValue;
                break;
             }
             // Try prefixed XPath
             if (!sel.startsWith("/") && !sel.startsWith("(") && !sel.startsWith(".")) {
                 const xpathResult2 = document.evaluate("//" + sel, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
                 if (xpathResult2.singleNodeValue) {
                    el = xpathResult2.singleNodeValue;
                    break;
                 }
             }
         } catch (e) {}
      }

      if (el) {
         const r = el.getBoundingClientRect();
         previewOverlay.style.top = (r.top + window.scrollY) + "px";
         previewOverlay.style.left = (r.left + window.scrollX) + "px";
         previewOverlay.style.width = r.width + "px";
         previewOverlay.style.height = r.height + "px";
         previewOverlay.style.display = "block";
         
         el.scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
         previewOverlay.style.display = "none";
      }
   }

   function snapshot(el) {
     const attrs = {};
     if (el.attributes) {
        [...el.attributes].forEach(a => (attrs[a.name] = a.value));
     }

     return {
       tag: el.tagName.toLowerCase(),
       text: el.innerText?.trim().slice(0, 120) || null,
       attributes: attrs,
       role: el.getAttribute("role"),
       ariaLabel: el.getAttribute("aria-label"),
       html: el.outerHTML.slice(0, 2000)
     };
   }

   document.addEventListener("mousemove", e => {
     if (!isPicking) return;
     highlight(e.target);
   }, true);

   document.addEventListener(
     "click",
     e => {
       if (!isPicking) return;

       e.preventDefault();
       e.stopPropagation();

       const el = e.target;

       window.parent.postMessage(
         { type: "PATHSMART_ELEMENT_PICKED", payload: snapshot(el) },
         "*"
       );

       isPicking = false;
       if (overlay) overlay.style.display = "none";
     },
     true
   );

   window.addEventListener("message", e => {
     if (e.data?.type === "PATHSMART_PICKER_START") {
       isPicking = true;
       createOverlay();
       if (overlay) overlay.style.display = "block";
     }

     if (e.data?.type === "PATHSMART_PICKER_STOP") {
       isPicking = false;
       if (overlay) overlay.style.display = "none";
     }

     if (e.data?.type === "PATHSMART_PREVIEW_SELECTOR") {
         const locator = e.data.payload;
         const selectors = [locator.primary_selector, ...(locator.fallback_selectors || [])];
         showPreview(selectors);
     }
   });

   // Notify parent that the picker is ready (Handshake)
   window.parent.postMessage({ type: "PATHSMART_PICKER_READY" }, "*");
 })();
`;

export function startPicker(iframeRef: HTMLIFrameElement) {
  iframeRef.contentWindow?.postMessage(
    { type: "PATHSMART_PICKER_START" },
    "*"
  );
}

export function initPickerListener(pageUrl: string, onPick?: (data: { selector: string; details: string; raw: any }) => void) {
  const handler = async (e: MessageEvent) => {
    if (e.data?.type !== "PATHSMART_ELEMENT_PICKED") return;

    const domData = e.data.payload;
    const details = buildDomPrompt(domData);

    const selector = await generateResilientSelector({
      target_page_url: pageUrl,
      target_element_description: "User selected element via pointer",
      selection_dom_snapshot: details
    });

    console.log("✅ Selector generated:", selector);
    if (onPick) {
        onPick({
            selector,
            details,
            raw: domData
        });
    }
  };

  window.addEventListener("message", handler);
  return () => window.removeEventListener("message", handler);
}
