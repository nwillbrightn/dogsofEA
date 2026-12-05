const configuredApiBase = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000"
)
  .trim()
  .replace(/\/+$/, "");

export const env = {
  appName: (import.meta.env.VITE_APP_NAME || "DogsOfEA").trim(),
  // Top-level OAuth redirect hits the backend directly so Google callback matches GOOGLE_OAUTH_REDIRECT_URI.
  oauthBaseUrl: configuredApiBase,
  // In Vite dev, use same-origin `/api` proxy so HttpOnly SameSite=Lax cookies work natively on localhost:3000.
  apiBaseUrl: import.meta.env.DEV ? "" : configuredApiBase,
  displayBackendUrl: configuredApiBase,
  googleOAuthClientId: (import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID || "").trim(),
} as const;
