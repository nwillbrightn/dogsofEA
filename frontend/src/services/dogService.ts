import { env } from "../config/env";
import type {
  CreateDogPayload,
  DogDetail,
  DogPhoto,
  DogSearchParams,
  DogSearchResponseData,
  UpdateDogPayload,
} from "../types/dog";
import { apiRequest } from "./apiClient";

function buildSearchQuery(params: DogSearchParams): string {
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set("q", params.q.trim());
  if (params.vaccine?.trim()) sp.set("vaccine", params.vaccine.trim());
  if (params.breed?.trim()) sp.set("breed", params.breed.trim());
  if (params.location?.trim()) sp.set("location", params.location.trim());
  if (params.dob?.trim()) sp.set("dob", params.dob.trim());
  if (params.dob_from?.trim()) sp.set("dob_from", params.dob_from.trim());
  if (params.dob_to?.trim()) sp.set("dob_to", params.dob_to.trim());
  if (params.unnamed) sp.set("unnamed", "true");
  if (params.for_sale) sp.set("for_sale", "true");
  if (params.currency) sp.set("currency", params.currency);
  if (params.account_type) sp.set("account_type", params.account_type);
  if (params.mine) sp.set("mine", "true");
  if (params.sort) sp.set("sort", params.sort);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  if (params.per_page) sp.set("per_page", String(params.per_page));
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export function resolvePhotoUrl(relativePath: string): string {
  if (/^https?:\/\//i.test(relativePath)) return relativePath;
  return `${env.apiBaseUrl}${relativePath}`;
}

export const dogService = {
  searchDogs(params: DogSearchParams = {}) {
    const query = buildSearchQuery(params);
    return apiRequest<DogSearchResponseData>(`/api/v1/dogs${query}`, {
      method: "GET",
      optionalAuth: Boolean(params.mine),
    });
  },

  listMyDogs(params: Omit<DogSearchParams, "mine"> = {}) {
    const query = buildSearchQuery(params);
    return apiRequest<DogSearchResponseData>(`/api/v1/dogs/mine${query}`, {
      method: "GET",
      auth: true,
    });
  },

  registerDog(payload: CreateDogPayload) {
    return apiRequest<{ dog: DogDetail }>("/api/v1/dogs", {
      method: "POST",
      body: payload,
      auth: true,
    });
  },

  updateDog(dogId: string, payload: UpdateDogPayload) {
    return apiRequest<{ dog: DogDetail }>(`/api/v1/dogs/${dogId}`, {
      method: "PATCH",
      body: payload,
      auth: true,
    });
  },

  deleteDog(dogId: string) {
    return apiRequest<null>(`/api/v1/dogs/${dogId}`, {
      method: "DELETE",
      auth: true,
    });
  },

  uploadPhotos(dogId: string, files: File[], primaryIndex?: number) {
    const formData = new FormData();
    for (const file of files) {
      formData.append("photos", file);
    }
    if (primaryIndex !== undefined && primaryIndex >= 0) {
      formData.append("primary_index", String(primaryIndex));
    }
    return apiRequest<{ dog: DogDetail; uploaded_photos: DogPhoto[] }>(
      `/api/v1/dogs/${dogId}/photos`,
      {
        method: "POST",
        body: formData,
        auth: true,
      }
    );
  },

  setPrimaryPhoto(dogId: string, photoId: string) {
    return apiRequest<{ dog: DogDetail }>(
      `/api/v1/dogs/${dogId}/photos/${photoId}/primary`,
      {
        method: "PATCH",
        auth: true,
      }
    );
  },

  deletePhoto(dogId: string, photoId: string) {
    return apiRequest<{ dog: DogDetail }>(
      `/api/v1/dogs/${dogId}/photos/${photoId}`,
      {
        method: "DELETE",
        auth: true,
      }
    );
  },
};
