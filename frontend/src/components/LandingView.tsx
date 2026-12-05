import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { DogSearchShowcase } from "./DogSearchShowcase";
import { GoogleIcon } from "./GoogleIcon";
import type { LegalDocKey } from "./LegalPageView";

interface LandingViewProps {
  onSelectOwner: (username: string) => void;
  onOpenLegal: (doc: LegalDocKey) => void;
}

export function LandingView({
  onSelectOwner,
  onOpenLegal,
}: LandingViewProps) {
  const { health, isBusy, startGoogleSignIn, signInAsDemoUser } = useAuth();
  const showDemoLogin = import.meta.env.DEV;

  return (
    <div className="container">
      {/* Editorial Hero + Sign-In Card */}
      <section className="hero-grid">
        <div>
          <div className="eyebrow">
            <Sparkles size={14} />
            <span>East Africa&apos;s Canine Showcase</span>
          </div>

          <h1 className="hero-title">
            Post, celebrate &amp; showcase the <span>Dogs of East Africa</span>.
          </h1>

          <p className="hero-subtitle">
            Browse and search registered dogs across East Africa below, or sign
            in with Google to register your own companion with their birth date,
            vaccinations, and unique details.
          </p>

          <div className="hero-metrics">
            <div className="metric-chip">
              <div className="metric-value">Verified</div>
              <div className="metric-label">Google Sign-In</div>
            </div>
            <div className="metric-chip">
              <div className="metric-value">Profiles</div>
              <div className="metric-label">DOB, Vaccines &amp; Traits</div>
            </div>
            <div className="metric-chip">
              <div className="metric-value">Discovery</div>
              <div className="metric-label">Search by Breed &amp; City</div>
            </div>
          </div>
        </div>

        <div className="card auth-card">
          <h2 className="auth-card-title">Sign In to Showcase Your Dog</h2>
          <p className="auth-card-desc">
            Use your Google account to register, update, and share your dogs
            with the DogsOfEA community.
          </p>

          <button
            type="button"
            className="btn btn-google"
            onClick={startGoogleSignIn}
            disabled={isBusy || health.status === "offline"}
          >
            <span className="btn-google-icon-wrap">
              <GoogleIcon size={18} />
            </span>
            <span>Continue with Google</span>
          </button>

          {showDemoLogin && (
            <>
              <div className="auth-divider">
                <span>Temporary Preview Access</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-demo-login"
                onClick={() => void signInAsDemoUser()}
                disabled={isBusy || health.status === "offline"}
              >
                <UserRound size={17} />
                <span>
                  {isBusy ? "Signing in..." : "Continue as Demo User (Amina)"}
                </span>
              </button>
            </>
          )}

          {health.status === "offline" && (
            <div className="auth-offline-note">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                The service is currently offline. Please start the server and
                click the status indicator above to reconnect.
              </span>
            </div>
          )}

          <div className="security-grid">
            <div className="security-item">
              <ShieldCheck size={16} />
              <span>Verified Google Login</span>
            </div>
            <div className="security-item">
              <Lock size={16} />
              <span>Protected Account</span>
            </div>
            <div className="security-item">
              <CheckCircle2 size={16} />
              <span>Private &amp; Safe Storage</span>
            </div>
            <div className="security-item">
              <Smartphone size={16} />
              <span>Sign Out All Devices</span>
            </div>
          </div>

          <p className="auth-legal-note">
            By continuing, you acknowledge our{" "}
            <button
              type="button"
              className="inline-legal-link"
              onClick={() => onOpenLegal("terms")}
            >
              Terms of Service
            </button>{" "}
            and{" "}
            <button
              type="button"
              className="inline-legal-link"
              onClick={() => onOpenLegal("privacy")}
            >
              Privacy Policy
            </button>
            .
          </p>
        </div>
      </section>

      {/* Live Public Dog Search Showcase */}
      <DogSearchShowcase onSelectOwner={onSelectOwner} />
    </div>
  );
}
