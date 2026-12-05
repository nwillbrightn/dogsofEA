import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { env } from "../config/env";

export type NetworkQuality = "stable" | "slow" | "offline";

interface BrowserNetworkInformation extends EventTarget {
  readonly effectiveType?: "slow-2g" | "2g" | "3g" | "4g";
  readonly downlink?: number;
  readonly rtt?: number;
  readonly saveData?: boolean;
}

interface NavigatorWithConnection extends Navigator {
  readonly connection?: BrowserNetworkInformation;
  readonly mozConnection?: BrowserNetworkInformation;
  readonly webkitConnection?: BrowserNetworkInformation;
}

interface NetworkQualityContextValue {
  quality: NetworkQuality;
  saveData: boolean;
  latencyMs: number | null;
  effectiveType: string | null;
  shouldLoadOriginal: boolean;
  recheckNow: () => Promise<void>;
}

const NetworkQualityContext =
  createContext<NetworkQualityContextValue | null>(null);

const SLOW_LATENCY_THRESHOLD_MS = 380;
const MIN_STABLE_DOWNLINK_MBPS = 2.0;
const PROBE_INTERVAL_MS = 25_000;

function getBrowserConnection(): BrowserNetworkInformation | null {
  if (typeof navigator === "undefined") return null;
  const nav = navigator as NavigatorWithConnection;
  return nav.connection ?? nav.mozConnection ?? nav.webkitConnection ?? null;
}

function classifyFromSignals(
  isOnline: boolean,
  conn: BrowserNetworkInformation | null,
  measuredLatencyMs: number | null,
  probeFailed: boolean
): { quality: NetworkQuality; saveData: boolean; effectiveType: string | null } {
  const saveData = Boolean(conn?.saveData);
  const effectiveType = conn?.effectiveType ?? null;

  if (!isOnline) {
    return { quality: "offline", saveData, effectiveType };
  }

  if (saveData || probeFailed) {
    return { quality: "slow", saveData, effectiveType };
  }

  if (
    effectiveType === "slow-2g" ||
    effectiveType === "2g" ||
    effectiveType === "3g"
  ) {
    return { quality: "slow", saveData, effectiveType };
  }

  if (
    typeof conn?.downlink === "number" &&
    conn.downlink > 0 &&
    conn.downlink < MIN_STABLE_DOWNLINK_MBPS
  ) {
    return { quality: "slow", saveData, effectiveType };
  }

  if (typeof conn?.rtt === "number" && conn.rtt > SLOW_LATENCY_THRESHOLD_MS) {
    return { quality: "slow", saveData, effectiveType };
  }

  if (
    measuredLatencyMs !== null &&
    measuredLatencyMs > SLOW_LATENCY_THRESHOLD_MS
  ) {
    return { quality: "slow", saveData, effectiveType };
  }

  return { quality: "stable", saveData, effectiveType };
}

export function NetworkQualityProvider({ children }: { children: ReactNode }) {
  const [quality, setQuality] = useState<NetworkQuality>(() => {
    const online = typeof navigator === "undefined" ? true : navigator.onLine;
    return classifyFromSignals(online, getBrowserConnection(), null, false)
      .quality;
  });
  const [saveData, setSaveData] = useState<boolean>(() =>
    Boolean(getBrowserConnection()?.saveData)
  );
  const [effectiveType, setEffectiveType] = useState<string | null>(
    () => getBrowserConnection()?.effectiveType ?? null
  );
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const probeInFlight = useRef(false);

  const runProbe = useCallback(async () => {
    const isOnline = typeof navigator === "undefined" ? true : navigator.onLine;
    const conn = getBrowserConnection();

    if (!isOnline) {
      setQuality("offline");
      setSaveData(Boolean(conn?.saveData));
      setEffectiveType(conn?.effectiveType ?? null);
      setLatencyMs(null);
      return;
    }

    if (probeInFlight.current) return;
    probeInFlight.current = true;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 4000);
    const started = performance.now();

    try {
      const res = await fetch(`${env.apiBaseUrl}/api/v1/health`, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      const elapsed = Math.round(performance.now() - started);
      setLatencyMs(elapsed);

      const evaluated = classifyFromSignals(
        navigator.onLine,
        getBrowserConnection(),
        elapsed,
        !res.ok
      );
      setQuality(evaluated.quality);
      setSaveData(evaluated.saveData);
      setEffectiveType(evaluated.effectiveType);
    } catch {
      const evaluated = classifyFromSignals(
        navigator.onLine,
        getBrowserConnection(),
        null,
        true
      );
      setQuality(evaluated.quality);
      setSaveData(evaluated.saveData);
      setEffectiveType(evaluated.effectiveType);
    } finally {
      window.clearTimeout(timeoutId);
      probeInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    void runProbe();

    const handleStatusChange = () => {
      void runProbe();
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void runProbe();
      }
    };

    window.addEventListener("online", handleStatusChange);
    window.addEventListener("offline", handleStatusChange);
    document.addEventListener("visibilitychange", handleVisibility);

    const conn = getBrowserConnection();
    conn?.addEventListener?.("change", handleStatusChange);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void runProbe();
      }
    }, PROBE_INTERVAL_MS);

    return () => {
      window.removeEventListener("online", handleStatusChange);
      window.removeEventListener("offline", handleStatusChange);
      document.removeEventListener("visibilitychange", handleVisibility);
      conn?.removeEventListener?.("change", handleStatusChange);
      window.clearInterval(intervalId);
    };
  }, [runProbe]);

  const value = useMemo<NetworkQualityContextValue>(
    () => ({
      quality,
      saveData,
      latencyMs,
      effectiveType,
      shouldLoadOriginal: quality === "stable" && !saveData,
      recheckNow: runProbe,
    }),
    [quality, saveData, latencyMs, effectiveType, runProbe]
  );

  return (
    <NetworkQualityContext.Provider value={value}>
      {children}
    </NetworkQualityContext.Provider>
  );
}

export function useNetworkQuality(): NetworkQualityContextValue {
  const ctx = useContext(NetworkQualityContext);
  if (!ctx) {
    throw new Error(
      "useNetworkQuality must be used inside <NetworkQualityProvider />."
    );
  }
  return ctx;
}
