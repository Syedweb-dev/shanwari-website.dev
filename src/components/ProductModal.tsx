"use client";

import React, { useEffect, useState } from "react";
import { Flame, Minus, Plus, X, Check } from "lucide-react";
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
  onAddColdDrink?: (drink: Product, variationLabel: string, unitPrice: number) => void;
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

  if (!product) return null;
  const isDark = theme === "dark";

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-md rounded-3xl overflow-hidden shadow-2xl border ${
          isDark
            ? "bg-zinc-950 border-white/15 text-white"
            : "bg-white border-zinc-200 text-zinc-950"
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 h-9 w-9 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/85 transition"
        >
          <X className="h-4 w-4" />
        </button>

        {/* 1:1 Image */}
        <div className="aspect-square max-h-64 w-full bg-zinc-900 relative overflow-hidden">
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
              <Flame className="h-12 w-12 text-amber-400/40" />
            </div>
          )}
        </div>

        <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
          <div>
            <h3 className="font-display text-2xl font-bold">{product.name}</h3>
            {product.description && (
              <p className={`mt-1 text-xs sm:text-sm leading-relaxed ${isDark ? "text-slate-300" : "text-zinc-600"}`}>
                {product.description}
              </p>
            )}
          </div>

          {/* Available Variations / Sizes */}
          {product.variations && product.variations.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Select Size / Variant
              </div>
              <div className="grid grid-cols-2 gap-2">
                {product.variations.map((v) => {
                  const active = selectedVariation?.label === v.label;
                  return (
                    <button
                      key={v.label}
                      type="button"
                      onClick={() => setSelectedVariation(v)}
                      className={`rounded-xl px-3 py-2.5 text-left text-xs font-bold border transition flex items-center justify-between ${
                        active
                          ? "bg-amber-500 text-zinc-950 border-amber-400"
                          : isDark
                          ? "bg-white/5 border-white/10 text-white hover:bg-white/10"
                          : "bg-zinc-100 border-zinc-200 text-zinc-900 hover:bg-zinc-200"
                      }`}
                    >
                      <span className="truncate">{v.label}</span>
                      <span className="shrink-0 ml-1">{formatRs(v.price)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Add-ons */}
          {product.addons && product.addons.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Optional Extras
              </div>
              <div className="space-y-1.5">
                {product.addons.map((a) => {
                  const checked = selectedAddons.some((x) => x.label === a.label);
                  return (
                    <button
                      key={a.label}
                      type="button"
                      onClick={() => toggleAddon(a)}
                      className={`w-full rounded-xl px-3 py-2 text-xs font-semibold border flex items-center justify-between transition ${
                        checked
                          ? "border-amber-400 bg-amber-500/15"
                          : isDark
                          ? "border-white/10 bg-white/5"
                          : "border-zinc-200 bg-zinc-50"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={`h-4 w-4 rounded flex items-center justify-center border ${
                            checked ? "bg-amber-500 border-amber-400 text-zinc-950" : "border-white/30"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        {a.label}
                      </span>
                      <span>+{formatRs(a.price)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Add to Order */}
  {onAddColdDrink && coldDrinks.length > 0 && (
          <ColdDrinkPicker coldDrinks={coldDrinks} onAddColdDrink={onAddColdDrink} theme={theme} />
        )}
                <div className="pt-2 flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 rounded-xl border px-2 py-1.5 ${
                isDark ? "border-white/15 bg-white/5" : "border-zinc-300 bg-zinc-100"
              }`}
            >
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-6 text-center text-sm font-bold">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="p-1.5 rounded-lg hover:bg-white/10"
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
              className="flex-1 rounded-xl bg-amber-500 hover:bg-amber-400 py-3 px-4 text-sm font-extrabold text-zinc-950 transition"
            >
              Add to Order • {formatRs(total)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
