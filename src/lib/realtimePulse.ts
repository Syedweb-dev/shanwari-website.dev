import { supabase, isSupabaseConfigured } from "@/lib/supabase";

const PULSE_CHANNEL = "shinwari-live-pulse";
const PULSE_EVENT = "order_pulse";

export async function broadcastOrderPulse(
  type: "new_order" | "order_updated" | "config_updated" | "catalog_updated",
  meta: Record<string, unknown> = {}
): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    const ch = supabase.channel(`${PULSE_CHANNEL}-tx-${Date.now()}`);
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        supabase.removeChannel(ch);
        resolve();
      };
      const timer = setTimeout(finish, 1200);
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          ch.send({
            type: "broadcast",
            event: PULSE_EVENT,
            payload: { type, ts: Date.now(), ...meta },
          }).finally(() => {
            clearTimeout(timer);
            finish();
          });
        }
      });
    });
  } catch {
    // Non-fatal: fallback polling still delivers updates
  }
}

export function subscribeOrderPulse(
  onPulse: (payload: Record<string, unknown>) => void
): () => void {
  if (!isSupabaseConfigured) return () => {};
  const ch = supabase
    .channel(`${PULSE_CHANNEL}-${Math.random().toString(36).slice(2, 8)}`)
    .on("broadcast", { event: PULSE_EVENT }, (msg) => {
      onPulse((msg?.payload || {}) as Record<string, unknown>);
    })
    .subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}
