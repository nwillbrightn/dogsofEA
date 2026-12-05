import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { cookieService } from "../services/cookieService";
import type { CookieConsent } from "../types/cookies";

const DEFAULT_CONSENT: CookieConsent = {
  essential: true,
  preferences: false,
  analytics: false,
  updated_at: null,
};

interface CookieConsentContextValue {
  consent: CookieConsent;
  decided: boolean;
  hasRefreshCookie: boolean;
  isModalOpen: boolean;
  isSaving: boolean;
  acceptAll: () => Promise<void>;
  acceptEssentialOnly: () => Promise<void>;
  saveCustomConsent: (preferences: boolean, analytics: boolean) => Promise<void>;
  resetConsent: () => Promise<void>;
  openPreferencesModal: () => void;
  closePreferencesModal: () => void;
}

const CookieConsentContext = createContext<CookieConsentContextValue | null>(
  null
);

export function CookieConsentProvider({ children }: { children: ReactNode }) {
  const initialLocal = cookieService.readLocalConsent();
  const [consent, setConsent] = useState<CookieConsent>(
    () => initialLocal ?? DEFAULT_CONSENT
  );
  const [decided, setDecided] = useState<boolean>(() => Boolean(initialLocal));
  const [hasRefreshCookie, setHasRefreshCookie] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const serverData = await cookieService.fetchServerConsent();
      if (cancelled || !serverData) return;

      setHasRefreshCookie(Boolean(serverData.has_refresh_cookie));
      if (serverData.decided) {
        setConsent(serverData.consent);
        setDecided(true);
        cookieService.writeLocalConsent(serverData.consent);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const saveCustomConsent = useCallback(
    async (preferences: boolean, analytics: boolean) => {
      setIsSaving(true);
      try {
        const saved = await cookieService.persistConsent(preferences, analytics);
        setConsent(saved);
        setDecided(true);
        setIsModalOpen(false);
      } finally {
        setIsSaving(false);
      }
    },
    []
  );

  const acceptAll = useCallback(
    () => saveCustomConsent(true, true),
    [saveCustomConsent]
  );

  const acceptEssentialOnly = useCallback(
    () => saveCustomConsent(false, false),
    [saveCustomConsent]
  );

  const resetConsent = useCallback(async () => {
    setIsSaving(true);
    try {
      await cookieService.resetConsent();
      setConsent(DEFAULT_CONSENT);
      setDecided(false);
      setIsModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  }, []);

  const openPreferencesModal = useCallback(() => setIsModalOpen(true), []);
  const closePreferencesModal = useCallback(() => setIsModalOpen(false), []);

  const value = useMemo<CookieConsentContextValue>(
    () => ({
      consent,
      decided,
      hasRefreshCookie,
      isModalOpen,
      isSaving,
      acceptAll,
      acceptEssentialOnly,
      saveCustomConsent,
      resetConsent,
      openPreferencesModal,
      closePreferencesModal,
    }),
    [
      consent,
      decided,
      hasRefreshCookie,
      isModalOpen,
      isSaving,
      acceptAll,
      acceptEssentialOnly,
      saveCustomConsent,
      resetConsent,
      openPreferencesModal,
      closePreferencesModal,
    ]
  );

  return (
    <CookieConsentContext.Provider value={value}>
      {children}
    </CookieConsentContext.Provider>
  );
}

export function useCookieConsent(): CookieConsentContextValue {
  const ctx = useContext(CookieConsentContext);
  if (!ctx) {
    throw new Error(
      "useCookieConsent must be used inside <CookieConsentProvider />."
    );
  }
  return ctx;
}
