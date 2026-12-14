import { AppError } from "../errors";
import { getLoginHistoryByEmail, signupUserSP, loginUserSP } from "../repositories";
import jwt from 'jsonwebtoken';
import { env } from "../config/env";

export async function signup(data: { name: string; email: string; password: string }) {
  try {
    const result = await signupUserSP(data.name, data.email, data.password);
    console.log("resuult service",result)
    return {
      status: true,
      statusCode: 201,
      message: "Signup successful",
      data: {
        user_id: result?.o_user_id,
        secret_key: result?.o_secret_key
      }
    };

  } catch (err: any) {
    return {
      status: false,
      statusCode: 400,
      message: err.message || "Something went wrong",
      data: null
    };
  }
}

export async function login(data: { email: string; password: string; ip?: string; deviceInfo?: string }) {
  try {
    const result = await loginUserSP(data.email, data.password, data.deviceInfo ?? null, data.ip ?? null);

    if (!env.JWT_SECRET) throw new Error("Authentication is not configured");
    const jwtToken = jwt.sign(
      {
        user_id: result.o_user_id,
        email: result.o_email,
        full_name: result.o_full_name,
      },
      env.JWT_SECRET,
      { expiresIn: "24h", algorithm: "HS256" }
    );

    return {
      status: true,
      statusCode: 200,
      message: "Login successful",
      data: {
        user_id: result.o_user_id,
        full_name: result.o_full_name,
        email: result.o_email,
        session_id: result.o_session_id,
        jwt: jwtToken,
        secret_key: result.o_secret_key
      }
    };

  } catch (err: any) {
    return {
      status: false,
      statusCode: 401,
      message: err.message,
      data: null
    };
  }
}


export async function getLoginHistory(email: string) {
  const rows = await getLoginHistoryByEmail(email);
  return rows;
}
