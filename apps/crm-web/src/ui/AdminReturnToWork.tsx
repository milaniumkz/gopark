import { QuickActionDialog } from "./QuickActionDialog";
import { useState } from "react";
import { postJson } from "../lib/api";
import { useAuth } from "./AuthContext";
export function AdminReturnToWork({ kind, id, onSaved }: {
    kind: "cars" | "drivers";
    id: string;
    onSaved: () => Promise<unknown>;
}) {
    const { session } = useAuth();
    const [open, setOpen] = useState(false), [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
    if (!["owner", "admin"].includes(session.requestUserRole) || session.customRoleKey)
        return null;
    async function save() { if (!reason.trim()) {
        setError("Укажите причину возврата в работу");
        return;
    } setBusy(true); setError(""); try {
        await postJson(`operational-status/${kind}/${id}/return-to-work`, { reason });
        await onSaved();
        setOpen(false);
        setReason("");
    }
    catch (e) {
        setError(e instanceof Error ? e.message : "Не удалось изменить статус");
    }
    finally {
        setBusy(false);
    } }
    return <div className="admin-status-control"><button type="button" onClick={() => setOpen(v => !v)}>Вернуть в работу</button>{open ? <QuickActionDialog title="Вернуть в работу" onClose={() => { if (!busy)
        setOpen(false); }}><div className="action-fields"><p>Текущий форс-мажор, простой или ограничение будут завершены. Связанные инциденты сохранятся в архиве и истории.</p><label className="field-group"><span>Причина изменения *</span><textarea required maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} aria-invalid={!!error && !reason.trim()}/></label>{error ? <p role="alert" className="directory-error">{error}</p> : null}<div className="toolbar"><button disabled={busy} onClick={() => void save()}>{busy ? "Сохраняем…" : "Подтвердить возврат"}</button><button disabled={busy} onClick={() => setOpen(false)}>Отмена</button></div></div></QuickActionDialog> : null}</div>;
}
