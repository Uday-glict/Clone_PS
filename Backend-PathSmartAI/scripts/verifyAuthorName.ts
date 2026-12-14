/**
 * Verifier for the Reader View author name.
 * Run: npx ts-node --transpile-only scripts/verifyAuthorName.ts
 *
 * The article detail payload must expose a real author (`tbl_users.full_name`)
 * and must never invent one.
 */
import { pool } from '../src/db';
import { KnowledgeService } from '../src/services/knowledge.service';
import { KnowledgeRepository } from '../src/repositories/knowledge.repository';

let fail = 0;
const check = (name: string, cond: boolean, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + extra}`);
  if (!cond) fail++;
};

(async () => {
  // Author resolution order mirrors the service: owner, then publisher, then
  // creator. In this database `user_id` is unset on every article.
  const owned = await pool.query(
    `SELECT a.article_id AS id, u.full_name
       FROM tbl_articles_details a
       JOIN tbl_users u
         ON u.id = COALESCE(a.user_id, a.published_by, a.created_by)
      WHERE a.published_version_id IS NOT NULL
        AND a.is_active
        AND u.full_name IS NOT NULL
        AND btrim(u.full_name) <> ''
      LIMIT 1`
  );

  if (owned.rows.length === 0) {
    check('a published article with a resolvable author exists', false, 'no fixture row');
  } else {
    const row = owned.rows[0];
    const detail: any = await KnowledgeService.getArticleDetails(row.id, 'published');
    check('authorName present in the payload', 'authorName' in detail, Object.keys(detail).join(','));
    check(
      'authorName matches tbl_users.full_name',
      detail.authorName === row.full_name,
      `api=${JSON.stringify(detail.authorName)} db=${JSON.stringify(row.full_name)}`
    );
  }

  const unknown = await KnowledgeRepository.getUserDisplayName(
    '00000000-0000-4000-8000-000000000000'
  );
  check('unknown user resolves to null', unknown === null, String(unknown));

  console.log(fail === 0 ? 'ALL PASS' : `${fail} FAILURES`);
  await pool.end();
  process.exitCode = fail ? 1 : 0;
})().catch(async (e) => {
  console.error('RUNNER ERROR', e);
  try {
    await pool.end();
  } catch {
    /* already closed */
  }
  process.exitCode = 1;
});
