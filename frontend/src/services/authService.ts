import { env } from "../config/env";
import type {
  AuthSessionData,
  GoogleLoginInitData,
  HealthData,
  User,
} from "../types/auth";
import { apiRequest } from "./apiClient";

export const authService = {
  checkHealth() {
    return apiRequest<HealthData>("/api/v1/health");
  },

  getGoogleOAuthStartUrl(): string {
    return `${env.oauthBaseUrl}/api/v1/auth/google/login?redirect=true&client=web`;
  },

  inspectGoogleOAuthInit() {
    return apiRequest<GoogleLoginInitData>(
      "/api/v1/auth/google/login?client=api"
    );
  },

  exchangeOAuthTicket(ticket: string) {
    return apiRequest<AuthSessionData>("/api/v1/auth/google/exchange", {
      method: "POST",
      body: { ticket },
    });
  },

  loginWithGoogleIdToken(idToken: string) {
    return apiRequest<AuthSessionData>("/api/v1/auth/google/token", {
      method: "POST",
      body: { id_token: idToken },
    });
  },

  loginAsDemoUser() {
    return apiRequest<AuthSessionData>("/api/v1/auth/dev-login", {
      method: "POST",
    });
  },

  fetchMe() {
    return apiRequest<{ user: User }>("/api/v1/auth/me", {
      method: "GET",
      auth: true,
    });
  },

  refreshSession(refreshToken?: string) {
    return apiRequest<AuthSessionData>("/api/v1/auth/refresh", {
      method: "POST",
      body: refreshToken ? { refresh_token: refreshToken } : {},
    });
  },

  logout(refreshToken?: string) {
    return apiRequest<null>("/api/v1/auth/logout", {
      method: "POST",
      body: refreshToken ? { refresh_token: refreshToken } : {},
    });
  },

  logoutAllSessions() {
    return apiRequest<null>("/api/v1/auth/logout-all", {
      method: "POST",
      auth: true,
    });
  },
};
