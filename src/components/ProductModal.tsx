"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Plus, Minus, Flame } from "lucide-react";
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
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 16 }}
          className="glass-panel w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl"
        >
          {/* Image Header */}
          <div className="relative h-52 bg-charcoal">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-charcoal to-obsidian">
                <Flame className="h-12 w-12 text-ember/50" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-transparent to-transparent" />
            <button
              onClick={onClose}
              className="absolute top-4 right-4 h-9 w-9 rounded-full glass-pill flex items-center justify-center text-white hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto">
            <div>
              <h3 className="font-display text-2xl font-bold text-white">
                {product.name}
              </h3>
              {product.description && (
                <p className="mt-1.5 text-sm text-zinc-400">
                  {product.description}
                </p>
              )}
            </div>

            {/* Variations */}
            {product.variations && product.variations.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2.5">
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
                        className={`rounded-xl px-3.5 py-2.5 text-left border transition-all ${
                          active
                            ? "border-ember bg-ember/20 text-white"
                            : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                        }`}
                      >
                        <div className="text-sm font-semibold">{v.label}</div>
                        <div className="text-xs text-goldSoft">
                          {formatRs(v.price)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add-ons */}
            {product.addons && product.addons.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2.5">
                  Add-ons (Naan, Raita, Drinks)
                </div>
                <div className="space-y-2">
                  {product.addons.map((addon) => {
                    const checked = selectedAddons.some(
                      (a) => a.label === addon.label
                    );
                    return (
                      <button
                        key={addon.label}
                        type="button"
                        onClick={() => toggleAddon(addon)}
                        className={`w-full flex items-center justify-between rounded-xl px-4 py-2.5 border transition-all ${
                          checked
                            ? "border-goldSoft/60 bg-gold/10 text-white"
                            : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                        }`}
                      >
                        <span className="text-sm font-medium">{addon.label}</span>
                        <span className="text-xs font-semibold text-goldSoft">
                          + {formatRs(addon.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity & Add to Kitchen Cart */}
            <div className="pt-2 flex items-center justify-between gap-4 border-t border-white/10">
              <div className="inline-flex items-center gap-3 rounded-xl glass-pill px-3 py-2">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-1 text-zinc-300 hover:text-white"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-6 text-center font-bold text-white">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="p-1 text-zinc-300 hover:text-white"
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
                className="flex-1 rounded-xl bg-ember hover:bg-emberHover text-white font-semibold py-3.5 px-5 transition-all shadow-lg shadow-ember/25 active:scale-95"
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
