import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiClientError } from "../services/apiClient";
import { authService } from "../services/authService";
import { cookieService } from "../services/cookieService";
import { tokenStore } from "../services/tokenStore";
import { userService } from "../services/userService";
import type {
  AcceptTermsPayload,
  HealthData,
  StoredSession,
  UpdateProfilePayload,
  User,
} from "../types/auth";

export type HealthState =
  | { status: "checking"; data: null; error: null }
  | { status: "connected"; data: HealthData; error: null }
  | { status: "offline"; data: null; error: string };

export interface AuthNotice {
  tone: "success" | "error" | "info";
  text: string;
}

interface AuthContextValue {
  session: StoredSession | null;
  user: User | null;
  isAuthenticated: boolean;
  isBootstrapping: boolean;
  isBusy: boolean;
  health: HealthState;
  notice: AuthNotice | null;
  setNotice: (notice: AuthNotice | null) => void;
  clearNotice: () => void;
  refreshHealth: () => Promise<void>;
  startGoogleSignIn: () => void;
  signInAsDemoUser: () => Promise<void>;
  completeOAuthTicket: (ticket: string) => Promise<void>;
  signInWithIdToken: (idToken: string) => Promise<void>;
  verifyCurrentUser: () => Promise<{ latencyMs: number }>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<User>;
  acceptTerms: (payload: AcceptTermsPayload) => Promise<User>;
  deleteMyAccount: () => Promise<void>;
  rotateRefreshToken: () => Promise<void>;
  signOut: () => Promise<void>;
  signOutAllDevices: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredSession | null>(() =>
    tokenStore.get()
  );
  const [isBootstrapping, setIsBootstrapping] = useState<boolean>(true);
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const [health, setHealth] = useState<HealthState>({
    status: "checking",
    data: null,
    error: null,
  });

  const clearNotice = useCallback(() => setNotice(null), []);

  const refreshHealth = useCallback(async () => {
    setHealth((prev) =>
      prev.status === "connected"
        ? prev
        : { status: "checking", data: null, error: null }
    );
    try {
      const res = await authService.checkHealth();
      setHealth({ status: "connected", data: res.data, error: null });
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Backend health check failed.";
      setHealth({ status: "offline", data: null, error: message });
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  // Verify stored session OR silently restore via HttpOnly refresh cookie
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const existing = tokenStore.get();
      if (existing) {
        try {
          const res = await authService.fetchMe();
          if (cancelled) return;
          const updated = tokenStore.updateUser(res.data.user);
          setSession(updated);
        } catch (err) {
          if (cancelled) return;
          if (err instanceof ApiClientError && err.status === 401) {
            tokenStore.clear();
            setSession(null);
            setNotice({
              tone: "info",
              text: "Your previous session expired or was revoked. Please sign in again.",
            });
          }
        } finally {
          if (!cancelled) setIsBootstrapping(false);
        }
        return;
      }

      // If no sessionStorage token, check if HttpOnly refresh cookie exists and restore silently.
      try {
        const cookieState = await cookieService.fetchServerConsent();
        if (!cancelled && cookieState?.has_refresh_cookie) {
          const res = await authService.refreshSession();
          if (!cancelled) {
            const restored = tokenStore.saveFromAuth(res.data, {
              previousRotations: 1,
            });
            setSession(restored);
          }
        }
      } catch {
        // Refresh cookie expired or revoked; stay signed out cleanly.
      } finally {
        if (!cancelled) setIsBootstrapping(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const startGoogleSignIn = useCallback(() => {
    window.location.assign(authService.getGoogleOAuthStartUrl());
  }, []);

  const signInAsDemoUser = useCallback(async () => {
    setIsBusy(true);
    setNotice(null);
    try {
      const res = await authService.loginAsDemoUser();
      const saved = tokenStore.saveFromAuth(res.data, { previousRotations: 0 });
      setSession(saved);
      setNotice({
        tone: "success",
        text: `Signed in as ${saved.user.display_name} (Test Account).`,
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not sign in with the test account.";
      setNotice({ tone: "error", text: msg });
    } finally {
      setIsBusy(false);
    }
  }, []);

  const completeOAuthTicket = useCallback(async (ticket: string) => {
    setIsBusy(true);
    try {
      const res = await authService.exchangeOAuthTicket(ticket);
      const saved = tokenStore.saveFromAuth(res.data, { previousRotations: 0 });
      setSession(saved);
      setNotice({
        tone: "success",
        text: saved.isNewUser
          ? `Welcome to DogsOfEA, ${saved.user.display_name}! Your account is ready.`
          : `Welcome back, ${saved.user.display_name}!`,
      });
    } finally {
      setIsBusy(false);
    }
  }, []);

  const signInWithIdToken = useCallback(async (idToken: string) => {
    setIsBusy(true);
    setNotice(null);
    try {
      const res = await authService.loginWithGoogleIdToken(idToken);
      const saved = tokenStore.saveFromAuth(res.data, { previousRotations: 0 });
      setSession(saved);
      setNotice({
        tone: "success",
        text: `Signed in as @${saved.user.username}.`,
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Google ID token login failed.";
      setNotice({ tone: "error", text: msg });
      throw err;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const verifyCurrentUser = useCallback(async () => {
    setIsBusy(true);
    const started = performance.now();
    try {
      const res = await authService.fetchMe();
      const latencyMs = Math.round(performance.now() - started);
      const updated = tokenStore.updateUser(res.data.user);
      setSession(updated);
      setNotice({
        tone: "success",
        text: "Your profile is up to date.",
      });
      return { latencyMs };
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        tokenStore.clear();
        setSession(null);
      }
      const msg =
        err instanceof ApiClientError ? err.message : "Failed to verify session.";
      setNotice({ tone: "error", text: msg });
      throw err;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const updateProfile = useCallback(async (payload: UpdateProfilePayload) => {
    setIsBusy(true);
    try {
      const res = await userService.updateProfile(payload);
      const updated = tokenStore.updateUser(res.data.user);
      setSession(updated);
      setNotice({
        tone: "success",
        text: "Your profile and contact details have been saved.",
      });
      return res.data.user;
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not save your profile changes.";
      setNotice({ tone: "error", text: msg });
      throw err;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const acceptTerms = useCallback(async (payload: AcceptTermsPayload) => {
    setIsBusy(true);
    try {
      const res = await userService.acceptTerms(payload);
      const updated = tokenStore.updateUser(res.data.user);
      setSession(updated);
      setNotice({
        tone: "success",
        text: "Thank you — your Terms of Service agreement has been saved.",
      });
      return res.data.user;
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not save your Terms agreement.";
      setNotice({ tone: "error", text: msg });
      throw err;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const deleteMyAccount = useCallback(async () => {
    setIsBusy(true);
    try {
      await userService.deleteMyAccount();
      tokenStore.clear();
      setSession(null);
      setNotice({
        tone: "info",
        text: "Your account, listings, and uploaded photos have been permanently removed.",
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not delete your account right now.";
      setNotice({ tone: "error", text: msg });
      throw err;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const rotateRefreshToken = useCallback(async () => {
    const current = tokenStore.get();
    if (!current) return;

    setIsBusy(true);
    try {
      const res = await authService.refreshSession(current.refreshToken);
      const updated = tokenStore.saveFromAuth(res.data, {
        incrementRotation: true,
        previousRotations: current.rotations,
      });
      setSession(updated);
      setNotice({
        tone: "success",
        text: "Your session has been renewed securely.",
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        tokenStore.clear();
        setSession(null);
      }
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Failed to rotate refresh token.";
      setNotice({ tone: "error", text: msg });
      throw err;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    const current = tokenStore.get();
    setIsBusy(true);
    try {
      await authService.logout(current?.refreshToken);
    } catch {
      // Clear local session even if server already revoked it.
    } finally {
      tokenStore.clear();
      setSession(null);
      setIsBusy(false);
      setNotice({
        tone: "info",
        text: "You have been signed out.",
      });
    }
  }, []);

  const signOutAllDevices = useCallback(async () => {
    setIsBusy(true);
    try {
      await authService.logoutAllSessions();
      tokenStore.clear();
      setSession(null);
      setNotice({
        tone: "info",
        text: "Signed out from all devices.",
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Failed to revoke all sessions.";
      setNotice({ tone: "error", text: msg });
    } finally {
      setIsBusy(false);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.user),
      isBootstrapping,
      isBusy,
      health,
      notice,
      setNotice,
      clearNotice,
      refreshHealth,
      startGoogleSignIn,
      signInAsDemoUser,
      completeOAuthTicket,
      signInWithIdToken,
      verifyCurrentUser,
      updateProfile,
      acceptTerms,
      deleteMyAccount,
      rotateRefreshToken,
      signOut,
      signOutAllDevices,
    }),
    [
      session,
      isBootstrapping,
      isBusy,
      health,
      notice,
      clearNotice,
      refreshHealth,
      startGoogleSignIn,
      signInAsDemoUser,
      completeOAuthTicket,
      signInWithIdToken,
      verifyCurrentUser,
      updateProfile,
      acceptTerms,
      deleteMyAccount,
      rotateRefreshToken,
      signOut,
      signOutAllDevices,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider />.");
  }
  return ctx;
}
