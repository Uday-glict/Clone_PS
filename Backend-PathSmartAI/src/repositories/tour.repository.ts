import {  deleteById } from "../db/helpers";
import { Tour } from "../models";
import { pool } from "../db";

export async function createTourSP(data: {
  product_id: string;
  user_id: string;
  tour_name: string;
  tour_goal?: string | null;
}) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `CALL usp_create_tour(
        $1::uuid,
        $2::uuid,
        $3::text,
        $4::text,
        NULL
      );`,
      [
        data.product_id,
        data.user_id,
        data.tour_name,
        data.tour_goal ?? null
      ]
    );

    await client.query("COMMIT");

    // OUT parameters come in rows[0]
    return result?.rows?.[0] ?? null;

  } catch (err: any) {
    await client.query("ROLLBACK");
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function getTourByIdSP(tour_id: string) {
  const client = await pool.connect();

  try {
    console.log("Calling procedure with tour_id:", tour_id);
    const result = await client.query(
      `CALL usp_get_tour_by_id($1::uuid, NULL);`,
      [tour_id]
    );
    console.log(Array(result?.rows?.[0]?.o_result),"result");
    // OUT result is returned as o_result
    return Array(result?.rows?.[0]?.o_result);

  } catch (err: any) {
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function getTourByproductIdSP(product_id: string) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1️⃣ Call procedure with cursor name
    await client.query(
      `CALL usp_get_tours_by_product_id($1::uuid, 'tour_cursor');`,
      [product_id]
    );

    // 2️⃣ Fetch cursor data
    const fetchResult = await client.query(
      `FETCH ALL FROM tour_cursor;`
    );

    // 3️⃣ Commit transaction
    await client.query("COMMIT");

    return fetchResult.rows;

  } catch (err: any) {
    await client.query("ROLLBACK");
    throw new Error(err.message);
  } finally {
    client.release();
  }
}



export async function listToursByUserSP(user_id: string) {
  const client = await pool.connect();

  try {
    // Step 1: Call the procedure
    console.log("Calling procedure with user_id:", user_id);
    const result = await client.query(
      `CALL public.usp_get_tours_by_user($1::uuid, NULL);`,
      [user_id]
    );

    console.log(result,"result")

    return result?.rows?.[0].o_result || [];
  } catch (err: any) {
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function updateTourSP(
  tour_id: string,
  data: {
    tour_name?: string;
    tour_goal?: string | null;
    status?: string;
    is_active?: boolean;
    modified_by: string;
  }
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `CALL usp_update_tour(
        $1::uuid,
        $2::text,
        $3::text,
        $4::tour_status,
        $5::boolean,
        $6::uuid
      );`,
      [
        tour_id,
        data.tour_name ?? null,
        data.tour_goal ?? null,
        data.status ?? null,
        data.is_active ?? null,
        data.modified_by
      ]
    );

    await client.query("COMMIT");

    return await getTourByIdSP(tour_id);
  } catch (err: any) {
    await client.query("ROLLBACK");
    throw new Error(err.message);
  } finally {
    client.release();
  }
}


export async function deleteTourSP(
  tour_id: string,
  modified_by: string
) {
  const client = await pool.connect();

  try {
    console.log("Deleting tour:", tour_id, "by user:", modified_by);
    await client.query("BEGIN");

    const result=await client.query(
      `CALL usp_delete_tour(
        $1::uuid,
        $2::uuid
      );`,
      [
        tour_id,
        modified_by
      ]
    );
    console.log(result,"delete result");
    await client.query("COMMIT");

    return {
      success: true,
      message: "Tour deleted successfully"
    };
  } catch (err: any) {
    await client.query("ROLLBACK");

    // Optional: handle custom errors from SP
    if (err.message === 'tour_not_found') {
      throw new Error("Tour not found");
    }

    if (err.message === 'tour_already_deleted') {
      throw new Error("Tour already deleted");
    }

    throw new Error(err.message);
  } finally {
    client.release();
  }
}

