"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Clock, Flame, Minus, Plus, X } from "lucide-react";
import { Product, ProductOption } from "@/lib/types";
import { formatRs } from "@/lib/utils";
import ColdDrinkPicker from "@/components/ColdDrinkPicker";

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
  coldDrinks?: Product[];
  onAddColdDrink?: (
    drink: Product,
    variationLabel: string,
    unitPrice: number
  ) => void;
}

export default function ProductModal({
  product,
  onClose,
  onAddToCart,
  theme = "dark",
  coldDrinks = [],
  onAddColdDrink,
}: ProductModalProps) {
  const [selectedVariation, setSelectedVariation] = useState<ProductOption | null>(null);
  const [selectedAddons, setSelectedAddons] = useState<ProductOption[]>([]);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!product) return;
    setQuantity(1);
    setSelectedAddons([]);
    if (product.variations && product.variations.length > 0) {
      setSelectedVariation(product.variations[0]);
    } else {
      setSelectedVariation({ label: "Standard", price: product.base_price });
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [product, onClose]);

  const isDark = theme === "dark";

  if (!product) return null;

  const unitBase = selectedVariation ? selectedVariation.price : product.base_price;
  const addonsSum = selectedAddons.reduce((s, a) => s + Number(a.price || 0), 0);
  const total = (unitBase + addonsSum) * quantity;

  const toggleAddon = (addon: ProductOption) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.label === addon.label)
        ? prev.filter((a) => a.label !== addon.label)
        : [...prev, addon]
    );
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-5"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, y: 28, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.97 }}
          transition={{ type: "spring", stiffness: 360, damping: 32 }}
          onClick={(e) => e.stopPropagation()}
          className={`relative flex flex-col w-full sm:max-w-[440px] max-h-[92svh] sm:max-h-[88vh] rounded-t-[28px] sm:rounded-[28px] overflow-hidden border shadow-[0_32px_90px_rgba(0,0,0,0.85)] ${
            isDark
              ? "bg-[#0c0c0d] border-white/[0.12] text-white"
              : "bg-white border-zinc-200 text-zinc-950"
          }`}
        >
          {/* Floating Minimal Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 z-20 h-9 w-9 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white flex items-center justify-center hover:bg-white hover:text-zinc-950 transition"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Full-Bleed Editorial Dish Image with Seamless Gradient Melt */}
          <div className="relative h-56 sm:h-64 w-full shrink-0 overflow-hidden bg-zinc-950">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = "/images/shinwari-logo.png";
                }}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex items-center justify-center">
                <Flame className="h-12 w-12 text-white/25" />
              </div>
            )}

            {/* Smooth bottom melt directly into obsidian canvas */}
            <div
              className={`pointer-events-none absolute inset-0 ${
                isDark
                  ? "bg-gradient-to-t from-[#0c0c0d] via-[#0c0c0d]/30 to-black/25"
                  : "bg-gradient-to-t from-white via-white/20 to-black/20"
              }`}
            />

            {/* Floating Editorial Title & Meta */}
            <div className="absolute inset-x-0 bottom-0 px-6 pb-4">
              <div className="flex items-center gap-2 mb-1.5">
                {product.prep_minutes > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wide backdrop-blur-md border ${
                      isDark
                        ? "bg-white/10 border-white/15 text-zinc-200"
                        : "bg-black/60 border-white/20 text-white"
                    }`}
                  >
                    <Clock className="h-2.5 w-2.5" />
                    {product.prep_minutes} min
                  </span>
                )}
                {product.deal_badge && (
                  <span className="inline-flex items-center rounded-full bg-white text-zinc-950 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                    {product.deal_badge}
                  </span>
                )}
              </div>
              <h3 className="font-display text-2xl sm:text-[28px] font-black tracking-tight leading-tight">
                {product.name}
              </h3>
            </div>
          </div>

          {/* Scrollable Editorial Body */}
          <div className="flex-1 overflow-y-auto px-6 pt-2 pb-5 space-y-5">
            {product.description && (
              <p
                className={`text-[13px] leading-relaxed ${
                  isDark ? "text-zinc-400" : "text-zinc-600"
                }`}
              >
                {product.description}
              </p>
            )}

            {/* Variations / Sizes — Crisp Monochrome Segmented Pills */}
            {product.variations && product.variations.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-[0.2em] ${
                      isDark ? "text-zinc-400" : "text-zinc-500"
                    }`}
                  >
                    Select Size
                  </span>
                  <span
                    className={`text-[10px] font-medium ${
                      isDark ? "text-zinc-500" : "text-zinc-400"
                    }`}
                  >
                    Required
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {product.variations.map((v) => {
                    const active = selectedVariation?.label === v.label;
                    return (
                      <button
                        key={v.label}
                        type="button"
                        onClick={() => setSelectedVariation(v)}
                        className={`rounded-2xl px-3.5 py-3 text-left border transition-all duration-200 flex items-center justify-between gap-2 ${
                          active
                            ? isDark
                              ? "bg-white text-zinc-950 border-white shadow-[0_8px_24px_rgba(255,255,255,0.12)]"
                              : "bg-zinc-950 text-white border-zinc-950"
                            : isDark
                            ? "bg-white/[0.04] border-white/[0.1] text-zinc-200 hover:bg-white/[0.08] hover:border-white/25"
                            : "bg-zinc-100 border-zinc-200 text-zinc-900 hover:bg-zinc-200"
                        }`}
                      >
                        <span className="truncate text-xs font-bold">{v.label}</span>
                        <span
                          className={`shrink-0 font-mono text-[11px] font-bold ${
                            active
                              ? isDark
                                ? "text-zinc-700"
                                : "text-zinc-300"
                              : isDark
                              ? "text-zinc-400"
                              : "text-zinc-600"
                          }`}
                        >
                          {formatRs(v.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Optional Extras — Minimal Hairline Rows */}
            {product.addons && product.addons.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-[0.2em] ${
                      isDark ? "text-zinc-400" : "text-zinc-500"
                    }`}
                  >
                    Optional Extras
                  </span>
                  <span
                    className={`text-[10px] font-medium ${
                      isDark ? "text-zinc-500" : "text-zinc-400"
                    }`}
                  >
                    Add any
                  </span>
                </div>
                <div className="space-y-2">
                  {product.addons.map((a) => {
                    const checked = selectedAddons.some((x) => x.label === a.label);
                    return (
                      <button
                        key={a.label}
                        type="button"
                        onClick={() => toggleAddon(a)}
                        className={`w-full rounded-2xl px-3.5 py-2.5 text-xs font-semibold border flex items-center justify-between transition-all duration-150 ${
                          checked
                            ? isDark
                              ? "border-white/50 bg-white/[0.09] text-white"
                              : "border-zinc-900 bg-zinc-100 text-zinc-950"
                            : isDark
                            ? "border-white/[0.09] bg-white/[0.03] text-zinc-300 hover:border-white/20"
                            : "border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-zinc-300"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className={`h-4 w-4 rounded-md flex items-center justify-center border transition ${
                              checked
                                ? isDark
                                  ? "bg-white border-white text-zinc-950"
                                  : "bg-zinc-950 border-zinc-950 text-white"
                                : isDark
                                ? "border-white/25"
                                : "border-zinc-300"
                            }`}
                          >
                            {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                          </span>
                          <span>{a.label}</span>
                        </span>
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            isDark ? "text-zinc-400" : "text-zinc-600"
                          }`}
                        >
                          +{formatRs(a.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cold Drinks Add-On Picker */}
            {onAddColdDrink && coldDrinks.length > 0 && (
              <ColdDrinkPicker
                coldDrinks={coldDrinks}
                onAddColdDrink={onAddColdDrink}
                theme={theme}
              />
            )}
          </div>

          {/* Grounded Sticky Action Bar */}
          <div
            className={`shrink-0 px-6 py-4 border-t flex items-center gap-3 ${
              isDark
                ? "bg-[#0c0c0d]/95 border-white/[0.09] backdrop-blur-xl"
                : "bg-white/95 border-zinc-200 backdrop-blur-xl"
            }`}
          >
            <div
              className={`inline-flex items-center rounded-full border px-1.5 py-1 ${
                isDark
                  ? "border-white/15 bg-white/[0.04]"
                  : "border-zinc-300 bg-zinc-100"
              }`}
            >
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="h-8 w-8 rounded-full flex items-center justify-center hover:bg-white/10 transition"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-7 text-center font-mono text-sm font-bold">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                aria-label="Increase quantity"
                className="h-8 w-8 rounded-full flex items-center justify-center hover:bg-white/10 transition"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onAddToCart(
                  product,
                  selectedVariation?.label || "Standard",
                  unitBase,
                  selectedAddons,
                  quantity
                );
                onClose();
              }}
              className={`flex-1 rounded-full py-3.5 px-5 text-sm font-extrabold tracking-tight transition-all active:scale-[0.98] ${
                isDark
                  ? "bg-white text-zinc-950 hover:bg-zinc-200 shadow-[0_10px_28px_rgba(255,255,255,0.14)]"
                  : "bg-zinc-950 text-white hover:bg-zinc-800"
              }`}
            >
              Add to Order · {formatRs(total)}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
