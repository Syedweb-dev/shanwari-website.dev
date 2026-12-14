"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, Flame, Minus, Plus, ShoppingBag, X } from "lucide-react";
import { Product } from "@/lib/types";
import { formatRs } from "@/lib/utils";
import ColdDrinkPicker from "@/components/ColdDrinkPicker";

interface DealDetailsModalProps {
  deal: Product | null;
  onClose: () => void;
  onOrderDeal: (deal: Product, quantity: number) => void;
  theme?: "dark" | "light";
  coldDrinks?: Product[];
  onAddColdDrink?: (drink: Product, variationLabel: string, unitPrice: number) => void;
}

function parseDealItems(description: string): string[] {
  if (!description) return [];
  const cleaned = description.replace(/^Includes:\s*/i, "").trim();
  if (!cleaned) return [];
  return cleaned
    .split(/\s*\+\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function DealDetailsModal({
  deal,
  onClose,
  onOrderDeal,
  theme = "dark",
  coldDrinks = [],
  onAddColdDrink,
}: DealDetailsModalProps) {
  const [qty, setQty] = useState(1);
  const isDark = theme === "dark";

  if (!deal) return null;

  const stackedItems = parseDealItems(deal.description);

  return (
    <AnimatePresence>
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 12 }}
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-md rounded-3xl overflow-hidden border shadow-2xl ${
            isDark
              ? "bg-[#12161f] border-white/15 text-white"
              : "bg-white border-zinc-200 text-zinc-900"
          }`}
        >
          {/* 1:1 Aspect Square Image */}
          <div className="relative aspect-square max-h-72 w-full bg-zinc-900 overflow-hidden">
            {deal.image_url ? (
              <img
                src={deal.image_url}
                alt={deal.name}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = "/images/shinwari-logo.png";
                }}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex items-center justify-center">
                <Flame className="h-12 w-12 text-goldSoft/40" />
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Deal Details"
              className="absolute top-3 right-3 h-9 w-9 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/85"
            >
              <X className="h-4 w-4" />
            </button>
            {deal.deal_badge && (
              <span className="absolute top-3 left-3 rounded-full bg-gold px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-zinc-950 shadow">
                {deal.deal_badge}
              </span>
            )}
          </div>

          {/* Stacked Details */}
          <div className="p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-extrabold">{deal.name}</h3>
                <div className="text-lg font-black text-goldSoft mt-0.5">
                  {formatRs(deal.base_price)}
                </div>
              </div>
            </div>

            {/* Neatly Stacked Included Items */}
            <div
              className={`rounded-2xl p-4 border space-y-2 ${
                isDark
                  ? "bg-white/[0.04] border-white/10"
                  : "bg-zinc-50 border-zinc-200"
              }`}
            >
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-goldSoft">
                What&apos;s Included in This Deal
              </div>
              {stackedItems.length > 0 ? (
                <ul className="space-y-1.5">
                  {stackedItems.map((line, idx) => (
                    <li
                      key={`${line}-${idx}`}
                      className="flex items-center gap-2 text-xs sm:text-sm font-semibold"
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs opacity-75">
                  Chef&apos;s curated Shinwari combo platter prepared fresh on live charcoal.
                </p>
              )}
            </div>

            {onAddColdDrink && coldDrinks.length > 0 && (
              <ColdDrinkPicker coldDrinks={coldDrinks} onAddColdDrink={onAddColdDrink} theme={theme} />
            )}

                        {/* Quantity & Order CTA (Fixed Deal — No Custom Edits) */}
            <div className="flex items-center gap-3 pt-1">
              <div
                className={`inline-flex items-center gap-2 rounded-full px-3 py-2 border ${
                  isDark ? "bg-white/5 border-white/15" : "bg-zinc-100 border-zinc-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="p-1 rounded-full hover:bg-white/10"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-6 text-center text-sm font-extrabold">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => q + 1)}
                  className="p-1 rounded-full hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onOrderDeal(deal, qty);
                  setQty(1);
                  onClose();
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-gold hover:bg-amber-300 py-3 px-5 text-xs sm:text-sm font-extrabold text-zinc-950 shadow-lg transition-transform active:scale-95"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Order Deal • {formatRs(deal.base_price * qty)}</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
