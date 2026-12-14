import { insertOne, insertMany, getById, updateOne, deleteById, runQuery, callProcedure } from "../db/helpers";
import { TourStep } from "../models";
import { pool } from "../db";

export async function createTourStep(tourId: string, data: { title: string; description?: string | null; step_order: number }) {
  const rows = await insertOne<TourStep>("tour_steps", {
    tour_id: tourId,
    title: data.title,
    description: data.description ?? null,
    step_order: data.step_order
  });
  return rows[0];
}

export async function createTourStepsBulkSP(
  tourId: string,
  productId: string,
  userId: string,
  steps: any[]
) {
  const client = await pool.connect();
    console.log(tourId, productId, userId, steps,"repository");
  try {
    const result = await client.query(
      `CALL public.usp_create_tour_steps_batch($1::uuid,$2::uuid,$3::uuid,$4::jsonb);`,
      [tourId, productId, userId, JSON.stringify(steps)]
    );
   console.log(result,"result");
    return { success: true };
  } catch (err: any) {
    console.log(err,"err");
    throw new Error(err.message);
  } finally {
    console.log("final")
    client.release();
  }
}

export async function updateTourStepsBulkSP(
  tourId: string,
  productId: string,
  userId: string,
  payload1: any   // <-- full payload
) {
  const client = await pool.connect();
  console.log(tourId, productId, userId, payload1,"repository update");
  try {
    
    const result=await client.query(
  `CALL usp_update_tour_steps_bulk(
     $1::uuid,
     $2::uuid,
     $3::uuid,
     $4::jsonb
   );`,
  [
    tourId,
    productId,
    userId,
    JSON.stringify(payload1) // must be ARRAY
  ]
);
    console.log(result,"update result check");
    return { success: true };
  } catch (err: any) {
    console.log(err,"err");
    throw new Error(err.message);
  } finally {
    console.log("final reposirtory")
    client.release();
  }
}

export async function listStepsByTour(tourId: string) {
  const sql = "SELECT * FROM tour_steps WHERE tour_id = $1 ORDER BY step_order ASC";
  return runQuery<TourStep>(sql, [tourId]);
}

export async function listStepsByTourAndUserSP(
  tourId: string,
  userId: string
) {
  const client = await pool.connect();

  try {
    console.log("Calling SP with:", tourId, userId);

    // ✅ 1. Call the stored procedure
   const result= await client.query(
      `CALL public.usp_get_tour_steps_by_tour_and_user($1::uuid, $2::uuid, NULL);`,
      [tourId, userId]
    );
   console.log(result.rows[0].o_result,"result");
 
    return result.rows[0].o_result;

  } catch (err: any) {
    console.log("listStepsByTourAndUserSP error:", err);
    throw new Error(err.message);
  } finally {
    console.log("release connection");
    client.release();
  }
}


export async function getTourStepById(id: string, type?: string) {
  const client = await pool.connect();
  console.log(id,"repository id");
  try {
    const result = await client.query(
      `CALL public.usp_get_tour_steps_by_tour_id($1::uuid,$2,NULL);`,
      [id, type]
    );
    console.log(result,"res");
    console.log(result.rows[0].o_result,"result rows");
    return result.rows[0]?.o_result ?? [];
  } finally {
    client.release();
  }
}

export async function updateTourStep(id: string, data: { title?: string; description?: string | null; step_order?: number }) {
  const rows = await updateOne<TourStep>("tour_steps", id, data);
  return rows[0] ?? null;
}

export async function deleteTourStep(id: string) {
  return deleteById<TourStep>("tour_steps", id);
}
