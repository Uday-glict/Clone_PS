import fs from "fs";
import path from "path";
import { promisify } from "util";

const readdir = promisify(fs.readdir);
const stat = promisify(fs.stat);
const unlink = promisify(fs.unlink);

export class CleanupUtil {
  private static TEMP_DIR = path.join(process.cwd(), "uploads", "temp");
  private static MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

  /**
   * Cleans up files in the temp directory that are older than the specified max age.
   */
  static async cleanupTempFiles(): Promise<void> {
    try {
      if (!fs.existsSync(this.TEMP_DIR)) {
        return;
      }

      const files = await readdir(this.TEMP_DIR);
      const now = Date.now();

      for (const file of files) {
        const filePath = path.join(this.TEMP_DIR, file);
        try {
          const fileStat = await stat(filePath);
          if (now - fileStat.mtimeMs > this.MAX_AGE_MS) {
            await unlink(filePath);
            // Using a simple log instead of console.log for production readiness
            console.log(`[Cleanup] Successfully removed stale temp file: ${file}`);
          }
        } catch (err) {
          console.error(`[Cleanup] Failed to process temp file ${file}:`, err);
        }
      }
    } catch (error) {
      console.error("[Cleanup] Critical error during scheduled temp file cleanup:", error);
    }
  }

  /**
   * Deletes a specific file immediately after processing.
   */
  static async deleteFile(filePath: string): Promise<void> {
    try {
      if (filePath && fs.existsSync(filePath)) {
        await unlink(filePath);
        console.log(`[Cleanup] Successfully removed temp file after processing: ${path.basename(filePath)}`);
      }
    } catch (error) {
      console.error(`[Cleanup] Failed to delete temp file ${filePath}:`, error);
    }
  }
}
