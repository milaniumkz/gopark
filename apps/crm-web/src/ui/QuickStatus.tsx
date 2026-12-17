import { useRef, useState } from "react";
import { postJson } from "../lib/api";
import { getLocalDateOnly } from "../lib/utils";
import { validateFormFields, updateFormValidation } from "../lib/form-validation";
import { useAuth } from "./AuthContext";
import { DateRangePicker } from "./DateRangePicker";
import { QuickActionDialog } from "./QuickActionDialog";
export function QuickStatus({ kind, id, onSaved }: {
    kind: "cars" | "drivers";
    id: string;
    onSaved: () => Promise<unknown>;
}) {
    const { session } = useAuth();
    const [open, setOpen] = useState(false), [status, setStatus] = useState(""), [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
    const today = getLocalDateOnly();
    const [from, setFrom] = useState(today), [to, setTo] = useState(today), [workshop, setWorkshop] = useState(""), [category, setCategory] = useState("repair");
    const [accident, setAccident] = useState({ location: "", occurredAt: today, fault: "", insurer: "", otherPlate: "", otherMake: "", otherModel: "" });
    const form = useRef<HTMLFormElement>(null);
    if (!["owner", "admin"].includes(session.requestUserRole) || session.customRoleKey)
        return null;
    const absence = ["day_off", "vacation", "force_majeure"].includes(status);
    const hasAccident = status === "accident" || status === "repair" && category !== "repair";
    const options = kind === "drivers" ? [["active", "Активен / вернуть в работу"], ["day_off", "Выходной"], ["vacation", "Отпросился"], ["force_majeure", "Форс-мажор"], ["idle", "Простой"], ["repair", "Ремонт / отправлен на СТО"], ["accident", "ДТП"], ["impound", "Штрафстоянка"]] : [["active", "Вернуть в работу"], ["free", "Свободен"], ["assigned", "На линии"], ["office", "В офисе"], ["customs", "На таможне"], ["idle", "Простой"], ["repair", "Ремонт / отправлен на СТО"], ["accident", "ДТП"], ["impound", "Штрафстоянка"], ["sold", "Продан"], ["written_off", "Списан"]];
    async function save() {
        if (!validateFormFields(form.current)) {
            setError("Заполните выделенные поля");
            return;
        }
        setBusy(true);
        setError("");
        try {
            if (["repair", "accident", "impound"].includes(status))
                await postJson(`mobile/manager/${kind === "cars" ? "vehicles" : "drivers"}/${id}/incidents`, { action: status, note: reason, ...(status === "repair" ? { serviceDetails: { workshop, repairCategory: category } } : {}), ...(hasAccident ? { accidentDetails: accident } : {}) });
            else
                await postJson(`operational-status/${kind}/${id}/status`, { status, reason, ...(absence ? { from, to } : {}) });
            await onSaved();
            setOpen(false);
            setStatus("");
            setReason("");
        }
        catch (e) {
            setError(e instanceof Error ? e.message : "Не удалось изменить статус");
        }
        finally {
            setBusy(false);
        }
    }
    return <><button type="button" onClick={() => setOpen(true)}>Статусы</button>{open ? <QuickActionDialog title="Изменить статус" onClose={() => { if (!busy)
            setOpen(false); }}><form ref={form} noValidate onChange={event => updateFormValidation(event.target)} onSubmit={event => { event.preventDefault(); void save(); }}>
  <label className="field-group"><span>Статус *</span><select required value={status} onChange={e => setStatus(e.target.value)}><option value="">Выберите статус</option>{options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
  <label className="field-group"><span>Причина *</span><textarea required maxLength={1000} value={reason} onChange={e => setReason(e.target.value)}/></label>
  {absence ? <div><p>Период статуса, включая сегодняшний день</p><DateRangePicker from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }}/></div> : null}
  {status === "repair" ? <><label className="field-group"><span>Цех *</span><select required value={workshop} onChange={e => setWorkshop(e.target.value)}><option value="">Выберите цех</option><option value="main">Основной</option><option value="body">Малярный</option><option value="both">Оба цеха</option></select></label><label className="field-group"><span>Вид обращения *</span><select value={category} onChange={e => setCategory(e.target.value)}><option value="repair">Ремонт</option><option value="accident">ДТП</option><option value="accident_repair">ДТП и ремонт</option></select></label></> : null}
  {hasAccident ? <><h4>Данные ДТП</h4>{[["location", "Место ДТП"], ["occurredAt", "Дата ДТП"], ["otherPlate", "Госномер второго участника"], ["otherMake", "Марка второго участника"], ["otherModel", "Модель второго участника"]].map(([key, label]) => <label key={key} className="field-group"><span>{label} *</span><input required type={key === "occurredAt" ? "date" : "text"} max={key === "occurredAt" ? today : undefined} value={accident[key as keyof typeof accident]} onChange={e => setAccident(old => ({ ...old, [key]: e.target.value }))}/></label>)}<label className="field-group"><span>Виновник *</span><select required value={accident.fault} onChange={e => setAccident(old => ({ ...old, fault: e.target.value }))}><option value="">Выберите</option><option value="driver">Наш водитель</option><option value="other">Второй участник</option><option value="both">Оба участника</option><option value="unknown">Не установлен</option></select></label><label className="field-group"><span>Страховая *</span><select required value={accident.insurer} onChange={e => setAccident(old => ({ ...old, insurer: e.target.value }))}><option value="">Выберите</option><option value="gosstrakh">Госстрах</option><option value="nsk">НСК</option><option value="alma">Алма</option></select></label></> : null}
  {status && !["repair", "accident", "impound"].includes(status) ? <p>Текущие ограничения будут завершены с сохранением истории. Назначения и действующие договоры не будут разорваны автоматически.</p> : null}
  {error ? <p role="alert" className="directory-error">{error}</p> : null}<div className="toolbar"><button disabled={busy} type="submit">{busy ? "Сохраняем…" : "Применить статус"}</button><button disabled={busy} type="button" onClick={() => setOpen(false)}>Отмена</button></div>
 </form></QuickActionDialog> : null}</>;
}
