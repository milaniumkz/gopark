/** Only these values may be substituted into editable legal text. */
export const CONTRACT_PRINT_FIELDS = {
  contractNumber: "Номер договора", contractDate: "Дата договора", signedDate: "Дата подписания", supplementNumber: "Номер дополнительного соглашения",
  representativeName: "ФИО создателя договора", representativeDocument: "IDN представителя", representativeIssuer: "Кем выдан документ представителя (МКК)", authorityNumber: "Номер доверенности", authorityDate: "Дата доверенности",
  sellerName: "Наименование компании", sellerInn: "ИНН компании", sellerRegistration: "Регистрационный номер компании", sellerOkpo: "ОКПО компании", sellerAddress: "Юридический адрес компании",
  driverName: "ФИО водителя", driverInn: "ПИН / ИНН водителя", driverPassport: "Паспорт водителя (серия и номер)", driverIssuer: "Кем выдан паспорт водителя (МКК)", driverPhone: "Телефон водителя", relativeContact: "Контакт родственника",
  vehicleMakeModel: "Марка и модель автомобиля", vehiclePlate: "Госномер автомобиля", reimbursement: "Возмещение страховки и GPS",
} as const;
export type ContractPrintField = keyof typeof CONTRACT_PRINT_FIELDS;
export type ContractPrintValues = Record<ContractPrintField, string>;
export const REPRESENTATIVE_PROFILE_FIELDS = ["representativeDocument","representativeIssuer","authorityNumber","authorityDate"] as const;
export type RepresentativePrintProfile = Pick<ContractPrintValues, typeof REPRESENTATIVE_PROFILE_FIELDS[number]>;
export type ContractPrintEditableFields = Omit<ContractPrintValues, "contractNumber" | "contractDate" | "representativeName" | "vehicleMakeModel" | "vehiclePlate" | "reimbursement">;
export type PrintNode = { type: string; text?: string; attrs?: Record<string, unknown>; marks?: {type:string}[]; content?: PrintNode[] };
export type ContractPrintTemplate = { id: "supplement" | "obligations" | "service"; title: string; pages: PrintNode[] };
export type ContractPrintTemplateSet = { revision: string; documents: ContractPrintTemplate[] };
export type ContractPrintPreparation = {
  values: ContractPrintValues;
  canSaveProfile: boolean;
  saved: boolean;
  templateRevision: string;
};
