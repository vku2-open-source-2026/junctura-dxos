// SPDX-FileCopyrightText: 2026 Junctura Contributors
// SPDX-License-Identifier: Apache-2.0
import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useI18n } from "../../locales/i18n";

interface DetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  width?: "md" | "lg" | "xl";
  returnFocusTo?: HTMLElement | null;
}

export const DetailDrawer: React.FC<DetailDrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  width = "lg",
  returnFocusTo,
}) => {
  const { t } = useI18n();
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isOpen || returnFocusTo === undefined) return;
    closeButton.current?.focus({ preventScroll: true });
    return () => returnFocusTo?.focus({ preventScroll: true });
  }, [isOpen, returnFocusTo]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) onClose();
    };
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const getWidthClass = () => {
    switch (width) {
      case "md":
        return "max-w-md";
      case "xl":
        return "max-w-2xl";
      default:
        return "max-w-lg";
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs transition-opacity duration-300"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${getWidthClass()} bg-white dark:bg-[#13242D] h-full shadow-2xl border-l border-slate-200 dark:border-[#243843] flex flex-col animate-slide-left`}
      >
        <div className="px-6 py-5 border-b border-slate-100 dark:border-[#243843]/70 flex items-center justify-between gap-4 bg-slate-50/50 dark:bg-[#1B303B]/30">
          <div>
            <h3 className="text-base font-semibold text-stone-ink dark:text-slate-100">
              {title}
            </h3>
            {subtitle && (
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                {subtitle}
              </p>
            )}
          </div>
          <button
            ref={closeButton}
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">{children}</div>
      </div>
    </div>
  );
};
