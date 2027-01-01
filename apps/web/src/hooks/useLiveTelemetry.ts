"use client";

import { useEffect, useState } from "react";
import { LIVE_WS_URL } from "@/lib/api";
import type { TelemetryTick } from "@/lib/types";

export function useLiveTelemetry() {
  const [tick, setTick] = useState<TelemetryTick | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      try {
        ws = new WebSocket(LIVE_WS_URL);
        ws.onopen = () => {
          if (!unmounted) setConnected(true);
        };
        ws.onmessage = (event) => {
          if (unmounted) return;
          try {
            const payload = JSON.parse(event.data) as TelemetryTick;
            setTick(payload);
          } catch {
            // ignore malformed frame
          }
        };
        ws.onclose = () => {
          if (!unmounted) {
            setConnected(false);
            reconnectTimer = setTimeout(connect, 3500);
          }
        };
        ws.onerror = () => {
          ws?.close();
        };
      } catch {
        setConnected(false);
        reconnectTimer = setTimeout(connect, 4000);
      }
    };

    connect();
    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  return { tick, connected };
}
