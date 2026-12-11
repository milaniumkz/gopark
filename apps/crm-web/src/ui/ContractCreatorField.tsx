import type { OwnPrintProfile } from "@gopark/contracts";
import { useApiQuery } from "../hooks/useApiQuery";
export function ContractCreatorField() {
  const own=useApiQuery<OwnPrintProfile>("contract-print-profiles/me");
  return <label className="field-group"><span>Создатель договора</span><input readOnly value={own.data?.representativeName??""} placeholder={own.error?"Не удалось загрузить ФИО":"Загрузка…"} title="Представитель GoPark определяется по аккаунту сотрудника, создающего договор"/>{own.error?<small role="alert">{own.error}</small>:null}</label>;
}
