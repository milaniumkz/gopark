import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./quick-action-dialog.css";
export function QuickActionDialog({ title, onClose, children }: {
    title: string;
    onClose: () => void;
    children: ReactNode;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
    return createPortal(<dialog ref={ref} className="quick-action-dialog" aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}><header><h3>{title}</h3><button type="button" onClick={onClose} aria-label="Закрыть окно">×</button></header>{children}</dialog>, document.body);
}
