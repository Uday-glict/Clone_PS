import { KnowledgeRepository } from "../repositories/knowledge.repository";
import { logger } from "../middleware/logger";

let timer: NodeJS.Timeout | null = null;
let running = false;

/**
 * Publish every article whose schedule is due. Runs on an interval from the
 * server process; also exported so the flow can be exercised synchronously.
 */
export async function runDueSchedules(): Promise<{ published: number; errors: number }> {
  if (running) return { published: 0, errors: 0 };
  running = true;
  let published = 0;
  let errors = 0;
  try {
    const due = await KnowledgeRepository.getDueScheduledArticles();
    for (const row of due) {
      try {
        // created_by is used as the actor when no explicit scheduler user exists.
        const actor = row.createdBy;
        if (!actor) {
          logger.warn({
            msg: "scheduled_publish_skipped_no_actor",
            articleId: row.articleId,
          });
          errors += 1;
          continue;
        }
        await KnowledgeRepository.publishArticle(row.articleId, actor);
        await KnowledgeRepository.clearArticleSchedule(row.articleId);
        published += 1;
        logger.info({
          msg: "scheduled_publish_done",
          articleId: row.articleId,
          articleName: row.articleName,
        });
      } catch (error: any) {
        errors += 1;
        logger.warn({
          msg: "scheduled_publish_failed",
          articleId: row.articleId,
          error: error?.message,
        });
      }
    }
  } catch (error: any) {
    errors += 1;
    logger.warn({ msg: "scheduled_publish_poll_failed", error: error?.message });
  } finally {
    running = false;
  }
  return { published, errors };
}

/** Start the poller once per process. */
export function startPublishScheduler(intervalMs = 15000): NodeJS.Timeout {
  if (timer) return timer;
  timer = setInterval(() => {
    void runDueSchedules();
  }, intervalMs);
  // Never keep the process alive just for the poller.
  timer.unref?.();
  void runDueSchedules();
  return timer;
}
