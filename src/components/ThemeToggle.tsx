"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function useShinwariTheme() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const saved = localStorage.getItem("shinwari_theme");
    const initial = saved === "light" ? "light" : "dark";
    setTheme(initial);
    document.documentElement.setAttribute("data-theme", initial);
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem("shinwari_theme", next);
      document.documentElement.setAttribute("data-theme", next);
      return next;
    });
  };

  return { theme, toggleTheme };
}

export function FloatingThemeSwitcher({
  theme,
  onToggle,
}: {
  theme: "dark" | "light";
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label="Switch Black / White Theme"
      title={theme === "dark" ? "Switch to White Theme" : "Switch to Bright Black Theme"}
      className={`fixed left-4 bottom-5 z-40 inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-bold shadow-2xl backdrop-blur-xl transition-all hover:-translate-y-0.5 ${
        theme === "dark"
          ? "bg-white/90 text-zinc-950 hover:bg-white"
          : "bg-zinc-950/90 text-white hover:bg-black"
      }`}
    >
      {theme === "dark" ? (
        <>
          <Sun className="h-3.5 w-3.5 text-amber-600" />
          <span>White</span>
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-goldSoft" />
          <span>Black</span>
        </>
      )}
    </button>
  );
}
