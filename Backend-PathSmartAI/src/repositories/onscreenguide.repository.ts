import {pool} from "../db/index";

export async function createSessionRepo(
  sessionId: string,
  userId: string,
  main_title:string,
  main_description:string,
  product_id: string
) {
  const client = await pool.connect();
  
  try {
    await client.query(
      `CALL usp_create_session($1::uuid,$2::uuid,$3,$4,$5::uuid);`,
      [sessionId,product_id,main_title,main_description,userId]
    );
  } finally {
    client.release();
  }
}


export async function createSessionStepRepo(payload: any) {
  const client = await pool.connect();
  try {
    const screenshot =
  payload.screenshot && payload.screenshot.trim() !== ""
    ? payload.screenshot
    : null;
    console.log("Repository");
   const result= await client.query(
      `CALL usp_on_screen_session_steps(
        $1::uuid,
        $2::uuid,
        $3::int,
        $4,
        $5::jsonb,
        $6::jsonb,
        $7::jsonb,
        $8,
        $9,
        $10,
        $11,
        $12
      );`,
      [
        payload.stepId,
        payload.sessionId,
        payload.stepOrder,
        payload.primarySelector,
        JSON.stringify(payload.fallbackSelectors),
        JSON.stringify(payload.geometry),
        JSON.stringify(payload.elementMeta),
        screenshot,
        payload.aiTitle,
        payload.aiDescription,
        payload.cfg || null,
        payload.url || null
      ]
    );
    console.log("Repository - Create Session Step:", result);
    return result;
  }
  catch(error: any){
    console.error("Error in createSessionStepRepo:", error.message);
    throw error;
  } 
  finally {
    client.release();
  }
}


export async function completeSessionRepo(sessionId: string) {
  const client = await pool.connect();
  try {
    await client.query(
      `CALL usp_complete_session($1::uuid);`,
      [sessionId]
    );
  } finally {
    client.release();
  }
}

export async function getSessionForReviewRepo(
  sessionId: string
) {
  const client = await pool.connect();
  try {
    const result = await client.query(
      `CALL usp_get_session_for_review($1::uuid, NULL);`,
      [sessionId]
    );

    return result.rows?.[0]?.o_result || null;

  } finally {
    client.release();
  }
}

export async function updateSessionStepsBySessionIdRepo(payload: any) {
  const client = await pool.connect();

  try {
    console.log("Repository - Bulk Update Steps");

    // Normalize payload for DB
    const stepsPayload = payload.steps.map((step: any) => ({
      step_id: step.stepId,
      step_order: step.stepOrder,
      primary_selector: step.primarySelector,
      fallback_selectors: step.fallbackSelectors || [],
      geometry: step.geometry || {},
      element_meta: step.elementMeta || {},
      screenshot:step.screenshot && step.screenshot.trim() !== ""
          ? step.screenshot
          : null,
      ai_title: step.aiTitle,
      ai_description: step.aiDescription,
      cfg: step.cfg ?? null,
      step_url: step.step_url ?? null
    }));

    const result = await client.query(
      `CALL usp_bulk_update_on_screen_session_steps(
        $1::uuid,
        $2::jsonb
      );`,
      [
        payload.sessionId,
        JSON.stringify(stepsPayload)
      ]
    );

    console.log("Repository - Bulk Update Result:", result);
    return result;
  } catch (error: any) {
    console.error(
      "Error in updateSessionStepsBySessionIdRepo:",
      error.message
    );
    throw error;
  } finally {
    client.release();
  }
}

export async function getOnScreenSessionsByUserIdRepo(
  userId: string
) {
  const client = await pool.connect();

  try {
    console.log("Repository - Get Sessions By User");

    // 1️⃣ Start transaction
    await client.query("BEGIN");

    // 2️⃣ Call procedure with cursor name
    await client.query(
      `CALL usp_get_on_screen_sessions_by_user_id(
        $1::uuid,
        $2
      );`,
      [userId, "session_cursor"]
    );

    // 3️⃣ Fetch data from cursor
    const result = await client.query(
      `FETCH ALL FROM session_cursor;`
    );

    // 4️⃣ Commit transaction
    await client.query("COMMIT");

    return result.rows;
  } catch (error: any) {
    await client.query("ROLLBACK");

    console.error(
      "Error in getOnScreenSessionsByUserIdRepo:",
      error.message
    );
    throw error;
  } finally {
    client.release();
  }
}
