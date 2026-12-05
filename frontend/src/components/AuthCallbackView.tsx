import { AlertCircle, ArrowLeft, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { ApiClientError } from "../services/apiClient";

interface AuthCallbackViewProps {
  onDone: () => void;
}

export function AuthCallbackView({ onDone }: AuthCallbackViewProps) {
  const { completeOAuthTicket, startGoogleSignIn } = useAuth();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const ticket = params.get("ticket");
    const errorCode = params.get("error");
    const serverMessage = params.get("message");

    window.history.replaceState({}, document.title, "/");

    if (errorCode) {
      setErrorMessage(
        serverMessage ||
          "Sign-in was cancelled or could not be completed. Please try again."
      );
      return;
    }

    if (!ticket) {
      setErrorMessage(
        "Your sign-in link has expired. Please start Google Sign-In again."
      );
      return;
    }

    (async () => {
      try {
        await completeOAuthTicket(ticket);
        onDone();
      } catch (err) {
        if (err instanceof ApiClientError) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage("Could not finish signing you in. Please try again.");
        }
      }
    })();
  }, [completeOAuthTicket, onDone]);

  if (errorMessage) {
    return (
      <div className="container">
        <div className="card center-stage">
          <div className="error-icon-circle">
            <AlertCircle size={26} />
          </div>
          <h2 className="auth-card-title">Sign-In Interrupted</h2>
          <p className="auth-card-desc" style={{ marginBottom: 24 }}>
            {errorMessage}
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
            <button type="button" className="btn btn-secondary" onClick={onDone}>
              <ArrowLeft size={16} />
              <span>Back Home</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={startGoogleSignIn}
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="card center-stage">
        <div className="spinner-ring" />
        <div className="pill-tag" style={{ marginBottom: 12 }}>
          <ShieldCheck size={14} />
          <span>Verified Sign-In</span>
        </div>
        <h2 className="auth-card-title">Signing you in...</h2>
        <p className="auth-card-desc" style={{ marginBottom: 0 }}>
          Setting up your DogsOfEA account and loading your showcase.
        </p>
      </div>
    </div>
  );
}
