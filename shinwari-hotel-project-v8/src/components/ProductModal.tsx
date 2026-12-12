"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Plus, Minus, Flame, Check } from "lucide-react";
import { Product, ProductOption } from "@/lib/types";
import { formatRs } from "@/lib/utils";

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (
    product: Product,
    variationLabel: string,
    unitBasePrice: number,
    selectedAddons: ProductOption[],
    quantity: number
  ) => void;
  theme?: "dark" | "light";
}

export default function ProductModal({
  product,
  onClose,
  onAddToCart,
  theme = "dark",
}: ProductModalProps) {
  const [selectedVariation, setSelectedVariation] = useState<ProductOption | null>(
    null
  );
  const [selectedAddons, setSelectedAddons] = useState<ProductOption[]>([]);
  const [quantity, setQuantity] = useState(1);

  if (!product) return null;

  const isDark = theme === "dark";

  const activeVar =
    selectedVariation ||
    (product.variations && product.variations.length > 0
      ? product.variations[0]
      : { label: "Standard", price: product.base_price });

  const addonsTotal = selectedAddons.reduce((sum, a) => sum + Number(a.price), 0);
  const unitTotal = Number(activeVar.price) + addonsTotal;
  const grandLine = unitTotal * quantity;

  const toggleAddon = (addon: ProductOption) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.label === addon.label)
        ? prev.filter((a) => a.label !== addon.label)
        : [...prev, addon]
    );
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 16 }}
          className={`w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl ${
            isDark
              ? "bg-[#171B24] text-white"
              : "bg-white text-zinc-900"
          }`}
        >
          {/* Clean Image Header */}
          <div className="relative h-56 bg-zinc-900">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex items-center justify-center bg-zinc-900">
                <Flame className="h-12 w-12 text-goldSoft/60" />
              </div>
            )}
            <button
              onClick={onClose}
              aria-label="Close modal"
              className="absolute top-4 right-4 h-9 w-9 rounded-full bg-black/65 hover:bg-black text-white backdrop-blur-md shadow-md flex items-center justify-center transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto">
            <div>
              <h3
                className={`font-display text-2xl font-bold ${
                  isDark ? "text-white" : "text-zinc-950"
                }`}
              >
                {product.name}
              </h3>
              {product.description && (
                <p
                  className={`mt-1.5 text-sm ${
                    isDark ? "text-zinc-300" : "text-zinc-600"
                  }`}
                >
                  {product.description}
                </p>
              )}
            </div>

            {/* Variations */}
            {product.variations && product.variations.length > 0 && (
              <div>
                <div
                  className={`text-xs font-bold uppercase tracking-wider mb-2.5 ${
                    isDark ? "text-zinc-400" : "text-zinc-500"
                  }`}
                >
                  Select Portion / Weight
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {product.variations.map((v) => {
                    const active = activeVar.label === v.label;
                    return (
                      <button
                        key={v.label}
                        type="button"
                        onClick={() => setSelectedVariation(v)}
                        className={`rounded-2xl px-4 py-3 text-left transition-all ${
                          active
                            ? "bg-gold text-zinc-950 shadow-md"
                            : isDark
                            ? "bg-white/[0.06] text-white hover:bg-white/[0.12]"
                            : "bg-zinc-100 text-zinc-900 hover:bg-zinc-200"
                        }`}
                      >
                        <div className="text-sm font-bold">{v.label}</div>
                        <div
                          className={`text-xs font-semibold mt-0.5 ${
                            active
                              ? "text-zinc-900"
                              : isDark
                              ? "text-goldSoft"
                              : "text-zinc-600"
                          }`}
                        >
                          {formatRs(v.price)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Optional Add-ons (No Red, No Green — Champagne Gold & Ivory Contrast) */}
            {product.addons && product.addons.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span
                    className={`text-xs font-bold uppercase tracking-wider ${
                      isDark ? "text-zinc-400" : "text-zinc-500"
                    }`}
                  >
                    Optional Add-ons
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    Tap + Add if you want extras
                  </span>
                </div>
                <div className="space-y-2">
                  {product.addons.map((addon) => {
                    const checked = selectedAddons.some(
                      (a) => a.label === addon.label
                    );
                    return (
                      <div
                        key={addon.label}
                        onClick={() => toggleAddon(addon)}
                        className={`w-full cursor-pointer flex items-center justify-between rounded-2xl px-4 py-3 transition-all ${
                          checked
                            ? isDark
                              ? "bg-gold/15"
                              : "bg-amber-50"
                            : isDark
                            ? "bg-white/[0.05] hover:bg-white/[0.09]"
                            : "bg-zinc-100 hover:bg-zinc-200/70"
                        }`}
                      >
                        <div>
                          <div
                            className={`text-sm font-semibold ${
                              isDark ? "text-white" : "text-zinc-900"
                            }`}
                          >
                            {addon.label}
                          </div>
                          <div
                            className={`text-xs font-semibold ${
                              isDark ? "text-zinc-400" : "text-zinc-500"
                            }`}
                          >
                            + {formatRs(addon.price)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleAddon(addon);
                          }}
                          className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                            checked
                              ? "bg-gold text-zinc-950 shadow-sm"
                              : isDark
                              ? "bg-white/15 hover:bg-white/25 text-white"
                              : "bg-zinc-950 hover:bg-black text-white"
                          }`}
                        >
                          {checked ? (
                            <>
                              <Check className="h-3.5 w-3.5" /> Added
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" /> Add
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity & Add to Order */}
            <div
              className={`pt-3 flex items-center justify-between gap-4 border-t ${
                isDark ? "border-white/10" : "border-zinc-200"
              }`}
            >
              <div
                className={`inline-flex items-center gap-3 rounded-full px-3 py-2 ${
                  isDark ? "bg-white/[0.07]" : "bg-zinc-100"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className={`p-1 ${
                    isDark
                      ? "text-zinc-300 hover:text-white"
                      : "text-zinc-700 hover:text-black"
                  }`}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span
                  className={`w-6 text-center font-bold ${
                    isDark ? "text-white" : "text-zinc-950"
                  }`}
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className={`p-1 ${
                    isDark
                      ? "text-zinc-300 hover:text-white"
                      : "text-zinc-700 hover:text-black"
                  }`}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onAddToCart(
                    product,
                    activeVar.label,
                    Number(activeVar.price),
                    selectedAddons,
                    quantity
                  );
                  onClose();
                }}
                className="flex-1 rounded-full bg-gold hover:bg-amber-300 text-zinc-950 font-bold py-3.5 px-5 transition-all shadow-lg hover:-translate-y-0.5 active:scale-95"
              >
                Add to Order • {formatRs(grandLine)}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
