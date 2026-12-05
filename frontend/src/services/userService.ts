import type {
  AcceptTermsPayload,
  PublicUserProfile,
  UpdateProfilePayload,
  User,
} from "../types/auth";
import type { DogDetail, DogPagination } from "../types/dog";
import { apiRequest } from "./apiClient";

export interface PublicUserShowcaseData {
  user: PublicUserProfile;
  dogs: DogDetail[];
  pagination: DogPagination;
}

export const userService = {
  getProfile() {
    return apiRequest<{ user: User }>("/api/v1/users/me", {
      method: "GET",
      auth: true,
    });
  },

  updateProfile(payload: UpdateProfilePayload) {
    return apiRequest<{ user: User }>("/api/v1/users/me", {
      method: "PATCH",
      body: payload,
      auth: true,
    });
  },

  acceptTerms(payload: AcceptTermsPayload) {
    return apiRequest<{ user: User }>("/api/v1/users/me/accept-terms", {
      method: "POST",
      body: payload,
      auth: true,
    });
  },

  deleteMyAccount() {
    return apiRequest<null>("/api/v1/users/me", {
      method: "DELETE",
      auth: true,
    });
  },

  getPublicProfile(username: string, page = 1, perPage = 24) {
    const cleaned = encodeURIComponent(username.trim().replace(/^@/, ""));
    return apiRequest<PublicUserShowcaseData>(
      `/api/v1/users/${cleaned}?page=${page}&per_page=${perPage}`,
      { method: "GET" }
    );
  },
};
