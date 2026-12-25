export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
  ASSETS: Fetcher;
  SETUP_TOKEN?: string;
  LODA_PUBLIC_URL?: string;
  LODA_CDN_DOMAIN?: string;
  APP_ORIGIN?: string;
  ENVIRONMENT?: string;
  R2_BUCKET_NAME?: string;
  D1_DATABASE_NAME?: string;
}

export interface AdminRow {
  id: string;
  email: string;
  role: 'owner' | 'editor' | 'viewer';
  password_hash: string;
  password_salt: string;
  iterations: number;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
}

export interface Variables {
  admin: AdminRow;
  sessionId: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: Variables;
};
