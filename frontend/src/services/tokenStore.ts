import type { AuthSessionData, StoredSession, User } from "../types/auth";

const SESSION_KEY = "dogsofea.auth.session.v1";

let memorySession: StoredSession | null = null;

export const tokenStore = {
  get(): StoredSession | null {
    if (memorySession) {
      return memorySession;
    }
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredSession;
      if (!parsed?.accessToken || !parsed?.refreshToken || !parsed?.user?.id) {
        return null;
      }
      memorySession = parsed;
      return parsed;
    } catch {
      return null;
    }
  },

  saveFromAuth(
    payload: AuthSessionData,
    options?: { incrementRotation?: boolean; previousRotations?: number }
  ): StoredSession {
    const now = Date.now();
    const prevRotations =
      options?.previousRotations ?? memorySession?.rotations ?? 0;

    const next: StoredSession = {
      accessToken: payload.tokens.access_token,
      refreshToken: payload.tokens.refresh_token,
      accessExpiresAt: now + payload.tokens.expires_in * 1000,
      refreshExpiresAt: now + payload.tokens.refresh_expires_in * 1000,
      user: payload.user,
      isNewUser: Boolean(payload.is_new_user),
      rotations: options?.incrementRotation ? prevRotations + 1 : prevRotations,
      lastVerifiedAt: new Date().toISOString(),
    };

    memorySession = next;
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / privacy mode errors; in-memory session still works.
    }
    return next;
  },

  updateUser(user: User): StoredSession | null {
    const current = this.get();
    if (!current) return null;
    const next: StoredSession = {
      ...current,
      user,
      lastVerifiedAt: new Date().toISOString(),
    };
    memorySession = next;
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors.
    }
    return next;
  },

  clear(): void {
    memorySession = null;
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage clear errors.
    }
  },
};
