import { pool } from "../db";
import { callProcedure } from "../db/helpers";
import { Product } from "../models";


export async function createProductSP(data: {
  user_id: string;
  product_name: string;
  product_description: string;
  environment: string;
  target_url: string;
}) {
  const client = await pool.connect();
  console.log(data,"data");
  try {
    const result = await client.query(
      `CALL usp_create_product_sp($1::uuid, $2::text, $3::text, $4::environment_type, $5::text, NULL)`,
      [
        data.user_id,
        data.product_name,
        data.product_description,
        data.environment,
        data.target_url
      ]
    );
    console.log(result?.rows?.[0],"result");
    return result?.rows?.[0] ?? null;
  } catch (err: any) {
    throw new Error(err.message);
  } finally {
    client.release();
  }
}


export async function getProductByIdSP(product_id: string) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `CALL usp_get_product_by_id_sp($1::uuid, $2);`,
      [product_id, "product_cursor"]
    );

    const result = await client.query("FETCH ALL FROM product_cursor;");
    await client.query("COMMIT");
    console.log(result,"result");
    console.log(result.rows,"result.rows");
    return result?.rows ?? null;
  } catch (err: any) {
    await client.query("ROLLBACK");
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function listProductsByUserSP(user_id: string) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Call procedure
    await client.query(
      `CALL usp_get_products_by_user_sp($1::uuid, $2);`,
      [user_id, "products_cursor"]
    );

    // Fetch cursor
    const result = await client.query(`FETCH ALL FROM products_cursor;`);
    console.log(result,"result");
    console.log(result.rows,"result.rows");
    await client.query("COMMIT");
    return result.rows;

  } catch (err: any) {
    await client.query("ROLLBACK");
    throw new Error(err.message);
  } finally {
    client.release();
  }
}


export async function updateProductSP(
  product_id: string,
  data: {
    product_name: string;
    product_description: string;
    environment: string;
    target_url: string;
    status: string;
    modified_by: string;
    reason: string;
  }
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `CALL usp_update_product_sp(
        $1::uuid,
        $2::text,
        $3::text,
        $4::environment_type,
        $5::text,
        $6::product_status,
        $7::uuid,
        $8::text
      );`,
      [
        product_id,
        data.product_name,
        data.product_description,
        data.environment,   // must match enum values EXACTLY
        data.target_url,
        data.status,       // must match enum `product_status`
        data.modified_by,
        data.reason,
      ]
    );

    await client.query("COMMIT");

    // Return updated product details
    return await getProductByIdSP(product_id);
  } catch (err: any) {
    await client.query("ROLLBACK");
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function softDeleteProductSP(
  product_id: string,
  user_id: string,
  reason: string
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `CALL usp_soft_delete_product_sp($1::uuid, $2::uuid, $3::text)`,
      [product_id, user_id, reason]
    );

    await client.query("COMMIT");

    return await getProductByIdSP(product_id);  // returns soft deleted product state
  } catch (err: any) {
    await client.query("ROLLBACK");
    console.log(err.message,"err.message");
    throw new Error(err.message);
  } finally {
    client.release();
  }
}
