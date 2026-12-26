import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

// A native dialog gives focus trapping and Escape handling for free.
export function Modal({ title, onClose, drawer, children }: {
  title: string; onClose: () => void; drawer?: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={`bg-white text-ink ${drawer
        ? "my-0 mr-0 ml-auto h-dvh max-h-dvh w-full max-w-lg"
        : "m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg rounded-xl"}`}
    >
      <header className="sticky top-0 flex items-center justify-between gap-3 border-b border-line bg-white px-5 py-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1"><X size={20} /></button>
      </header>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
