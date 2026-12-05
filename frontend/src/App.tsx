import { AlertCircle, CheckCircle2, Cookie, Info, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AuthCallbackView } from "./components/AuthCallbackView";
import { CookieBanner } from "./components/CookieBanner";
import { LandingView } from "./components/LandingView";
import { LegalPageView, type LegalDocKey } from "./components/LegalPageView";
import { MemberHubView } from "./components/MemberHubView";
import { Navbar } from "./components/Navbar";
import { OwnerProfileView } from "./components/OwnerProfileView";
import { AuthProvider, useAuth } from "./context/AuthContext";
import {
  CookieConsentProvider,
  useCookieConsent,
} from "./context/CookieConsentContext";
import { NetworkQualityProvider } from "./context/NetworkQualityContext";
import type { DogDetail } from "./types/dog";

function parseOwnerUsernameFromPath(pathname: string): string | null {
  const match = /^\/(?:u\/|@)([A-Za-z0-9_.-]+)\/?$/.exec(pathname);
  return match ? decodeURIComponent(match[1]) : null;
}

function parseLegalDocFromPath(pathname: string): LegalDocKey | null {
  const normalized = pathname.replace(/\/+$/, "");
  if (normalized === "/about") return "about";
  if (normalized === "/privacy") return "privacy";
  if (normalized === "/terms") return "terms";
  if (normalized === "/cookies") return "cookies";
  if (normalized === "/safety") return "safety";
  return null;
}

function AppShell() {
  const { isAuthenticated, isBootstrapping, notice, clearNotice } = useAuth();
  const { openPreferencesModal } = useCookieConsent();

  const [isCallbackRoute, setIsCallbackRoute] = useState(
    () => window.location.pathname === "/auth/callback"
  );
  const [ownerUsername, setOwnerUsername] = useState<string | null>(() =>
    parseOwnerUsernameFromPath(window.location.pathname)
  );
  const [legalDoc, setLegalDoc] = useState<LegalDocKey | null>(() =>
    parseLegalDocFromPath(window.location.pathname)
  );
  const [pendingEditDog, setPendingEditDog] = useState<DogDetail | null>(null);

  useEffect(() => {
    const handlePopState = () => {
      setIsCallbackRoute(window.location.pathname === "/auth/callback");
      setOwnerUsername(parseOwnerUsernameFromPath(window.location.pathname));
      setLegalDoc(parseLegalDocFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigateHome = useCallback(() => {
    if (window.location.pathname !== "/") {
      window.history.pushState({}, "", "/");
    }
    setIsCallbackRoute(false);
    setOwnerUsername(null);
    setLegalDoc(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const navigateToOwner = useCallback((username: string) => {
    const cleaned = username.trim().replace(/^@/, "");
    if (!cleaned) return;
    const nextPath = `/u/${encodeURIComponent(cleaned)}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
    setIsCallbackRoute(false);
    setLegalDoc(null);
    setOwnerUsername(cleaned);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const navigateToLegal = useCallback((doc: LegalDocKey) => {
    const nextPath = `/${doc}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
    setIsCallbackRoute(false);
    setOwnerUsername(null);
    setLegalDoc(doc);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleEditDogFromOwnerPage = useCallback((dog: DogDetail) => {
    setPendingEditDog(dog);
    if (window.location.pathname !== "/") {
      window.history.pushState({}, "", "/");
    }
    setOwnerUsername(null);
    setLegalDoc(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleCallbackDone = useCallback(() => {
    setIsCallbackRoute(false);
    setOwnerUsername(null);
    setLegalDoc(null);
  }, []);

  return (
    <div className="app-shell">
      <Navbar onGoHome={navigateHome} />

      {notice && (
        <div className="container notice-wrap">
          <div className={`notice-banner tone-${notice.tone}`} role="status">
            <div className="notice-left">
              {notice.tone === "success" && <CheckCircle2 size={18} />}
              {notice.tone === "error" && <AlertCircle size={18} />}
              {notice.tone === "info" && <Info size={18} />}
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              className="notice-close"
              onClick={clearNotice}
              aria-label="Dismiss message"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      <main className="main-content">
        {isCallbackRoute ? (
          <AuthCallbackView onDone={handleCallbackDone} />
        ) : legalDoc ? (
          <LegalPageView
            activeDoc={legalDoc}
            onSelectDoc={navigateToLegal}
            onBack={navigateHome}
          />
        ) : ownerUsername ? (
          <OwnerProfileView
            username={ownerUsername}
            onBack={navigateHome}
            onSelectOwner={navigateToOwner}
            onEditDog={
              isAuthenticated ? handleEditDogFromOwnerPage : undefined
            }
          />
        ) : isBootstrapping ? (
          <div className="container">
            <div className="card center-stage">
              <div className="spinner-ring" />
              <h2 className="auth-card-title">Signing you back in...</h2>
              <p className="auth-card-desc" style={{ marginBottom: 0 }}>
                Restoring your DogsOfEA session.
              </p>
            </div>
          </div>
        ) : isAuthenticated ? (
          <MemberHubView
            onSelectOwner={navigateToOwner}
            onOpenLegal={navigateToLegal}
            externalEditDog={pendingEditDog}
            onConsumeExternalEdit={() => setPendingEditDog(null)}
          />
        ) : (
          <LandingView
            onSelectOwner={navigateToOwner}
            onOpenLegal={navigateToLegal}
          />
        )}
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <span>
            DogsOfEA — Developed by{" "}
            <strong style={{ color: "var(--ink-secondary)" }}>
              Silicaport Technologies
            </strong>
          </span>
          <div className="footer-links">
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => navigateToLegal("about")}
            >
              About
            </button>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => navigateToLegal("privacy")}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => navigateToLegal("terms")}
            >
              Terms of Service
            </button>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => navigateToLegal("cookies")}
            >
              Cookie Policy
            </button>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => navigateToLegal("safety")}
            >
              Safety &amp; Disclaimer
            </button>
            <button
              type="button"
              className="footer-link-btn"
              onClick={openPreferencesModal}
            >
              <Cookie size={14} />
              <span>Cookie Preferences</span>
            </button>
          </div>
        </div>
      </footer>

      <CookieBanner onOpenLegal={navigateToLegal} />
    </div>
  );
}

export default function App() {
  return (
    <NetworkQualityProvider>
      <CookieConsentProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </CookieConsentProvider>
    </NetworkQualityProvider>
  );
}
