import { env } from "./config/env";
import app from "./app";
import { pool } from "./db";
import { logger } from "./middleware/logger";
import { initSessionReplaySchema } from "./db/sessionReplay.init";
import { initAssetSchema } from "./db/assetSchema.init";
import { initSharedComponentsSchema } from "./db/sharedComponents.init";
import { initKnowledgeSchema } from "./db/knowledgeSchema.init";
import { startPublishScheduler } from "./services/publishScheduler.service";

async function start(): Promise<void> {
  try {
    if (env.DATABASE_URL) {
      try {
        const client = await pool.connect();
        client.release();
        await initSessionReplaySchema((text: string, values?: unknown[]) =>
          pool.query(text, values as any),
        );
        await initAssetSchema((text: string, values?: unknown[]) =>
          pool.query(text, values as any),
        );
        await initSharedComponentsSchema((text: string, values?: unknown[]) =>
          pool.query(text, values as any),
        );
        await initKnowledgeSchema((text: string, values?: unknown[]) =>
          pool.query(text, values as any),
        );
      } catch (dbErr: any) {
        logger.error({
          msg: "db_connect_failed",
          error: dbErr.message,
        });
        // Production must never accept traffic against a partially migrated
        // Knowledge Hub schema. Development keeps the historical permissive
        // behavior unless explicitly enabled for migration testing.
        if (process.env.NODE_ENV === "production" || process.env.FAIL_FAST_DB_INIT === "true") {
          throw dbErr;
        }
      }
    } else {
      logger.warn({ msg: "db_not_configured" });
    }

    // Vercel runs the exported app as a serverless function, so it must not
    // open a port or start background timers there. Any other host (Render,
    // Railway, a VM, Docker) must listen in production too, otherwise the
    // service accepts no traffic at all.
    if (!process.env.VERCEL) {
      app.listen(env.PORT, () => {
        logger.info({ msg: "server_started", port: env.PORT });
      });
      // Scheduled publishing: polls tbl_articles_details for due rows.
      startPublishScheduler();
    }
  } catch (e: any) {
    logger.error({ msg: "server_start_failed", error: e.message });
    process.exit(1);
  }
}

start();
