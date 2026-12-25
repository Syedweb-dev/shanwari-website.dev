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

export function FloatingThemeSwitcher(_props: {
  theme: "dark" | "light";
  onToggle: () => void;
}) {
  return null;
}
