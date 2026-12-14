
/**
 * Removes the browser chrome (tabs, address bar) from a base64 screenshot by cropping the top portion.
 * 
 * @param base64Image - The original base64 encoded image string.
 * @param headerHeight - The height of the browser chrome to crop (default: 120px).
 * @returns A Promise resolving to the cropped base64 image string.
 */
export const removeBrowserChrome = (
  base64Image: string,
  headerHeight: number = 120
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.src = base64Image;
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");

        if (!ctx) {
          reject(new Error("Could not get canvas context"));
          return;
        }

        // Calculate new dimensions
        // We crop the top 'headerHeight' pixels
        const newWidth = img.width;
        const newHeight = Math.max(0, img.height - headerHeight);

        // Set canvas to the new cropped size
        canvas.width = newWidth;
        canvas.height = newHeight;

        // Draw the image shifted up by 'headerHeight'
        // source(x, y, w, h) -> dest(x, y, w, h)
        // We draw the entire width, but start reading from y=headerHeight
        ctx.drawImage(
          img,
          0, headerHeight, img.width, newHeight, // Source: x, y, w, h
          0, 0, newWidth, newHeight              // Dest: x, y, w, h
        );

        // Return clean base64
        resolve(canvas.toDataURL("image/png"));
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = (err) => {
      reject(new Error("Failed to load image for cropping"));
    };
  });
};
