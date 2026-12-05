import { env } from "../config/env";
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  AuthSessionData,
} from "../types/auth";
import { tokenStore } from "./tokenStore";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code = "request_failed",
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
  optionalAuth?: boolean;
  retryOnExpired?: boolean;
}

let inflightRefresh: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  const session = tokenStore.get();

  if (!inflightRefresh) {
    inflightRefresh = (async () => {
      try {
        const res = await fetch(`${env.apiBaseUrl}/api/v1/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(
            session?.refreshToken ? { refresh_token: session.refreshToken } : {}
          ),
        });

        if (!res.ok) {
          tokenStore.clear();
          return null;
        }

        const json = (await res.json()) as ApiSuccessResponse<AuthSessionData>;
        const updated = tokenStore.saveFromAuth(json.data, {
          incrementRotation: true,
          previousRotations: session?.rotations ?? 0,
        });
        return updated.accessToken;
      } catch {
        return null;
      } finally {
        inflightRefresh = null;
      }
    })();
  }

  return inflightRefresh;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<ApiSuccessResponse<T>> {
  const {
    method = "GET",
    body,
    auth = false,
    optionalAuth = false,
    retryOnExpired = true,
  } = options;

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  if (body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
  }

  if (auth || optionalAuth) {
    const session = tokenStore.get();
    if (session?.accessToken) {
      headers["Authorization"] = `Bearer ${session.accessToken}`;
    } else if (auth) {
      throw new ApiClientError(
        "No active access token available.",
        401,
        "missing_token"
      );
    }
  }

  let response: Response;
  try {
    response = await fetch(`${env.apiBaseUrl}${path}`, {
      method,
      credentials: "include",
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
    });
  } catch {
    throw new ApiClientError(
      "Unable to connect to the server right now. Please try again shortly.",
      0,
      "network_error"
    );
  }

  let json: ApiSuccessResponse<T> | ApiErrorResponse | null = null;
  try {
    json = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;
  } catch {
    json = null;
  }

  if (response.status === 401 && (auth || optionalAuth) && retryOnExpired) {
    const errorCode =
      json && json.status === "error" ? json.error.code : undefined;

    if (errorCode === "token_expired") {
      const refreshedAccessToken = await attemptTokenRefresh();
      if (refreshedAccessToken) {
        return apiRequest<T>(path, {
          ...options,
          retryOnExpired: false,
        });
      }
    } else if (errorCode === "token_revoked") {
      tokenStore.clear();
    }
  }

  if (!response.ok || !json || json.status === "error") {
    const errPayload = json && json.status === "error" ? json.error : null;
    throw new ApiClientError(
      errPayload?.message || `Request failed with HTTP ${response.status}.`,
      response.status,
      errPayload?.code || "http_error",
      errPayload?.details
    );
  }

  return json;
}
