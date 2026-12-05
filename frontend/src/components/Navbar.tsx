import { LogOut, RefreshCw } from "lucide-react";
import { env } from "../config/env";
import { useAuth } from "../context/AuthContext";
import { useNetworkQuality } from "../context/NetworkQualityContext";
import { BrandMark } from "./BrandMark";

interface NavbarProps {
  onGoHome?: () => void;
}

export function Navbar({ onGoHome }: NavbarProps) {
  const {
    user,
    isAuthenticated,
    isBusy,
    health,
    refreshHealth,
    startGoogleSignIn,
    signOut,
  } = useAuth();
  const { quality, saveData, recheckNow } = useNetworkQuality();

  const statusTone =
    health.status === "offline" || quality === "offline"
      ? "offline"
      : health.status === "checking"
        ? "checking"
        : quality === "slow" || saveData
          ? "slow"
          : "connected";

  const statusLabel =
    statusTone === "offline"
      ? "Offline"
      : statusTone === "checking"
        ? "Connecting..."
        : statusTone === "slow"
          ? "Slow"
          : "Online";

  const handleStatusRefresh = () => {
    void refreshHealth();
    void recheckNow();
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <a
          href="/"
          className="brand-lockup"
          aria-label={env.appName}
          onClick={(e) => {
            if (onGoHome) {
              e.preventDefault();
              onGoHome();
            }
          }}
        >
          <span className="brand-badge">
            <BrandMark size={20} />
          </span>
          <span className="brand-text">
            <span className="brand-name">{env.appName}</span>
            <span className="brand-sub">East African Showcase</span>
          </span>
        </a>

        <div className="navbar-actions">
          <button
            type="button"
            className={`status-pill is-${statusTone}`}
            onClick={handleStatusRefresh}
            title="Check connection status"
          >
            <span className="status-dot" />
            <span>{statusLabel}</span>
            <RefreshCw size={12} aria-hidden="true" />
          </button>

          {isAuthenticated && user ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm nav-signout-btn"
              onClick={() => void signOut()}
              disabled={isBusy}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={16} />
              <span className="nav-signout-label">Sign out</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm nav-signin-btn"
              onClick={startGoogleSignIn}
              disabled={health.status === "offline"}
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
