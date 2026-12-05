import {
  Building2,
  CheckCircle2,
  Cookie,
  LogOut,
  Instagram,
  Mail,
  Phone,
  PlusCircle,
  RefreshCw,
  Save,
  Scale,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserRound,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useCookieConsent } from "../context/CookieConsentContext";
import { ApiClientError } from "../services/apiClient";
import type { AccountType } from "../types/auth";
import type { DogDetail } from "../types/dog";
import { DogRegistrationForm } from "./DogRegistrationForm";
import { DogSearchShowcase } from "./DogSearchShowcase";
import type { LegalDocKey } from "./LegalPageView";

type HubTab = "showcase" | "register" | "account";

function formatIsoDate(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString();
}

function formatCountdown(expiresAtMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DE";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface MemberHubViewProps {
  onSelectOwner: (username: string) => void;
  onOpenLegal: (doc: LegalDocKey) => void;
  externalEditDog?: DogDetail | null;
  onConsumeExternalEdit?: () => void;
}

export function MemberHubView({
  onSelectOwner,
  onOpenLegal,
  externalEditDog = null,
  onConsumeExternalEdit,
}: MemberHubViewProps) {
  const {
    session,
    user,
    isBusy,
    setNotice,
    verifyCurrentUser,
    updateProfile,
    acceptTerms,
    deleteMyAccount,
    rotateRefreshToken,
    signOut,
    signOutAllDevices,
  } = useAuth();
  const { consent, openPreferencesModal } = useCookieConsent();

  const [activeTab, setActiveTab] = useState<HubTab>(() =>
    externalEditDog ? "register" : "showcase"
  );
  const [editingDog, setEditingDog] = useState<DogDetail | null>(
    externalEditDog
  );
  const [showcaseRefreshKey, setShowcaseRefreshKey] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Onboarding Terms & Account Type card state (when !user.terms_accepted)
  const [termsChecked, setTermsChecked] = useState(false);
  const [setupAccountType, setSetupAccountType] = useState<AccountType>(
    user?.account_type ?? "individual"
  );
  const [setupKennelName, setSetupKennelName] = useState(
    user?.kennel_name ?? ""
  );
  const [termsError, setTermsError] = useState<string | null>(null);

  // Editable profile, kennel & contacts state
  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [accountType, setAccountType] = useState<AccountType>(
    user?.account_type ?? "individual"
  );
  const [kennelName, setKennelName] = useState(user?.kennel_name ?? "");
  const [profileLocation, setProfileLocation] = useState(user?.location ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [contactPhone, setContactPhone] = useState(user?.contacts?.phone ?? "");
  const [contactEmail, setContactEmail] = useState(user?.contacts?.email ?? "");
  const [instagramUrl, setInstagramUrl] = useState(
    user?.contacts?.instagram_url ?? ""
  );
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!externalEditDog) return;
    setEditingDog(externalEditDog);
    setActiveTab("register");
    onConsumeExternalEdit?.();
  }, [externalEditDog, onConsumeExternalEdit]);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.display_name ?? "");
    setAccountType(user.account_type ?? "individual");
    setKennelName(user.kennel_name ?? "");
    setSetupAccountType(user.account_type ?? "individual");
    setSetupKennelName(user.kennel_name ?? "");
    setProfileLocation(user.location ?? "");
    setBio(user.bio ?? "");
    setContactPhone(user.contacts?.phone ?? "");
    setContactEmail(user.contacts?.email ?? "");
    setInstagramUrl(user.contacts?.instagram_url ?? "");
  }, [user]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!session || !user) return null;

  const isKennel = user.account_type === "kennel" && Boolean(user.kennel_name);

  const handleDogSaved = (dog: DogDetail, mode: "created" | "updated") => {
    const label = dog.name ?? "Unnamed Companion";
    setEditingDog(null);
    setShowcaseRefreshKey((k) => k + 1);
    setActiveTab("showcase");
    setNotice({
      tone: "success",
      text:
        mode === "created"
          ? `"${label}" has been added to the DogsOfEA showcase!`
          : `Updated "${label}" successfully.`,
    });
  };

  const handleStartEdit = (dog: DogDetail) => {
    setEditingDog(dog);
    setActiveTab("register");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleAcceptTermsSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setTermsError(null);
    if (!termsChecked) {
      setTermsError("Please check the box to accept the Terms of Service.");
      return;
    }
    if (setupAccountType === "kennel" && !setupKennelName.trim()) {
      setTermsError("Please enter your kennel name.");
      return;
    }
    try {
      await acceptTerms({
        accepted: true,
        account_type: setupAccountType,
        kennel_name:
          setupAccountType === "kennel" ? setupKennelName.trim() : null,
      });
      setShowcaseRefreshKey((k) => k + 1);
    } catch (err) {
      setTermsError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save your agreement."
      );
    }
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setProfileError(null);
    if (accountType === "kennel" && !kennelName.trim()) {
      setProfileError("Please enter your kennel name.");
      return;
    }
    try {
      await updateProfile({
        display_name: displayName.trim(),
        account_type: accountType,
        kennel_name: accountType === "kennel" ? kennelName.trim() : null,
        location: profileLocation.trim() || null,
        bio: bio.trim() || null,
        contacts: {
          phone: contactPhone.trim() || null,
          email: contactEmail.trim() || null,
          instagram_url: instagramUrl.trim() || null,
        },
      });
      setShowcaseRefreshKey((k) => k + 1);
    } catch (err) {
      setProfileError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save your contact details."
      );
    }
  };

  const handleDeleteAccount = async () => {
    const confirmed = window.confirm(
      "Permanently delete your DogsOfEA account, all your registered dogs, and all uploaded photos? This cannot be undone."
    );
    if (!confirmed) return;
    await deleteMyAccount();
  };

  return (
    <div className="container">
      {/* Authenticated Member Hero Banner */}
      <section className="hub-banner">
        <div className="hub-banner-user">
          <div className="avatar-circle">
            {user.avatar_url && !avatarFailed ? (
              <img
                src={user.avatar_url}
                alt={user.display_name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <span>
                {getInitials(
                  isKennel && user.kennel_name
                    ? user.kennel_name
                    : user.display_name
                )}
              </span>
            )}
          </div>
          <div>
            <h1>
              {isKennel && user.kennel_name
                ? user.kennel_name
                : user.display_name}
            </h1>
            <div className="hub-banner-meta">
              {isKennel && (
                <>
                  <span>{user.display_name}</span>
                  <span>•</span>
                </>
              )}
              <button
                type="button"
                className="banner-handle-btn"
                onClick={() => onSelectOwner(user.username)}
                title="View your public showcase page"
              >
                @{user.username}
              </button>
              <span>•</span>
              <span>{user.email}</span>
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <span className="banner-chip">
            {isKennel ? <Building2 size={14} /> : <ShieldCheck size={14} />}
            <span>{isKennel ? "Kennel Account" : "Individual Member"}</span>
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setEditingDog(null);
              setActiveTab("register");
            }}
          >
            <PlusCircle size={15} />
            <span>Register a Dog</span>
          </button>
        </div>
      </section>

      {/* Terms of Service & Account Type Prompt (until accepted & stored in users table) */}
      {!user.terms_accepted && (
        <form
          className="card terms-setup-card"
          onSubmit={(e) => void handleAcceptTermsSubmit(e)}
        >
          <div className="terms-setup-head">
            <div className="cookie-icon-badge">
              <Scale size={18} />
            </div>
            <div>
              <h2 className="panel-title" style={{ marginBottom: 2 }}>
                Complete Your Account &amp; Accept Terms
              </h2>
              <p className="section-subtitle" style={{ margin: 0 }}>
                Let the community know whether you are posting as an Individual
                or a Kennel, and confirm our Terms of Service.
              </p>
            </div>
          </div>

          {termsError && (
            <div className="auth-offline-note" style={{ marginBottom: 12 }}>
              {termsError}
            </div>
          )}

          <div className="terms-setup-body">
            <div className="form-field">
              <span className="form-label-sm">I am posting as</span>
              <div className="account-type-picker" role="radiogroup">
                <button
                  type="button"
                  role="radio"
                  aria-checked={setupAccountType === "individual"}
                  className={`account-type-btn ${
                    setupAccountType === "individual" ? "is-selected" : ""
                  }`}
                  onClick={() => setSetupAccountType("individual")}
                >
                  <UserRound size={16} />
                  <span>Individual</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={setupAccountType === "kennel"}
                  className={`account-type-btn ${
                    setupAccountType === "kennel" ? "is-selected" : ""
                  }`}
                  onClick={() => setSetupAccountType("kennel")}
                >
                  <Building2 size={16} />
                  <span>Kennel</span>
                </button>
              </div>
            </div>

            {setupAccountType === "kennel" && (
              <div className="form-field">
                <label htmlFor="setup-kennel-name" className="form-label-sm">
                  Kennel Name <span className="required-star">*</span>
                </label>
                <input
                  id="setup-kennel-name"
                  type="text"
                  className="text-input"
                  placeholder="e.g. Savannah Ridge Kennels"
                  value={setupKennelName}
                  maxLength={120}
                  onChange={(e) => setSetupKennelName(e.target.value)}
                />
              </div>
            )}

            <label className="inline-check terms-checkbox-row">
              <input
                type="checkbox"
                checked={termsChecked}
                onChange={(e) => setTermsChecked(e.target.checked)}
              />
              <span>
                I have read and agree to the{" "}
                <button
                  type="button"
                  className="inline-legal-link"
                  onClick={() => onOpenLegal("terms")}
                >
                  Terms of Service
                </button>
                ,{" "}
                <button
                  type="button"
                  className="inline-legal-link"
                  onClick={() => onOpenLegal("privacy")}
                >
                  Privacy Policy
                </button>
                , and{" "}
                <button
                  type="button"
                  className="inline-legal-link"
                  onClick={() => onOpenLegal("safety")}
                >
                  Safety Guidelines
                </button>
                .
              </span>
            </label>
          </div>

          <div className="terms-setup-footer">
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={!termsChecked || isBusy}
            >
              <CheckCircle2 size={15} />
              <span>{isBusy ? "Saving..." : "Accept & Save"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Hub Tab Navigation */}
      <nav className="hub-tabs" aria-label="Member sections">
        <button
          type="button"
          className={`hub-tab ${activeTab === "showcase" ? "is-active" : ""}`}
          onClick={() => setActiveTab("showcase")}
        >
          <Search size={15} />
          <span>Search &amp; Showcase</span>
        </button>
        <button
          type="button"
          className={`hub-tab ${activeTab === "register" ? "is-active" : ""}`}
          onClick={() => setActiveTab("register")}
        >
          <PlusCircle size={15} />
          <span>{editingDog ? "Edit Dog" : "Register a Dog"}</span>
        </button>
        <button
          type="button"
          className={`hub-tab ${activeTab === "account" ? "is-active" : ""}`}
          onClick={() => setActiveTab("account")}
        >
          <UserCheck size={15} />
          <span>Profile, Contacts &amp; Security</span>
        </button>
      </nav>

      {activeTab === "showcase" && (
        <DogSearchShowcase
          refreshTrigger={showcaseRefreshKey}
          onEditDog={handleStartEdit}
          onSelectOwner={onSelectOwner}
          onRegisterClick={() => {
            setEditingDog(null);
            setActiveTab("register");
          }}
        />
      )}

      {activeTab === "register" && (
        <div style={{ display: "grid", gap: 28 }}>
          <DogRegistrationForm
            key={editingDog?.id ?? "new-dog"}
            editingDog={editingDog}
            onSuccess={handleDogSaved}
            onCancelEdit={() => {
              setEditingDog(null);
              setActiveTab("showcase");
            }}
            onOpenContacts={() => setActiveTab("account")}
          />
        </div>
      )}

      {activeTab === "account" && (
        <section className="hub-grid">
          {/* Left: Editable Profile, Individual/Kennel & Owner Contacts */}
          <form
            className="card panel-card dog-form"
            onSubmit={(e) => void handleSaveProfile(e)}
          >
            <div className="panel-head" style={{ marginBottom: 4 }}>
              <h2 className="panel-title">
                <UserCheck size={20} />
                <span>Profile &amp; Contact Details</span>
              </h2>
              {user.email_verified && (
                <span className="verified-badge">
                  <CheckCircle2 size={13} />
                  <span>Verified</span>
                </span>
              )}
            </div>

            <p className="section-subtitle" style={{ margin: 0 }}>
              Choose whether you showcase dogs as an Individual or a Kennel, and
              add public contacts so interested people can reach you.
            </p>

            {profileError && (
              <div className="auth-offline-note">{profileError}</div>
            )}

            {/* Account Type: Individual vs Kennel */}
            <div className="form-field">
              <span className="form-label-sm">Account Type</span>
              <div className="account-type-picker" role="radiogroup">
                <button
                  type="button"
                  role="radio"
                  aria-checked={accountType === "individual"}
                  className={`account-type-btn ${
                    accountType === "individual" ? "is-selected" : ""
                  }`}
                  onClick={() => setAccountType("individual")}
                >
                  <UserRound size={16} />
                  <span>Individual</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={accountType === "kennel"}
                  className={`account-type-btn ${
                    accountType === "kennel" ? "is-selected" : ""
                  }`}
                  onClick={() => setAccountType("kennel")}
                >
                  <Building2 size={16} />
                  <span>Kennel</span>
                </button>
              </div>
            </div>

            {accountType === "kennel" && (
              <div className="form-field">
                <label htmlFor="profile-kennel" className="form-label-sm">
                  Kennel Name <span className="required-star">*</span>
                </label>
                <input
                  id="profile-kennel"
                  type="text"
                  className="text-input"
                  placeholder="e.g. Savannah Ridge Kennels"
                  value={kennelName}
                  maxLength={120}
                  required
                  onChange={(e) => setKennelName(e.target.value)}
                />
              </div>
            )}

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="profile-name" className="form-label-sm">
                  {accountType === "kennel"
                    ? "Your Name (Manager / Owner)"
                    : "Display Name"}
                </label>
                <input
                  id="profile-name"
                  type="text"
                  className="text-input"
                  value={displayName}
                  maxLength={120}
                  required
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="profile-location" className="form-label-sm">
                  City / Location
                </label>
                <input
                  id="profile-location"
                  type="text"
                  className="text-input"
                  placeholder="e.g. Nairobi, Kampala, Kigali"
                  value={profileLocation}
                  maxLength={120}
                  onChange={(e) => setProfileLocation(e.target.value)}
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="profile-bio" className="form-label-sm">
                Short Bio
              </label>
              <textarea
                id="profile-bio"
                className="text-area"
                rows={2}
                maxLength={1000}
                placeholder="Tell the community a little about yourself or your kennel..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>

            <div className="contacts-box">
              <div className="form-label" style={{ marginBottom: 10 }}>
                Public Contacts <span className="muted-tag">All optional</span>
              </div>

              <div className="form-field" style={{ marginBottom: 12 }}>
                <label htmlFor="contact-phone" className="form-label-sm">
                  <span className="inline-meta-icon">
                    <Phone size={13} /> Phone Number
                  </span>
                </label>
                <input
                  id="contact-phone"
                  type="tel"
                  className="text-input"
                  placeholder="e.g. +254 712 345 678"
                  value={contactPhone}
                  maxLength={30}
                  onChange={(e) => setContactPhone(e.target.value)}
                />
              </div>

              <div className="form-field" style={{ marginBottom: 12 }}>
                <label htmlFor="contact-email" className="form-label-sm">
                  <span className="inline-meta-icon">
                    <Mail size={13} /> Contact Email
                  </span>
                </label>
                <input
                  id="contact-email"
                  type="email"
                  className="text-input"
                  placeholder="e.g. hello@yourkennel.com"
                  value={contactEmail}
                  maxLength={255}
                  onChange={(e) => setContactEmail(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="contact-ig" className="form-label-sm">
                  <span className="inline-meta-icon">
                    <Instagram size={13} /> Instagram Handle or Link
                  </span>
                </label>
                <input
                  id="contact-ig"
                  type="text"
                  className="text-input"
                  placeholder="e.g. @dogsofea or https://instagram.com/dogsofea"
                  value={instagramUrl}
                  maxLength={255}
                  onChange={(e) => setInstagramUrl(e.target.value)}
                />
              </div>
            </div>

            <div className="form-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isBusy}
              >
                <Save size={15} />
                <span>{isBusy ? "Saving..." : "Save Profile & Contacts"}</span>
              </button>
            </div>
          </form>

          {/* Right: Account Overview, Terms Status & Session Security */}
          <div className="card panel-card">
            <div className="panel-head">
              <h2 className="panel-title">
                <Shield size={20} />
                <span>Account Security</span>
              </h2>
              <span className="verified-badge">Protected</span>
            </div>

            <div className="kv-list">
              <div className="kv-row">
                <span className="kv-key">Username</span>
                <span className="kv-val">@{user.username}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Sign-In Email</span>
                <span className="kv-val">{user.email}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Terms of Service</span>
                <span className="kv-val">
                  {user.terms_accepted
                    ? `Accepted (${user.terms_version ?? "Current"})`
                    : "Pending acceptance"}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Cookie Settings</span>
                <span className="kv-val">
                  Essential{consent.preferences ? " + Preferences" : ""}
                  {consent.analytics ? " + Insights" : ""}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Next Security Renewal</span>
                <span className="kv-val">
                  {formatCountdown(session.accessExpiresAt, nowMs)}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Last Sign-In</span>
                <span className="kv-val">{formatIsoDate(user.last_login_at)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Member Since</span>
                <span className="kv-val">{formatIsoDate(user.created_at)}</span>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={openPreferencesModal}
              >
                <Cookie size={15} />
                <span>Cookie Preferences</span>
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onOpenLegal("terms")}
              >
                <Scale size={15} />
                <span>View Terms</span>
              </button>
            </div>

            <div className="session-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void verifyCurrentUser()}
                disabled={isBusy}
              >
                <ShieldCheck size={16} />
                <span>Refresh Profile</span>
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void rotateRefreshToken()}
                disabled={isBusy}
              >
                <RefreshCw size={16} />
                <span>Renew Session</span>
              </button>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void signOut()}
                disabled={isBusy}
              >
                <LogOut size={16} />
                <span>Sign Out</span>
              </button>

              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => void signOutAllDevices()}
                disabled={isBusy}
              >
                <ShieldAlert size={16} />
                <span>Sign Out All Devices</span>
              </button>
            </div>

            <div className="danger-zone-row">
              <div>
                <strong>Delete Account</strong>
                <p className="section-subtitle" style={{ margin: 0, fontSize: "0.78rem" }}>
                  Permanently removes your profile, dogs, and uploaded photos.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-danger-outline btn-sm"
                disabled={isBusy}
                onClick={() => void handleDeleteAccount()}
              >
                <Trash2 size={14} />
                <span>Delete My Account</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
