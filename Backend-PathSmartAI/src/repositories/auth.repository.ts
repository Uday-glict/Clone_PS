import { executeProcedure, callProcedure } from "../db/helpers";
import { User, LoginHistory } from "../models";
import { pool } from "../db/index";

export async function createUser(data: { name: string; email: string; password_hash: string; secret_key: string }) {
  const rows = await executeProcedure<User>("users_insert", [data.name, data.email, data.password_hash, data.secret_key]);
  return rows[0];
}

export async function findUserByEmail(email: string) {
  const rows = await executeProcedure<User>("users_find_by_email", [email]);
  return rows[0] ?? null;
}

export async function addLoginHistory(data: { user_id: string | null; email: string; success: boolean; ip?: string | null }) {
  const rows = await executeProcedure<LoginHistory>("login_history_insert", [data.user_id ?? null, data.email, data.success, data.ip ?? null]);
  return rows[0];
}

export async function getLoginHistoryByUserId(userId: string) {
  return executeProcedure<LoginHistory>("login_history_by_user_id", [userId]);
}

export async function getLoginHistoryByEmail(email: string) {
  return executeProcedure<LoginHistory>("login_history_by_email", [email]);
}

export async function signupUserSP(full_name: string, email: string, password: string) {
  const client = await pool.connect();

  try {
   const result= await client.query(
      `CALL public.usp_create_signup_user_sp($1::text, $2::text, $3::text, NULL, NULL)`,
      [full_name, email, password]
    );
    return result.rows[0];

  } catch (err: any) {
    // Direct pass-through of actual PostgreSQL error message
    throw new Error(err.message);
  } finally {
    client.release();
  }
}

export async function loginUserSP(email: string, password: string, device_info: string | null, ip_address: string | null) {
  const client = await pool.connect();

  try {
    const result=await client.query(
      `CALL public.usp_login_user_sp($1::text, $2::text, $3::text, $4::text, NULL, NULL, NULL, NULL, NULL)`,
      [email, password, device_info, ip_address]
    );

    return result.rows[0];

  } catch (err: any) {
    throw new Error(err.message);
  } finally {
    client.release();
  }
}


