import { pool } from "./index";
import { QueryResultRow } from "pg";
import { DatabaseError } from "../errors";

export async function runQuery<T extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []) {
  try {
    const res = await pool.query<T>(text, values as any[]);
    return res.rows;
  } catch (e: any) {
    throw new DatabaseError(e.message, e.code);
  }
}

export async function insertOne<T extends QueryResultRow = QueryResultRow>(table: string, data: Record<string, unknown>) {
  const keys = Object.keys(data);
  const placeholders = keys.map((_, i) => `$${i + 1}`).join(", ");
  const text = `INSERT INTO ${table} (${keys.join(", ")}) VALUES (${placeholders}) RETURNING *`;
  return runQuery<T>(text, Object.values(data));
}

export async function insertMany<T extends QueryResultRow = QueryResultRow>(table: string, columns: string[], rows: unknown[][]) {
  const values = rows.flat();
  const group = `(${columns.map((_, i) => `$${i + 1}`).join(", ")})`;
  const groups = rows.map((_, gi) => `(${columns.map((_, ci) => `$${gi * columns.length + ci + 1}`).join(", ")})`).join(", ");
  const text = `INSERT INTO ${table} (${columns.join(", ")}) VALUES ${groups} RETURNING *`;
  return runQuery<T>(text, values);
}

export async function getById<T extends QueryResultRow = QueryResultRow>(table: string, id: string | number, idColumn = "id") {
  const text = `SELECT * FROM ${table} WHERE ${idColumn} = $1 LIMIT 1`;
  const rows = await runQuery<T>(text, [id]);
  return rows[0] ?? null;
}

export async function executeProcedure<T extends QueryResultRow = QueryResultRow>(name: string, args: unknown[] = []) {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(", ");
  const text = `SELECT * FROM ${name}(${placeholders})`;
  return runQuery<T>(text, args);
}

export async function callProcedure<T extends QueryResultRow = QueryResultRow>(
  name: string,
  args: unknown[] = [],
): Promise<T[]> {
  const placeholders = args.length ? args.map((_, i) => `$${i + 1}`).join(", ") : "";
  const sql = `CALL ${name}(${placeholders})`;
  try {
    const result = await pool.query<T>(sql, args as any[]);
    if (result && result.rows) return result.rows as T[];
    return [] as T[];
  } catch (e: any) {
    console.error(`❌ Stored Procedure Error => ${name}`, e);
    throw new DatabaseError(e.message || "Database procedure call failed", e.code);
  }
}

export async function updateOne<T extends QueryResultRow = QueryResultRow>(
  table: string,
  id: string | number,
  data: Record<string, unknown>,
  idColumn = "id"
) {
  const keys = Object.keys(data);
  const setters = keys.map((k, i) => `${k} = $${i + 1}`).join(", ");
  const text = `UPDATE ${table} SET ${setters} WHERE ${idColumn} = $${keys.length + 1} RETURNING *`;
  return runQuery<T>(text, [...Object.values(data), id]);
}

export async function deleteById<T extends QueryResultRow = QueryResultRow>(
  table: string,
  id: string | number,
  idColumn = "id"
) {
  const text = `DELETE FROM ${table} WHERE ${idColumn} = $1 RETURNING *`;
  const rows = await runQuery<T>(text, [id]);
  return rows[0] ?? null;
}

export async function listAll<T extends QueryResultRow = QueryResultRow>(table: string) {
  const text = `SELECT * FROM ${table}`;
  return runQuery<T>(text);
}


