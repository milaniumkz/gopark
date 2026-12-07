import { isValidIntakePhone } from "./contract-intake";
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
function mark(field: Field, invalid: boolean) {
  field.classList.toggle("form-field-invalid", invalid);
  if (invalid) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
  const label = field.closest("label");
  if (label) {
    if (invalid) label.dataset.validationError = field.validity.valueMissing || !field.value.trim() ? "Заполните это поле" : field instanceof HTMLInputElement && field.dataset.selectionRequired === "true" && !field.dataset.selectionValue ? "Выберите вариант из списка" : field instanceof HTMLInputElement && field.type === "tel" ? "Укажите телефон: от 9 до 15 цифр" : "Укажите корректное значение";
    else delete label.dataset.validationError;
  }
}
function check(field: Field) {
  field.setCustomValidity(field.required && !field.value.trim() ? "Заполните это поле" : field instanceof HTMLInputElement && field.dataset.selectionRequired === "true" && !field.dataset.selectionValue ? "Выберите вариант из списка" : field instanceof HTMLInputElement && field.type === "tel" && field.value.trim() && !isValidIntakePhone(field.value) ? "Укажите корректный телефон" : "");
  return field.validity.valid;
}
export function updateFormValidation(target: EventTarget | null) {
  if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) {
    if (target.classList.contains("form-field-invalid")) mark(target, target.willValidate && !check(target));
  }
}
export function validateFormFields(root: HTMLElement | null): boolean {
  if (!root) return false;
  let first: Field | undefined;
  for (const field of root.querySelectorAll<Field>("input,select,textarea")) {
    if (!field.willValidate) { mark(field, false); continue; }
    const valid = check(field);
    mark(field, !valid);
    if (!valid) first ??= field;
  }
  if (!first) return true;
  first.scrollIntoView({block:"center",behavior:"smooth"});
  first.focus({preventScroll:true});
  return false;
}

export function refreshFormValidation(root: HTMLElement | null) {
  root?.querySelectorAll<Field>(".form-field-invalid").forEach(updateFormValidation);
}
