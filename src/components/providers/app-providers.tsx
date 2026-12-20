"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

type Theme = "light" | "dark";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: "success" | "error" | "info";
}

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  resolve: (value: boolean) => void;
}

interface AppContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  toast: (item: Omit<ToastItem, "id">) => void;
  confirm: (opts: Omit<ConfirmState, "resolve">) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProviders");
  return ctx;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem("catalystops-theme") as Theme | null;
    if (stored === "dark" || stored === "light") {
      setThemeState(stored);
      document.documentElement.classList.toggle("dark", stored === "dark");
    }
  }, []);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    localStorage.setItem("catalystops-theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  const toast = useCallback((item: Omit<ToastItem, "id">) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { ...item, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const confirm = useCallback((opts: Omit<ConfirmState, "resolve">) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ ...opts, resolve });
    });
  }, []);

  const handleConfirmClose = (result: boolean) => {
    if (confirmState) {
      confirmState.resolve(result);
      setConfirmState(null);
    }
  };

  return (
    <AppContext.Provider value={{ theme, toggleTheme, setTheme, toast, confirm }}>
      {children}

      {/* Toast stack */}
      <div
        aria-live="polite"
        className="no-print fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="flex items-start gap-3 rounded-[12px] border border-border bg-card p-3.5 text-card-foreground shadow-sm"
          >
            {t.variant === "success" && (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#283322] dark:text-[#B8C5AD]" />
            )}
            {t.variant === "error" && (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#93000A] dark:text-[#DDB6A5]" />
            )}
            {t.variant === "info" && (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#795548] dark:text-[#DCC4AA]" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Confirmation dialog */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#382820]/45 p-4"
        >
          <div className="w-full max-w-md rounded-[12px] border border-border bg-card p-6 text-card-foreground shadow-md">
            <div className="flex items-start gap-3">
              <div
                className={`rounded-[8px] p-2 ${
                  confirmState.destructive
                    ? "bg-[#F6E5DE] text-[#5C2A1E] dark:bg-[#3D221C] dark:text-[#F2C9BC]"
                    : "bg-[#F4E9DC] text-[#46291E] dark:bg-[#36281F] dark:text-[#E8D2BA]"
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 className="font-editorial text-lg font-medium text-foreground">
                  {confirmState.title}
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                  {confirmState.description}
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handleConfirmClose(false)}
                className="rounded-[8px] border border-border bg-card px-3.5 py-2 text-[13px] font-semibold text-foreground transition-colors hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmClose(true)}
                className={`rounded-[8px] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors ${
                  confirmState.destructive
                    ? "bg-[#93000A] hover:bg-[#7A0008]"
                    : "bg-[#382820] hover:bg-[#795548]"
                }`}
              >
                {confirmState.confirmLabel || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
}
