const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

const derivedWsBase = API_BASE.startsWith("https://")
  ? API_BASE.replace(/^https:\/\//, "wss://")
  : API_BASE.replace(/^http:\/\//, "ws://");

const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, "") || derivedWsBase;

export const LIVE_WS_URL = `${WS_BASE}/ws/live`;

export async function apiFetch<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      detail = err.detail || detail;
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export function formatNumber(value: number, decimals = 0): string {
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function scoreColor(score: number): string {
  if (score >= 66) return "#10B981";
  if (score >= 54) return "#06B6D4";
  if (score >= 45) return "#F59E0B";
  return "#F43F5E";
}
