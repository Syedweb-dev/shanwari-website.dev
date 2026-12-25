"use client";

import React, { useState } from "react";
import { Check, ChevronDown, ChevronUp, CupSoda, Minus, Plus } from "lucide-react";
import { Product } from "@/lib/types";
import { formatRs } from "@/lib/utils";

interface ColdDrinkPickerProps {
  coldDrinks: Product[];
  onAddColdDrink: (
    drink: Product,
    variationLabel: string,
    unitPrice: number,
    quantity?: number
  ) => void;
  theme?: "dark" | "light";
}

export default function ColdDrinkPicker({
  coldDrinks,
  onAddColdDrink,
  theme = "dark",
}: ColdDrinkPickerProps) {
  const [open, setOpen] = useState(false);
  const [selectedSizes, setSelectedSizes] = useState<Record<string, number>>({});
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  if (!coldDrinks || coldDrinks.length === 0) return null;

  const isDark = theme === "dark";

  const changeQty = (id: string, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(1, Math.min(20, (prev[id] ?? 1) + delta));
      return { ...prev, [id]: next };
    });
  };

  return (
    <div className="space-y-2 w-full min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold border transition ${
          isDark
            ? "bg-amber-500/15 border-amber-400/35 text-amber-200 hover:bg-amber-500/25"
            : "bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100"
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <CupSoda className="h-4 w-4 text-amber-400 shrink-0" />
          <span className="truncate">+ Add Cold Drinks / Bottles (Multiple)</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] opacity-85 shrink-0">
          <span>{coldDrinks.length} options</span>
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {open && (
        <div
          className={`rounded-xl border overflow-hidden w-full ${
            isDark
              ? "bg-[#1c1614] border-amber-400/20 text-white"
              : "bg-white border-amber-200 text-zinc-900 shadow-sm"
          }`}
        >
          <div className="max-h-60 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead
                className={`text-[10px] uppercase tracking-wider ${
                  isDark ? "bg-white/5 text-amber-200/70" : "bg-amber-50 text-zinc-600"
                }`}
              >
                <tr>
                  <th className="py-2 px-2.5">Bottle</th>
                  <th className="py-2 px-1.5">Size</th>
                  <th className="py-2 px-1.5 text-center">Qty</th>
                  <th className="py-2 px-2.5 text-right">Add</th>
                </tr>
              </thead>
              <tbody
                className={`divide-y ${
                  isDark ? "divide-white/10" : "divide-amber-100"
                }`}
              >
                {coldDrinks.map((drink) => {
                  const vars = drink.variations && drink.variations.length > 0 ? drink.variations : null;
                  const idx = selectedSizes[drink.id] ?? 0;
                  const activeVar = vars ? vars[idx] || vars[0] : null;
                  const varLabel = activeVar ? activeVar.label : "Standard";
                  const unitPrice = activeVar ? activeVar.price : drink.base_price;
                  const qty = quantities[drink.id] ?? 1;
                  const isAdded = justAddedId === `${drink.id}-${idx}`;
                  const showImg = Boolean(drink.image_url?.trim()) && !failedImages[drink.id];

                  return (
                    <tr
                      key={drink.id}
                      className={isDark ? "hover:bg-white/[0.04]" : "hover:bg-amber-50/50"}
                    >
                      <td className="py-2 px-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          {showImg ? (
                            <img
                              src={drink.image_url}
                              alt={drink.name}
                              onError={() =>
                                setFailedImages((prev) => ({ ...prev, [drink.id]: true }))
                              }
                              className="h-7 w-7 rounded-md object-cover shrink-0 border border-white/10"
                            />
                          ) : (
                            <div
                              className={`h-7 w-7 rounded-md shrink-0 flex items-center justify-center border ${
                                isDark
                                  ? "bg-amber-500/15 border-amber-400/30 text-amber-300"
                                  : "bg-amber-50 border-amber-200 text-amber-700"
                              }`}
                            >
                              <CupSoda className="h-3.5 w-3.5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold truncate max-w-[90px] sm:max-w-[125px]">
                              {drink.name}
                            </div>
                            <div className="text-[10px] text-amber-300 font-bold">
                              {formatRs(unitPrice * qty)}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2 px-1.5">
                        {vars ? (
                          <select
                            value={idx}
                            onChange={(e) =>
                              setSelectedSizes((prev) => ({
                                ...prev,
                                [drink.id]: Number(e.target.value),
                              }))
                            }
                            className={`rounded-lg px-1.5 py-1 text-[11px] font-medium border max-w-[82px] ${
                              isDark
                                ? "bg-[#291e1a] border-amber-400/20 text-white"
                                : "bg-white border-zinc-300 text-zinc-900"
                            }`}
                          >
                            {vars.map((v, vIdx) => (
                              <option key={v.label} value={vIdx}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[10px] opacity-70">Std</span>
                        )}
                      </td>

                      <td className="py-2 px-1.5">
                        <div className="inline-flex items-center rounded-lg border border-amber-400/25 bg-black/25 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => changeQty(drink.id, -1)}
                            aria-label="Decrease bottle quantity"
                            className="px-1.5 py-1 hover:bg-white/10"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[20px] text-center font-mono text-[11px] font-bold">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => changeQty(drink.id, 1)}
                            aria-label="Increase bottle quantity"
                            className="px-1.5 py-1 hover:bg-white/10"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </td>

                      <td className="py-2 px-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            for (let i = 0; i < qty; i++) {
                              onAddColdDrink(drink, varLabel, unitPrice, 1);
                            }
                            const key = `${drink.id}-${idx}`;
                            setJustAddedId(key);
                            setTimeout(() => {
                              setJustAddedId((curr) => (curr === key ? null : curr));
                            }, 1200);
                          }}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold transition active:scale-95 ${
                            isAdded
                              ? "bg-emerald-500 text-white"
                              : "bg-gold hover:bg-amber-300 text-zinc-950"
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="h-3 w-3" />
                              Added
                            </>
                          ) : (
                            <>
                              <Plus className="h-3 w-3" />
                              Add
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
