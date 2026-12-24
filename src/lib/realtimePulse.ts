import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

const PULSE_CHANNEL = "shinwari-live-pulse";
const PULSE_EVENT = "order_pulse";

export type PulseType =
  | "new_order"
  | "order_updated"
  | "config_updated"
  | "catalog_updated"
  | "session_revoked";

export interface PulsePayload {
  type?: PulseType;
  ts?: number;
  [key: string]: unknown;
}

type PulseListener = (payload: PulsePayload) => void;

let sharedChannel: RealtimeChannel | null = null;
let sharedSubscribed = false;
const listeners = new Set<PulseListener>();

function ensureSharedChannel(): RealtimeChannel | null {
  if (!isSupabaseConfigured) return null;
  if (sharedChannel) return sharedChannel;

  const ch = supabase.channel(PULSE_CHANNEL, {
    config: {
      broadcast: { self: false, ack: false },
    },
  });

  ch.on("broadcast", { event: PULSE_EVENT }, (msg) => {
    const payload = (msg?.payload || {}) as PulsePayload;
    listeners.forEach((fn) => {
      try {
        fn(payload);
      } catch {
        // ignore listener errors
      }
    });
  });

  // Also listen to direct Postgres Changes on public config tables
  // so even SQL-editor edits reflect immediately across all clients.
  ch.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "sla_settings" },
    (evt) => {
      const row = (evt.new || {}) as Record<string, unknown>;
      listeners.forEach((fn) => {
        try {
          fn({ type: "config_updated", ts: Date.now(), sla: row });
        } catch {
          // ignore
        }
      });
    }
  );

  ch.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "site_settings" },
    () => {
      listeners.forEach((fn) => {
        try {
          fn({ type: "config_updated", ts: Date.now() });
        } catch {
          // ignore
        }
      });
    }
  );

  ch.subscribe((status) => {
    sharedSubscribed = status === "SUBSCRIBED";
  });

  sharedChannel = ch;
  return ch;
}

/**
 * Broadcasts an instant zero-PII pulse on the shared `shinwari-live-pulse`
 * WebSocket channel. Typical latency across open tabs/devices: <100ms.
 */
export async function broadcastOrderPulse(
  type: PulseType,
  meta: Record<string, unknown> = {}
): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    const ch = ensureSharedChannel();
    if (!ch) return;

    const payload: PulsePayload = { type, ts: Date.now(), ...meta };

    // Wait briefly if the shared socket is still finishing its initial handshake
    if (!sharedSubscribed) {
      await new Promise<void>((resolve) => {
        let tries = 0;
        const iv = setInterval(() => {
          tries += 1;
          if (sharedSubscribed || tries >= 10) {
            clearInterval(iv);
            resolve();
          }
        }, 80);
      });
    }

    await ch.send({
      type: "broadcast",
      event: PULSE_EVENT,
      payload,
    });
  } catch {
    // Non-fatal: fallback polling still delivers updates
  }
}

/**
 * Subscribes to the single shared WebSocket channel for instant Broadcast
 * and Postgres Changes pulses (orders, SLA settings, site settings, catalog).
 */
export function subscribeOrderPulse(onPulse: PulseListener): () => void {
  if (!isSupabaseConfigured) return () => {};
  listeners.add(onPulse);
  ensureSharedChannel();
  return () => {
    listeners.delete(onPulse);
  };
}
