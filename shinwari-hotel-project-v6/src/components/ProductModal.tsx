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
}

export default function ProductModal({
  product,
  onClose,
  onAddToCart,
}: ProductModalProps) {
  const [selectedVariation, setSelectedVariation] = useState<ProductOption | null>(
    null
  );
  const [selectedAddons, setSelectedAddons] = useState<ProductOption[]>([]);
  const [quantity, setQuantity] = useState(1);

  if (!product) return null;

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
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 16 }}
          className="bg-white text-zinc-900 border border-zinc-200 w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl"
        >
          {/* Bright Image Header — Zero Black Coating */}
          <div className="relative h-56 bg-zinc-100">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex items-center justify-center bg-zinc-100">
                <Flame className="h-12 w-12 text-amber-500/60" />
              </div>
            )}
            <button
              onClick={onClose}
              aria-label="Close modal"
              className="absolute top-4 right-4 h-9 w-9 rounded-full bg-white/95 hover:bg-black hover:text-white text-zinc-900 shadow-md flex items-center justify-center transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto">
            <div>
              <h3 className="font-display text-2xl font-bold text-zinc-950">
                {product.name}
              </h3>
              {product.description && (
                <p className="mt-1.5 text-sm text-zinc-600">
                  {product.description}
                </p>
              )}
            </div>

            {/* Variations */}
            {product.variations && product.variations.length > 0 && (
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2.5">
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
                        className={`rounded-2xl px-4 py-3 text-left border transition-all ${
                          active
                            ? "border-zinc-950 bg-zinc-950 text-white shadow-md"
                            : "border-zinc-200 bg-zinc-50 text-zinc-900 hover:border-zinc-400"
                        }`}
                      >
                        <div className="text-sm font-semibold">{v.label}</div>
                        <div
                          className={`text-xs font-bold mt-0.5 ${
                            active ? "text-goldSoft" : "text-zinc-600"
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

            {/* Optional Add-ons with Explicit + Add / Added Button */}
            {product.addons && product.addons.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">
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
                        className={`w-full cursor-pointer flex items-center justify-between rounded-2xl px-4 py-3 border transition-all ${
                          checked
                            ? "border-zinc-950 bg-amber-50/70"
                            : "border-zinc-200 bg-zinc-50 hover:border-zinc-300"
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold text-zinc-900">
                            {addon.label}
                          </div>
                          <div className="text-xs font-semibold text-zinc-500">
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
                              ? "bg-emerald-600 text-white shadow-sm"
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
            <div className="pt-3 flex items-center justify-between gap-4 border-t border-zinc-200">
              <div className="inline-flex items-center gap-3 rounded-full bg-zinc-100 border border-zinc-200 px-3 py-2">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-1 text-zinc-700 hover:text-black"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-6 text-center font-bold text-zinc-950">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="p-1 text-zinc-700 hover:text-black"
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
                className="flex-1 rounded-full bg-zinc-950 hover:bg-black border border-gold/50 text-white font-semibold py-3.5 px-5 transition-all shadow-lg hover:-translate-y-0.5 active:scale-95"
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
