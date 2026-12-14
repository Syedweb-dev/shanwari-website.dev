"use client";

import React, { useState } from "react";
import { Check, ChevronDown, ChevronUp, CupSoda, Plus } from "lucide-react";
import { Product } from "@/lib/types";
import { formatRs } from "@/lib/utils";

interface ColdDrinkPickerProps {
  coldDrinks: Product[];
  onAddColdDrink: (drink: Product, variationLabel: string, unitPrice: number) => void;
  theme?: "dark" | "light";
}

export default function ColdDrinkPicker({
  coldDrinks,
  onAddColdDrink,
  theme = "dark",
}: ColdDrinkPickerProps) {
  const [open, setOpen] = useState(false);
  const [selectedSizes, setSelectedSizes] = useState<Record<string, number>>({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  if (!coldDrinks || coldDrinks.length === 0) return null;

  const isDark = theme === "dark";

  return (
    <div className="space-y-2 w-full min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold border transition ${
          isDark
            ? "bg-sky-500/15 border-sky-400/35 text-sky-200 hover:bg-sky-500/25"
            : "bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100"
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <CupSoda className="h-4 w-4 text-sky-400 shrink-0" />
          <span className="truncate">+ Add Extra Cold Drink</span>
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
              ? "bg-[#111622] border-white/15 text-white"
              : "bg-white border-zinc-200 text-zinc-900 shadow-sm"
          }`}
        >
          <div className="max-h-56 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead
                className={`text-[10px] uppercase tracking-wider ${
                  isDark ? "bg-white/5 text-slate-400" : "bg-zinc-100 text-zinc-500"
                }`}
              >
                <tr>
                  <th className="py-2 px-2.5">Cold Drink</th>
                  <th className="py-2 px-2">Size</th>
                  <th className="py-2 px-2 text-right">Price</th>
                  <th className="py-2 px-2.5 text-right">Add</th>
                </tr>
              </thead>
              <tbody
                className={`divide-y ${
                  isDark ? "divide-white/10" : "divide-zinc-100"
                }`}
              >
                {coldDrinks.map((drink) => {
                  const vars = drink.variations && drink.variations.length > 0 ? drink.variations : null;
                  const idx = selectedSizes[drink.id] ?? 0;
                  const activeVar = vars ? vars[idx] || vars[0] : null;
                  const varLabel = activeVar ? activeVar.label : "Standard";
                  const unitPrice = activeVar ? activeVar.price : drink.base_price;
                  const isAdded = justAddedId === `${drink.id}-${idx}`;
                  const showImg = Boolean(drink.image_url?.trim()) && !failedImages[drink.id];

                  return (
                    <tr
                      key={drink.id}
                      className={isDark ? "hover:bg-white/[0.03]" : "hover:bg-zinc-50"}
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
                                  ? "bg-sky-500/15 border-sky-400/30 text-sky-300"
                                  : "bg-sky-50 border-sky-200 text-sky-600"
                              }`}
                            >
                              <CupSoda className="h-3.5 w-3.5" />
                            </div>
                          )}
                          <span className="font-semibold truncate max-w-[95px] sm:max-w-[130px]">
                            {drink.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        {vars ? (
                          <select
                            value={idx}
                            onChange={(e) =>
                              setSelectedSizes((prev) => ({
                                ...prev,
                                [drink.id]: Number(e.target.value),
                              }))
                            }
                            className={`rounded-lg px-1.5 py-1 text-[11px] font-medium border max-w-[90px] ${
                              isDark
                                ? "bg-zinc-900 border-white/15 text-white"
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
                          <span className="text-[11px] opacity-70">Standard</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-right font-bold whitespace-nowrap">
                        {formatRs(unitPrice)}
                      </td>
                      <td className="py-2 px-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            onAddColdDrink(drink, varLabel, unitPrice);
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
