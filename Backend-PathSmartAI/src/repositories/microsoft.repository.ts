import {pool} from "../db/index";



export async function insertMicrosoftIntegrationSP(
  userId: string,
  microsoftUserId: string,
  email: string,
  accessToken: string,
  refreshToken: string,
  expiresAt: Date,
  isConnected: boolean
) {
  const client = await pool.connect();

  try {
    console.log("Calling usp_insert_microsoft_integration");

    await client.query(
      `CALL usp_insert_microsoft_integration(
        $1::uuid,
        $2::varchar,
        $3::varchar,
        $4::text,
        $5::text,
        $6::timestamp,
        $7::boolean
      );`,
      [
        userId,
        microsoftUserId,
        email,
        accessToken,
        refreshToken,
        expiresAt,
        isConnected
      ]
    );

    return true;

  } catch (err: any) {
    console.error("insertMicrosoftIntegrationSP error:", err);
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function getMicrosoftIntegrationSP(userId: string) {
  const client = await pool.connect();

  try {
    console.log("Calling usp_get_microsoft_integration with:", userId);

    // 1️⃣ Start transaction
    await client.query("BEGIN");

    // 2️⃣ Call stored procedure with cursor name
    await client.query(
      `CALL usp_get_microsoft_integration($1::uuid, $2);`,
      [userId, "microsoft_cursor"]
    );

    // 3️⃣ Fetch data from cursor
    const result = await client.query(
      `FETCH ALL FROM microsoft_cursor;`
    );

    // 4️⃣ Commit transaction
    await client.query("COMMIT");
    console.log("SP result:", result.rows);

    return result.rows;

  } catch (err: any) {
    await client.query("ROLLBACK");
    console.error("getMicrosoftIntegrationSP error:", err.message);
    throw new Error(err.message);
  } 
}

export async function disconnectMicrosoftIntegrationSP(userId: string) {
  const client = await pool.connect();

  try {
    console.log("Calling usp_disconnect_microsoft_integration");

    await client.query(
      `CALL usp_disconnect_microsoft_integration($1::uuid);`,
      [userId]
    );

    return true;

  } catch (err: any) {
    console.error("disconnectMicrosoftIntegrationSP error:", err);
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function insertMicrosoftGuideDetailsSP(
  guideId: string,
  userId: string,
  driveItemId: string | null,
  driveWebUrl: string | null,
  driveParentId: string | null,
  driveName: string | null,
  driveVersion: string | null,
  currentVersion: number = 1,
  syncStatus: string = "in_sync",
  lastKnownEtag: string | null,
  lastSyncedAt: Date | null,
  lastExternalModified: Date | null,
  fileSize: number | null,
  fileHash: string | null
) {
  const client = await pool.connect();

  try {
    console.log("Calling usp_insert_microsoft_guide_details");

    await client.query(
      `CALL usp_insert_microsoft_guide_details(
        $1::uuid,
        $2::uuid,
        $3::text,
        $4::text,
        $5::text,
        $6::text,
        $7::text,
        $8::int,
        $9::text,
        $10::text,
        $11::timestamp,
        $12::timestamp,
        $13::bigint,
        $14::text
      );`,
      [
        guideId,
        userId,
        driveItemId,
        driveWebUrl,
        driveParentId,
        driveName,
        driveVersion,
        currentVersion,
        syncStatus,
        lastKnownEtag,
        lastSyncedAt,
        lastExternalModified,
        fileSize,
        fileHash
      ]
    );

    return true;

  } catch (err: any) {
    console.error("insertMicrosoftGuideDetailsSP error:", err);
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function getMicrosoftGuideByGuideAndUserSP(
  guideId: string,
  userId: string
) {
  const client = await pool.connect();
  const cursorName = "guide_cursor";

  try {
    await client.query("BEGIN");

    await client.query(
      `CALL public.usp_get_microsoft_guide_user_id($1::uuid, $2::uuid, $3);`,
      [guideId, userId, cursorName]
    );

    const result = await client.query(`FETCH ALL FROM ${cursorName};`);

    await client.query("COMMIT");

    return result.rows[0] || null;

  } catch (err: any) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}


