type RunQuery = (text: string, values?: unknown[]) => Promise<unknown>;

let initialized = false;
let initPromise: Promise<void> | null = null;

function sqlStatements(): string[] {
  return [
    `CREATE EXTENSION IF NOT EXISTS pgcrypto;`,

    `CREATE TABLE IF NOT EXISTS tbl_sessions_replay (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      product_id UUID NOT NULL,
      visitor_id TEXT,
      user_id TEXT,
      start_time TIMESTAMPTZ NOT NULL DEFAULT now(),
      end_time TIMESTAMPTZ,
      has_error BOOLEAN NOT NULL DEFAULT FALSE,
      replay_file TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );`,

    `CREATE INDEX IF NOT EXISTS idx_tbl_sessions_replay_product_start_time_desc
      ON tbl_sessions_replay (product_id, start_time DESC);`,

    `CREATE INDEX IF NOT EXISTS idx_tbl_sessions_replay_product_has_error_start_time_desc
      ON tbl_sessions_replay (product_id, has_error, start_time DESC);`,

    `CREATE INDEX IF NOT EXISTS idx_tbl_sessions_replay_product_user_start_time_desc
      ON tbl_sessions_replay (product_id, user_id, start_time DESC);`,

    `CREATE TABLE IF NOT EXISTS tbl_session_logs (
      id BIGSERIAL PRIMARY KEY,
      session_id UUID NOT NULL REFERENCES tbl_sessions_replay(id) ON DELETE CASCADE,
      log_type TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );`,

    `CREATE INDEX IF NOT EXISTS idx_tbl_session_logs_session_created_at
      ON tbl_session_logs (session_id, created_at ASC);`,

    `CREATE TABLE IF NOT EXISTS tbl_session_network (
      id BIGSERIAL PRIMARY KEY,
      session_id UUID NOT NULL REFERENCES tbl_sessions_replay(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      method TEXT NOT NULL,
      status INTEGER,
      duration INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );`,

    `CREATE INDEX IF NOT EXISTS idx_tbl_session_network_session_created_at
      ON tbl_session_network (session_id, created_at ASC);`,

    `CREATE TABLE IF NOT EXISTS tbl_session_errors (
      id BIGSERIAL PRIMARY KEY,
      session_id UUID NOT NULL REFERENCES tbl_sessions_replay(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      stack TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );`,

    `CREATE INDEX IF NOT EXISTS idx_tbl_session_errors_session_created_at
      ON tbl_session_errors (session_id, created_at ASC);`,

    `CREATE OR REPLACE PROCEDURE public.sp_create_session_replay(
      IN p_product_id UUID,
      IN p_visitor_id TEXT,
      IN p_user_id TEXT,
      IN p_start_time TIMESTAMPTZ,
      IN p_session_id UUID,
      OUT o_session_id UUID
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      BEGIN
        INSERT INTO tbl_sessions_replay (id, product_id, visitor_id, user_id, start_time)
        VALUES (
          COALESCE(p_session_id, gen_random_uuid()),
          p_product_id,
          p_visitor_id,
          p_user_id,
          COALESCE(p_start_time, now())
        )
        RETURNING id INTO o_session_id;
      EXCEPTION
        WHEN unique_violation THEN
          o_session_id := p_session_id;
      END;
    END;
    $$;`,

    `CREATE OR REPLACE PROCEDURE public.sp_update_session_replay_end(
      IN p_session_id UUID,
      IN p_end_time TIMESTAMPTZ,
      IN p_replay_file TEXT
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      UPDATE tbl_sessions_replay
      SET end_time = COALESCE(p_end_time, now()),
          replay_file = COALESCE(p_replay_file, replay_file)
      WHERE id = p_session_id;
    END;
    $$;`,

    `CREATE OR REPLACE PROCEDURE public.sp_insert_session_log(
      IN p_session_id UUID,
      IN p_log_type TEXT,
      IN p_message TEXT
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      INSERT INTO tbl_session_logs (session_id, log_type, message)
      VALUES (p_session_id, p_log_type, p_message);
    END;
    $$;`,

    `CREATE OR REPLACE PROCEDURE public.sp_insert_session_network(
      IN p_session_id UUID,
      IN p_url TEXT,
      IN p_method TEXT,
      IN p_status INTEGER,
      IN p_duration INTEGER
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      INSERT INTO tbl_session_network (session_id, url, method, status, duration)
      VALUES (p_session_id, p_url, p_method, p_status, p_duration);
    END;
    $$;`,

    `CREATE OR REPLACE PROCEDURE public.sp_insert_session_error(
      IN p_session_id UUID,
      IN p_message TEXT,
      IN p_stack TEXT
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      INSERT INTO tbl_session_errors (session_id, message, stack)
      VALUES (p_session_id, p_message, p_stack);

      UPDATE tbl_sessions_replay
      SET has_error = TRUE
      WHERE id = p_session_id;
    END;
    $$;`,

    `CREATE OR REPLACE PROCEDURE public.sp_get_session_replay(
      IN p_session_id UUID,
      INOUT p_cursor refcursor
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      OPEN p_cursor FOR
        SELECT id, product_id, visitor_id, user_id, start_time, end_time, has_error, replay_file, created_at
        FROM tbl_sessions_replay
        WHERE id = p_session_id;
    END;
    $$;`,

    `CREATE OR REPLACE PROCEDURE public.sp_get_sessions_by_product(
      IN p_product_id UUID,
      IN p_limit INT,
      IN p_before_start_time TIMESTAMPTZ,
      INOUT p_cursor refcursor
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      OPEN p_cursor FOR
        SELECT id, visitor_id, user_id, start_time, end_time, has_error, replay_file, created_at
        FROM tbl_sessions_replay
        WHERE product_id = p_product_id
          AND (p_before_start_time IS NULL OR start_time < p_before_start_time)
        ORDER BY start_time DESC
        LIMIT GREATEST(1, LEAST(p_limit, 500));
    END;
    $$;`,

    `CREATE OR REPLACE PROCEDURE public.sp_get_session_logs(
      IN p_session_id UUID,
      INOUT p_cursor refcursor
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      OPEN p_cursor FOR
        SELECT id, session_id, log_type, message, created_at
        FROM tbl_session_logs
        WHERE session_id = p_session_id
        ORDER BY created_at ASC;
    END;
    $$;`,

    `CREATE OR REPLACE PROCEDURE public.sp_get_session_network(
      IN p_session_id UUID,
      INOUT p_cursor refcursor
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      OPEN p_cursor FOR
        SELECT id, session_id, url, method, status, duration, created_at
        FROM tbl_session_network
        WHERE session_id = p_session_id
        ORDER BY created_at ASC;
    END;
    $$;`,

    `CREATE OR REPLACE PROCEDURE public.sp_get_session_errors(
      IN p_session_id UUID,
      INOUT p_cursor refcursor
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      OPEN p_cursor FOR
        SELECT id, session_id, message, stack, created_at
        FROM tbl_session_errors
        WHERE session_id = p_session_id
        ORDER BY created_at ASC;
    END;
    $$;`,

    `DROP FUNCTION IF EXISTS public.sp_get_sessions_by_user_product(UUID, TEXT, INTEGER, INTEGER);`,

    `CREATE OR REPLACE PROCEDURE public.sp_get_sessions_by_user_product(
      IN p_product_id UUID,
      IN p_user_id TEXT,
      IN p_page INTEGER,
      IN p_limit INTEGER,
      INOUT p_cursor refcursor
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      OPEN p_cursor FOR
        SELECT
          COUNT(*) OVER() AS total_count,
          s.id AS session_id,
          s.product_id,
          s.user_id,
          s.visitor_id,
          s.start_time,
          s.end_time,
          (EXTRACT(EPOCH FROM (COALESCE(s.end_time, now()) - s.start_time)) * 1000)::bigint AS duration_ms,
          (SELECT COUNT(*)::int FROM tbl_session_errors e WHERE e.session_id = s.id) AS error_count,
          s.has_error,
          s.created_at
        FROM tbl_sessions_replay s
        WHERE s.product_id = p_product_id
          AND s.user_id = p_user_id
        ORDER BY s.start_time DESC
        LIMIT GREATEST(1, LEAST(p_limit, 500))
        OFFSET GREATEST((GREATEST(p_page, 1) - 1) * GREATEST(LEAST(p_limit, 500), 1), 0);
    END;
    $$;`,

    `DROP FUNCTION IF EXISTS public.sp_get_session_replay_details(UUID);`,

    `CREATE OR REPLACE PROCEDURE public.sp_get_session_replay_details(
      IN p_session_id UUID,
      INOUT p_cursor refcursor
    )
    LANGUAGE plpgsql
    AS $$
    BEGIN
      OPEN p_cursor FOR
        SELECT
          s.id AS session_id,
          s.product_id,
          s.user_id,
          s.visitor_id,
          s.start_time,
          s.end_time,
          (EXTRACT(EPOCH FROM (COALESCE(s.end_time, now()) - s.start_time)) * 1000)::bigint AS duration_ms,
          (SELECT COUNT(*)::int FROM tbl_session_logs l2 WHERE l2.session_id = s.id) AS console_count,
          (SELECT COUNT(*)::int FROM tbl_session_network n2 WHERE n2.session_id = s.id) AS network_count,
          (SELECT COUNT(*)::int FROM tbl_session_errors e2 WHERE e2.session_id = s.id) AS error_count,
          s.has_error,
          COALESCE(
            (
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', l.id,
                  'log_type', l.log_type,
                  'message', l.message,
                  'created_at', l.created_at
                )
                ORDER BY l.created_at ASC
              )
              FROM tbl_session_logs l
              WHERE l.session_id = s.id
            ),
            '[]'::jsonb
          ) AS console,
          COALESCE(
            (
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', n.id,
                  'url', n.url,
                  'method', n.method,
                  'status', n.status,
                  'duration', n.duration,
                  'created_at', n.created_at
                )
                ORDER BY n.created_at ASC
              )
              FROM tbl_session_network n
              WHERE n.session_id = s.id
            ),
            '[]'::jsonb
          ) AS network,
          COALESCE(
            (
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', e.id,
                  'message', e.message,
                  'stack', e.stack,
                  'created_at', e.created_at
                )
                ORDER BY e.created_at ASC
              )
              FROM tbl_session_errors e
              WHERE e.session_id = s.id
            ),
            '[]'::jsonb
          ) AS errors,
          s.replay_file,
          s.created_at
        FROM tbl_sessions_replay s
        WHERE s.id = p_session_id;
    END;
    $$;`,
  ];
}

export async function initSessionReplaySchema(runQuery: RunQuery) {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const statements = sqlStatements();
    for (const stmt of statements) {
      await runQuery(stmt);
    }
    initialized = true;
  })();

  return initPromise;
}

