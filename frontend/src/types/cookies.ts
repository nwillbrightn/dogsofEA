export interface CookieConsent {
  essential: true;
  preferences: boolean;
  analytics: boolean;
  updated_at: string | null;
}

export interface CookieConsentApiData {
  decided: boolean;
  has_refresh_cookie?: boolean;
  consent: CookieConsent;
}

export interface SavedSearchPreferences {
  q?: string;
  breed?: string;
  location?: string;
  vaccine?: string;
  sort?: string;
}
