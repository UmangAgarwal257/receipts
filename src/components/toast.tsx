"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, ExternalLink, Loader2, X, XCircle } from "lucide-react";
import { focus, cn } from "@/components/ui";

type Kind = "pending" | "success" | "error" | "info";
type Toast = { id: number; kind: Kind; title: string; body?: string; href?: string; hrefLabel?: string };
type Api = {
  push: (t: Omit<Toast, "id">) => number;
  update: (id: number, t: Partial<Omit<Toast, "id">>) => void;
  dismiss: (id: number) => void;
};

const Ctx = createContext<Api | null>(null);
let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const autoDismiss = useCallback(
    (id: number, kind: Kind) => {
      if (kind !== "pending") setTimeout(() => dismiss(id), kind === "error" ? 12_000 : kind === "info" ? 4_000 : 8_000);
    },
    [dismiss],
  );
  const push = useCallback<Api["push"]>(
    (t) => {
      const id = nextId++;
      setToasts((ts) => [...ts.slice(-3), { ...t, id }]);
      autoDismiss(id, t.kind);
      return id;
    },
    [autoDismiss],
  );
  const update = useCallback<Api["update"]>(
    (id, t) => {
      setToasts((ts) => ts.map((x) => (x.id === id ? { ...x, ...t } : x)));
      if (t.kind) autoDismiss(id, t.kind);
    },
    [autoDismiss],
  );
  const api = useMemo(() => ({ push, update, dismiss }), [push, update, dismiss]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 sm:items-end">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className="slip-in paper-lift pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-[3px] bg-paper p-4 text-ink"
          >
            {t.kind === "pending" && <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-fade" aria-hidden />}
            {t.kind === "success" && <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden />}
            {t.kind === "error" && <XCircle className="mt-0.5 size-5 shrink-0 text-stamp" aria-hidden />}
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t.title}</p>
              {t.body && <p className="mt-1 text-sm break-words text-fade">{t.body}</p>}
              {t.href && (
                <a href={t.href} target="_blank" rel="noreferrer" className={cn("mt-2 inline-flex items-center gap-1 rounded text-sm font-semibold text-ink underline underline-offset-4", focus)}>
                  {t.hrefLabel ?? "View on explorer"} <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className={cn("-m-2 grid size-10 shrink-0 place-items-center rounded-md text-fade hover:text-ink", focus)}>
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useToast outside ToastProvider");
  return c;
}
