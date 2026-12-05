import { Cookie, Lock, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useCookieConsent } from "../context/CookieConsentContext";
import type { LegalDocKey } from "./LegalPageView";

interface CookieBannerProps {
  onOpenLegal?: (doc: LegalDocKey) => void;
}

export function CookieBanner({ onOpenLegal }: CookieBannerProps) {
  const {
    consent,
    decided,
    isModalOpen,
    isSaving,
    acceptAll,
    acceptEssentialOnly,
    saveCustomConsent,
    resetConsent,
    openPreferencesModal,
    closePreferencesModal,
  } = useCookieConsent();

  const [prefDraft, setPrefDraft] = useState(consent.preferences);
  const [analyticsDraft, setAnalyticsDraft] = useState(consent.analytics);

  useEffect(() => {
    if (isModalOpen) {
      setPrefDraft(consent.preferences);
      setAnalyticsDraft(consent.analytics);
    }
  }, [isModalOpen, consent.preferences, consent.analytics]);

  return (
    <>
      {!decided && !isModalOpen && (
        <aside
          className="cookie-banner"
          role="dialog"
          aria-live="polite"
          aria-label="Cookie preferences"
        >
          <div className="cookie-banner-inner">
            <div className="cookie-banner-copy">
              <div className="cookie-icon-badge">
                <Cookie size={20} />
              </div>
              <div>
                <h3 className="cookie-banner-title">We use cookies</h3>
                <p className="cookie-banner-text">
                  <strong>Essential cookies</strong> keep you safely signed in
                  and protect your account. Optional{" "}
                  <strong>preference cookies</strong> remember your dog search
                  filters between visits.
                  {onOpenLegal && (
                    <>
                      {" "}
                      Read our{" "}
                      <button
                        type="button"
                        className="inline-legal-link"
                        onClick={() => onOpenLegal("cookies")}
                      >
                        Cookie Policy
                      </button>{" "}
                      &amp;{" "}
                      <button
                        type="button"
                        className="inline-legal-link"
                        onClick={() => onOpenLegal("privacy")}
                      >
                        Privacy Policy
                      </button>
                      .
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="cookie-banner-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={openPreferencesModal}
                disabled={isSaving}
              >
                <SlidersHorizontal size={14} />
                <span>Customize</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void acceptEssentialOnly()}
                disabled={isSaving}
              >
                Essential Only
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void acceptAll()}
                disabled={isSaving}
              >
                Accept All
              </button>
            </div>
          </div>
        </aside>
      )}

      {isModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-modal-title"
        >
          <div className="card modal-panel">
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div className="cookie-icon-badge">
                  <Cookie size={18} />
                </div>
                <div>
                  <h2 id="cookie-modal-title" className="panel-title">
                    Cookie Preferences
                  </h2>
                  <p className="section-subtitle" style={{ margin: 0 }}>
                    Choose how DogsOfEA uses cookies on your device.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="notice-close"
                onClick={closePreferencesModal}
                aria-label="Close cookie preferences"
              >
                <X size={18} />
              </button>
            </div>

            <div className="cookie-categories">
              <div className="cookie-cat-row">
                <div>
                  <div className="cookie-cat-head">
                    <strong>Essential Cookies</strong>
                    <span className="verified-badge">
                      <Lock size={11} />
                      <span>Always On</span>
                    </span>
                  </div>
                  <p className="cookie-cat-desc">
                    Required to keep your sign-in active, protect your account,
                    and save your cookie choices.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked
                  disabled
                  className="cookie-toggle"
                  aria-label="Essential cookies enabled"
                />
              </div>

              <label className="cookie-cat-row is-interactive">
                <div>
                  <div className="cookie-cat-head">
                    <strong>Preference Cookies</strong>
                  </div>
                  <p className="cookie-cat-desc">
                    Remembers your dog search filters such as breed, city,
                    vaccinations, and sort order across visits. Turning this off
                    clears saved filters.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefDraft}
                  onChange={(e) => setPrefDraft(e.target.checked)}
                  className="cookie-toggle"
                />
              </label>

              <label className="cookie-cat-row is-interactive">
                <div>
                  <div className="cookie-cat-head">
                    <strong>Discovery Insights</strong>
                  </div>
                  <p className="cookie-cat-desc">
                    Helps us understand popular breeds and improve dog search
                    results across East Africa.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analyticsDraft}
                  onChange={(e) => setAnalyticsDraft(e.target.checked)}
                  className="cookie-toggle"
                />
              </label>
            </div>

            <div className="modal-footer">
              {decided ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void resetConsent()}
                  disabled={isSaving}
                >
                  Reset Choices
                </button>
              ) : (
                <span />
              )}

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void acceptEssentialOnly()}
                  disabled={isSaving}
                >
                  Essential Only
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void saveCustomConsent(prefDraft, analyticsDraft)}
                  disabled={isSaving}
                >
                  {isSaving ? "Saving..." : "Save Preferences"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
