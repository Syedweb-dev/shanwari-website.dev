"use client";

interface CartToastProps {
  message: string | null;
  onViewOrder: () => void;
}

/**
 * Removed per user request (v125): keep only the clean "Confirm Order" button
 * without the bottom "added to order | View Order" pill bar.
 */
export default function CartToast(_props: CartToastProps) {
  return null;
}
