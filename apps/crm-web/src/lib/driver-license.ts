import { getLocalDateOnly } from "./utils.js";
export function formatLicenseExperience(issued: string, today = getLocalDateOnly()): string {
  const date = new Date(`${issued}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(issued) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==issued) return "укажите дату выдачи";
  if (issued > today) return "дата выдачи не может быть в будущем";
  const end = new Date(`${today}T00:00:00Z`);
  let months=(end.getUTCFullYear()-date.getUTCFullYear())*12+end.getUTCMonth()-date.getUTCMonth();
  if (end.getUTCDate()<date.getUTCDate()) months--;
  if (months<1) return "менее месяца";
  const years=Math.floor(months/12), rest=months%12;
  return [years?`${years} г.`:"",rest?`${rest} мес.`:""].filter(Boolean).join(" ");
}
