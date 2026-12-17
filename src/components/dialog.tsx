"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** The browser's own modal: it holds the focus, closes on Escape, and makes the rest of the page inert. */
export function Dialog({ open = true, onClose, label, className = "box shape", children }: {
  open?: boolean; onClose: () => void; label: string; className?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-label={label} className={className} onClose={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      {children}
    </dialog>
  );
}
