import { pool } from "../db";

export class SharedComponentRepository {
  constructor(private db: typeof pool = pool) {}

  async create(p: Record<string, any>): Promise<any> {
    const r = await this.db.query(
      `CALL sp_create_shared_component($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,$15,$16,$17,$18,$19,NULL,$20,$21,$22)`,
      [
        p.productId,
        p.type,
        p.name,
        p.category ?? null,
        p.language ?? null,
        p.editorMode ?? null,
        p.contentText ?? null,
        p.contentHtml ?? null,
        p.term ?? null,
        p.definition ?? null,
        p.valueText ?? null,
        JSON.stringify(p.propsSchema ?? {}),
        JSON.stringify(p.refs ?? []),
        p.fileUrl ?? null,
        p.storagePath ?? null,
        p.mimeType ?? null,
        p.tags ?? null,
        p.visibility ?? null,
        p.createdBy,
        // Source PDF (exact-fidelity rendering of imported documents)
        p.sourcePdfUrl ?? null,
        p.pageCount ?? null,
        p.pdfHeadings ?? null,
      ]
    );
    return (r.rows[0] as { o_result: any }).o_result;
  }

  async list(q: {
    productId: string;
    type?: string;
    status: string;
    search?: string;
    page: number;
    limit: number;
  }): Promise<any> {
    const r = await this.db.query(
      `CALL sp_get_shared_components($1,$2,$3,$4,$5,$6,NULL)`,
      [q.productId, q.type ?? null, q.status, q.search ?? null, q.page, q.limit]
    );
    return (r.rows[0] as { o_result: any }).o_result;
  }

  async update(componentId: string, p: Record<string, any>) {
    await this.db.query(
      `CALL sp_update_shared_component($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        componentId,
        p.contentText ?? null,
        p.contentHtml ?? null,
        p.propsSchema !== undefined ? JSON.stringify(p.propsSchema) : null,
        p.refs !== undefined ? JSON.stringify(p.refs) : null,
        p.valueText ?? null,
        p.term ?? null,
        p.definition ?? null,
        p.userId,
        p.fileUrl ?? null,
        p.storagePath ?? null,
        p.mimeType ?? null,
        p.tags ?? null,
      ]
    );
    return { success: true };
  }

  async publish(componentId: string, userId: string) {
    await this.db.query(`CALL sp_publish_shared_component($1,$2)`, [
      componentId,
      userId,
    ]);
    return { success: true };
  }

  async unpublish(componentId: string, userId: string) {
    await this.db.query(`CALL sp_unpublish_shared_component($1,$2)`, [
      componentId,
      userId,
    ]);
    return { success: true };
  }

  async archive(componentId: string, userId: string) {
    await this.db.query(`CALL sp_archive_shared_component($1,$2)`, [
      componentId,
      userId,
    ]);
    return { success: true };
  }

  async remove(componentId: string, userId: string) {
    await this.db.query(`CALL sp_delete_shared_component($1,$2)`, [componentId, userId]);
    return { deleted: true };
  }

  async getById(componentId: string): Promise<any> {
    const r = await this.db.query(`CALL sp_get_shared_component($1,NULL)`, [
      componentId,
    ]);
    return (r.rows[0] as { o_result: any }).o_result;
  }

  async getBySlug(
    productId: string,
    type: string,
    slug: string,
    status = "published"
  ): Promise<any> {
    const r = await this.db.query(
      `CALL sp_get_shared_component_by_slug($1,$2,$3,$4,NULL)`,
      [productId, type, slug, status]
    );
    return (r.rows[0] as { o_result: any }).o_result;
  }

  async versions(componentId: string): Promise<any> {
    const r = await this.db.query(
      `CALL sp_get_shared_component_versions($1,NULL)`,
      [componentId]
    );
    return (r.rows[0] as { o_result: any }).o_result;
  }

  async restore(componentId: string, versionNumber: number, userId: string) {
    await this.db.query(`CALL sp_restore_shared_component($1,$2,$3)`, [
      componentId,
      versionNumber,
      userId,
    ]);
    return { success: true };
  }

  async recordUsage(componentId: string, articleId: string, insertedBy?: string) {
    await this.db.query(`CALL sp_record_shared_usage($1,$2,$3)`, [
      componentId,
      articleId,
      insertedBy ?? null,
    ]);
    return { success: true };
  }

  async getUsage(componentId: string): Promise<any> {
    const r = await this.db.query(`CALL sp_get_shared_usage($1,NULL)`, [
      componentId,
    ]);
    return (r.rows[0] as { o_result: any }).o_result;
  }
}
