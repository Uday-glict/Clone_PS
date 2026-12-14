import { pool } from "../db";


export async function insertExportTourStepsSP(
  id: string,
  userId: string,
  tourId: string,
  createdBy: string
) {
  const client = await pool.connect();

  try {
    console.log("Calling sp_insert_export_tour_steps with:", {
      id,
      userId,
      tourId,
      createdBy,
    });

    await client.query(
      `CALL public.sp_insert_export_tour_steps(
        $1::uuid,
        $2::uuid,
        $3::uuid,
        $4::uuid
      );`,
      [id, userId, tourId, createdBy]
    );

    return true;
  } catch (err: any) {
    console.error("insertExportTourStepsSP error:", err);
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function insertExportTourStepsLogSP(
  id: string,
  userId: string,
  exportId: string,
  stepNo: number,
  stepStatus: string,
  stepError: string | null,
  stepSuccess: boolean,
  createdBy: string
) {
  const client = await pool.connect();

  try {
    console.log("Calling sp_insert_export_tour_steps_log_details with:", {
      id,
      userId,
      exportId,
      stepNo,
      stepStatus,
      stepError,
      stepSuccess,
      createdBy,
    });

    await client.query(
      `CALL public.sp_insert_export_tour_steps_log_details(
        $1::uuid,
        $2::uuid,
        $3::uuid,
        $4::integer,
        $5::text,
        $6::text,
        $7::boolean,
        $8::uuid
      );`,
      [
        id,
        userId,
        exportId,
        stepNo,
        stepStatus,
        stepError,
        stepSuccess,
        createdBy,
      ]
    );

    return true;
  } catch (err: any) {
    console.error("insertExportTourStepsLogSP error:", err);
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function insertExportTourStepsDetailsSP(
  tourId: string,
  steps: Array<{
    stepNo: number;
    aiTitle: string;
    aiDescription: string;
    aiSummary?: string;
    screenshotPath: string;
    highlightedScreenshotPath?: string;
  }>,
  createdBy: string
) {
  const client = await pool.connect();

  try {
    console.log("Calling sp_insert_export_tour_steps_details with:", {
      tourId,
      stepsCount: steps.length,
      createdBy,
    });

    await client.query(
      `CALL public.sp_insert_export_tour_steps_details(
        $1::uuid,
        $2::jsonb,
        $3::uuid
      );`,
      [
        tourId,
        JSON.stringify(steps), // 🔑 convert JS array → JSONB
        createdBy,
      ]
    );

    return true;
  } catch (err: any) {
    console.error("insertExportTourStepsDetailsSP error:", err);
    throw new Error(err.message);
  } finally {
    console.log("release connection");
    client.release();
  }
}

