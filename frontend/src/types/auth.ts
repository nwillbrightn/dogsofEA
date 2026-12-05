export type AccountType = "individual" | "kennel";

export interface UserContacts {
  phone: string | null;
  email: string | null;
  instagram_url: string | null;
}

export interface PublicUserProfile {
  id: string;
  username: string;
  display_name: string;
  given_name: string | null;
  family_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  account_type: AccountType;
  kennel_name: string | null;
  contacts?: UserContacts;
  role: string;
  created_at: string | null;
}

export interface User extends PublicUserProfile {
  email: string;
  email_verified: boolean;
  oauth_provider: string;
  locale: string | null;
  is_active: boolean;
  terms_accepted: boolean;
  terms_accepted_at: string | null;
  terms_version: string | null;
  privacy_accepted_at: string | null;
  last_login_at: string | null;
  updated_at: string | null;
}

export interface UpdateProfilePayload {
  display_name?: string;
  bio?: string | null;
  location?: string | null;
  account_type?: AccountType;
  kennel_name?: string | null;
  terms_accepted?: boolean;
  contacts?: {
    phone?: string | null;
    email?: string | null;
    instagram_url?: string | null;
  };
}

export interface AcceptTermsPayload {
  accepted: true;
  account_type?: AccountType;
  kennel_name?: string | null;
}

export interface TokenPair {
  token_type: "Bearer";
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_in: number;
}

export interface AuthSessionData {
  is_new_user?: boolean;
  user: User;
  tokens: TokenPair;
}

export interface GoogleLoginInitData {
  authorization_url: string;
  expires_in: number;
  client: "api" | "web";
}

export interface HealthData {
  environment: string;
  database: string;
}

export interface ApiSuccessResponse<T> {
  status: "success";
  message?: string;
  data: T;
}

export interface ApiErrorResponse {
  status: "error";
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: number;
  refreshExpiresAt: number;
  user: User;
  isNewUser: boolean;
  rotations: number;
  lastVerifiedAt: string | null;
}
