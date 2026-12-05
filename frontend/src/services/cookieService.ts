import type {
  CookieConsent,
  CookieConsentApiData,
  SavedSearchPreferences,
} from "../types/cookies";
import { apiRequest } from "./apiClient";

const CONSENT_COOKIE_NAME = "dogsofea_cookie_consent";
const SEARCH_PREFS_COOKIE_NAME = "dogsofea_search_prefs";
const CONSENT_MAX_AGE = 180 * 24 * 60 * 60; // 180 days
const SEARCH_PREFS_MAX_AGE = 30 * 24 * 60 * 60; // 30 days

function getSecureFlag(): string {
  return window.location.protocol === "https:" ? "; Secure" : "";
}

export function readBrowserCookie(name: string): string | null {
  const cookies = document.cookie ? document.cookie.split("; ") : [];
  const prefix = `${name}=`;
  for (const part of cookies) {
    if (part.startsWith(prefix)) {
      return decodeURIComponent(part.slice(prefix.length));
    }
  }
  return null;
}

export function writeBrowserCookie(
  name: string,
  value: string,
  maxAgeSeconds: number
): void {
  const encoded = encodeURIComponent(value);
  document.cookie = `${name}=${encoded}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${getSecureFlag()}`;
}

export function deleteBrowserCookie(name: string): void {
  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax${getSecureFlag()}`;
}

export const cookieService = {
  readLocalConsent(): CookieConsent | null {
    const raw = readBrowserCookie(CONSENT_COOKIE_NAME);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<CookieConsent>;
      return {
        essential: true,
        preferences: Boolean(parsed.preferences),
        analytics: Boolean(parsed.analytics),
        updated_at:
          typeof parsed.updated_at === "string" ? parsed.updated_at : null,
      };
    } catch {
      return null;
    }
  },

  writeLocalConsent(consent: CookieConsent): void {
    writeBrowserCookie(
      CONSENT_COOKIE_NAME,
      JSON.stringify(consent),
      CONSENT_MAX_AGE
    );
    if (!consent.preferences) {
      this.clearSearchPreferences();
    }
  },

  clearLocalConsent(): void {
    deleteBrowserCookie(CONSENT_COOKIE_NAME);
    this.clearSearchPreferences();
  },

  async fetchServerConsent(): Promise<CookieConsentApiData | null> {
    try {
      const res = await apiRequest<CookieConsentApiData>("/api/v1/cookies/consent");
      return res.data;
    } catch {
      return null;
    }
  },

  async persistConsent(preferences: boolean, analytics: boolean): Promise<CookieConsent> {
    const optimistic: CookieConsent = {
      essential: true,
      preferences,
      analytics,
      updated_at: new Date().toISOString(),
    };
    this.writeLocalConsent(optimistic);

    try {
      const res = await apiRequest<CookieConsentApiData>("/api/v1/cookies/consent", {
        method: "POST",
        body: { preferences, analytics },
      });
      this.writeLocalConsent(res.data.consent);
      return res.data.consent;
    } catch {
      return optimistic;
    }
  },

  async resetConsent(): Promise<void> {
    this.clearLocalConsent();
    try {
      await apiRequest<unknown>("/api/v1/cookies/consent", {
        method: "DELETE",
      });
    } catch {
      // Local cookie already cleared.
    }
  },

  readSearchPreferences(): SavedSearchPreferences | null {
    const consent = this.readLocalConsent();
    if (!consent?.preferences) return null;
    const raw = readBrowserCookie(SEARCH_PREFS_COOKIE_NAME);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SavedSearchPreferences;
    } catch {
      return null;
    }
  },

  saveSearchPreferences(prefs: SavedSearchPreferences): void {
    const consent = this.readLocalConsent();
    if (!consent?.preferences) return;
    writeBrowserCookie(
      SEARCH_PREFS_COOKIE_NAME,
      JSON.stringify(prefs),
      SEARCH_PREFS_MAX_AGE
    );
  },

  clearSearchPreferences(): void {
    deleteBrowserCookie(SEARCH_PREFS_COOKIE_NAME);
  },
};
