import { pool } from "../db";

export async function createSessionReplaySP(input: {
  productId: string;
  visitorId?: string | null;
  userId?: string | null;
  startTime?: Date | null;
  sessionId?: string | null;
}) {
  const client = await pool.connect();
  try {
    const result = await client.query(
      `CALL public.sp_create_session_replay($1::uuid, $2::text, $3::text, $4::timestamptz, $5::uuid, NULL);`,
      [
        input.productId,
        input.visitorId ?? null,
        input.userId ?? null,
        input.startTime ?? null,
        input.sessionId ?? null,
      ],
    );
    return result?.rows?.[0]?.o_session_id ?? input.sessionId ?? null;
  } finally {
    client.release();
  }

}

export async function updateSessionReplayEndSP(input: {
  sessionId: string;
  endTime?: Date | null;
  replayFile?: string | null;
}) {
  const client = await pool.connect();
  try {
    await client.query(
      `CALL public.sp_update_session_replay_end($1::uuid, $2::timestamptz, $3::text);`,
      [input.sessionId, input.endTime ?? null, input.replayFile ?? null],
    );
    return true;
  } finally {
    client.release();
  }
}

export async function insertSessionLogSP(input: {
  sessionId: string;
  logType: string;
  message: string;
}) {
  const client = await pool.connect();
  try {
    await client.query(
      `CALL public.sp_insert_session_log($1::uuid, $2::text, $3::text);`,
      [input.sessionId, input.logType, input.message],
    );
    return true;
  } finally {
    client.release();
  }
}

export async function insertSessionNetworkSP(input: {
  sessionId: string;
  url: string;
  method: string;
  status?: number | null;
  duration?: number | null;
}) {
  const client = await pool.connect();
  try {
    await client.query(
      `CALL public.sp_insert_session_network($1::uuid, $2::text, $3::text, $4::int, $5::int);`,
      [input.sessionId, input.url, input.method, input.status ?? null, input.duration ?? null],
    );
    return true;
  } finally {
    client.release();
  }
}

export async function insertSessionErrorSP(input: {
  sessionId: string;
  message: string;
  stack?: string | null;
}) {
  const client = await pool.connect();
  try {
    await client.query(
      `CALL public.sp_insert_session_error($1::uuid, $2::text, $3::text);`,
      [input.sessionId, input.message, input.stack ?? null],
    );
    return true;
  } finally {
    client.release();
  }
}

async function fetchCursor(client: any, cursorName: string) {
  const result = await client.query(`FETCH ALL FROM ${cursorName};`);
  return result.rows;
}

export async function getSessionReplaySP(sessionId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CALL public.sp_get_session_replay($1::uuid, $2);`, [
      sessionId,
      "sr_session_cursor",
    ]);
    const rows = await fetchCursor(client, "sr_session_cursor");
    await client.query("COMMIT");
    return rows[0] ?? null;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function listSessionsByProductSP(input: {
  productId: string;
  limit: number;
  beforeStartTime?: Date | null;
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CALL public.sp_get_sessions_by_product($1::uuid, $2::int, $3::timestamptz, $4);`, [
      input.productId,
      input.limit,
      input.beforeStartTime ?? null,
      "sr_list_cursor",
    ]);
    const rows = await fetchCursor(client, "sr_list_cursor");
    await client.query("COMMIT");
    return rows;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function listSessionLogsSP(sessionId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CALL public.sp_get_session_logs($1::uuid, $2);`, [sessionId, "sr_logs_cursor"]);
    const rows = await fetchCursor(client, "sr_logs_cursor");
    await client.query("COMMIT");
    return rows;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function listSessionNetworkSP(sessionId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CALL public.sp_get_session_network($1::uuid, $2);`, [
      sessionId,
      "sr_network_cursor",
    ]);
    const rows = await fetchCursor(client, "sr_network_cursor");
    await client.query("COMMIT");
    return rows;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function listSessionErrorsSP(sessionId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CALL public.sp_get_session_errors($1::uuid, $2);`, [
      sessionId,
      "sr_errors_cursor",
    ]);
    const rows = await fetchCursor(client, "sr_errors_cursor");
    await client.query("COMMIT");
    return rows;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function insertSessionLogsBulkSP(input: {
  sessionId: string;
  logs: Array<{ logType: string; message: string }>;
}) {
  if (!input.logs.length) return 0;
  const client = await pool.connect();
  try {
    for (const l of input.logs) {
      await client.query(`CALL public.sp_insert_session_log($1::uuid, $2::text, $3::text);`, [
        input.sessionId,
        l.logType,
        l.message,
      ]);
    }
    return input.logs.length;
  } finally {
    client.release();
  }
}

export async function insertSessionNetworkBulkSP(input: {
  sessionId: string;
  calls: Array<{ url: string; method: string; status?: number | null; duration?: number | null }>;
}) {
  if (!input.calls.length) return 0;
  const client = await pool.connect();
  try {
    for (const c of input.calls) {
      await client.query(
        `CALL public.sp_insert_session_network($1::uuid, $2::text, $3::text, $4::int, $5::int);`,
        [input.sessionId, c.url, c.method, c.status ?? null, c.duration ?? null],
      );
    }
    return input.calls.length;
  } finally {
    client.release();
  }
}

export async function insertSessionErrorsBulkSP(input: {
  sessionId: string;
  errors: Array<{ message: string; stack?: string | null }>;
}) {
  if (!input.errors.length) return 0;
  const client = await pool.connect();
  try {
    for (const e of input.errors) {
      await client.query(`CALL public.sp_insert_session_error($1::uuid, $2::text, $3::text);`, [
        input.sessionId,
        e.message,
        e.stack ?? null,
      ]);
    }
    return input.errors.length;
  } finally {
    client.release();
  }
}

export async function listSessionsByUserProductSP(input: {
  productId: string;
  userId: string;
  page: number;
  limit: number;
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CALL public.sp_get_sessions_by_user_product($1::uuid, $2::text, $3::int, $4::int, $5);`, [
      input.productId,
      input.userId,
      input.page,
      input.limit,
      "sr_user_product_cursor",
    ]);
    const rows = await fetchCursor(client, "sr_user_product_cursor");
    await client.query("COMMIT");
    return rows;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function getSessionReplayDetailsSP(sessionId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CALL public.sp_get_session_replay_details($1::uuid, $2);`, [
      sessionId,
      "sr_details_cursor",
    ]);
    const rows = await fetchCursor(client, "sr_details_cursor");
    await client.query("COMMIT");
    return rows;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
