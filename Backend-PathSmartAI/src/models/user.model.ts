export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  secret_key: string;
  created_at: string;
}

export interface LoginHistory {
  id: string;
  user_id: string | null;
  email: string;
  success: boolean;
  ip: string | null;
  logged_at: string;
}

export interface SignupDTO {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface LoginDTO {
  email: string;
  password: string;
}