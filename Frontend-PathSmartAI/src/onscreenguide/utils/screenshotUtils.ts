import html2canvas from "html2canvas";

export async function captureClickScreenshot(
  rect: { x: number; y: number; width: number; height: number }
): Promise<string> {
  const canvas = await html2canvas(document.body, {
    scrollX: -window.scrollX,
    scrollY: -window.scrollY,
    useCORS: true,
    allowTaint: true,
    ignoreElements: (element) => {
      // Ignore our own overlays to avoid capturing them if they are present
      return element.classList.contains("ps-recorder-overlay") || 
             element.id === "ps-builder-status";
    }
  });
  
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Adjust coordinates for full-page canvas (add scroll offsets)
    // rect.x/y are viewport-relative (getBoundingClientRect)
    // html2canvas(document.body) creates a canvas for the full document
    const x = rect.x + window.scrollX;
    const y = rect.y + window.scrollY;
    const { width, height } = rect;
    
    // Draw Orange Highlight Border
    ctx.strokeStyle = "#f97316"; // Orange-500
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, width, height);

    // Draw Gradient Background Overlay
    // Create a linear gradient from top-left to bottom-right of the element
    const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
    gradient.addColorStop(0, "rgba(249, 115, 22, 0.1)"); // Light orange transparent
    gradient.addColorStop(0.5, "rgba(249, 115, 22, 0.2)"); // Slightly more opaque
    gradient.addColorStop(1, "rgba(249, 115, 22, 0.1)");

    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, width, height);
    
    // Optional: Draw a "Click" target circle at the center or click point?
    // User asked for "area clickable area should be highlighted", so rect is better.
  }
  return canvas.toDataURL("image/png");
}

