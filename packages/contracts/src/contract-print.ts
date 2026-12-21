/** Only these values may be substituted into editable legal text. */
export const CONTRACT_PRINT_FIELDS = {
  terminationNumber:"Номер соглашения о расторжении",terminationDate:"Дата соглашения о расторжении",terminationReason:"Основание расторжения",terminationPaymentDebt:"Долг по платежам договора, сом",terminationRepairDebt:"Долг по ремонту после ДТП, сом",terminationFineDebt:"Долг по штрафам, сом",terminationPaymentDebtWords:"Долг по платежам прописью",terminationRepairDebtWords:"Долг по ремонту прописью",terminationFineDebtWords:"Долг по штрафам прописью",terminationTotalDebt:"Общая задолженность по соглашению, сом",terminationTotalDebtWords:"Общая задолженность прописью",terminationPaymentDueDate:"Срок погашения задолженности",terminationReturnDate:"Срок возврата автомобиля",
  contractCity: "Место составления договора",
  contractNumber: "Номер договора", contractDate: "Дата договора", signedDate: "Дата подписания", supplementNumber: "Номер дополнительного соглашения",
  currentUserName: "ФИО пользователя, оформляющего документ",
  representativeName: "ФИО создателя договора", representativeDocument: "IDN представителя", representativeIssuer: "Кем выдан документ представителя (МКК)", authorityNumber: "Номер доверенности", authorityDate: "Дата доверенности",
  sellerName: "Наименование компании", sellerInn: "ИНН компании", sellerRegistration: "Регистрационный номер компании", sellerOkpo: "ОКПО компании", sellerAddress: "Юридический адрес компании",
  driverName: "ФИО водителя", driverInn: "ПИН / ИНН водителя", driverPassport: "Паспорт водителя (серия и номер)", driverIssuer: "Кем выдан паспорт водителя (МКК)", driverPhone: "Телефон водителя", relativeContact: "Контакт родственника",
  driverLicenseNumber: "Номер водительского удостоверения", driverLicenseIssuedDate: "Дата выдачи водительского удостоверения",
  driverBirthDate: "Дата рождения водителя", driverPassportIssuedDate: "Дата выдачи паспорта водителя", driverRegisteredAddress: "Адрес регистрации водителя", driverActualAddress: "Адрес проживания водителя",
  vehicleVin: "VIN автомобиля", vehicleYear: "Год выпуска", vehicleCategory: "Категория ТС", vehicleCountry: "Страна производства", vehicleChassisBody: "Номер шасси / кузова", vehicleColor: "Цвет", vehiclePower: "Мощность двигателя, л.с. / кВт", vehicleEngineType: "Тип двигателя", vehicleUnladenMass: "Масса без нагрузки, кг", vehicleRegistrationDocument: "Свидетельство о регистрации ТС", vehicleRegistrationDate: "Дата выдачи свидетельства ТС",
  principalAmount: "Стоимость автомобиля", principalAmountWords: "Стоимость прописью", dailyPayment: "Ежедневный платёж", dailyPaymentWords: "Платёж прописью", contractTerm: "Срок договора",
  vehicleMakeModel: "Марка и модель автомобиля", vehiclePlate: "Госномер автомобиля", reimbursement: "Возмещение страховки и GPS",
} as const;
export const OPTIONAL_CONTRACT_PRINT_FIELDS = ["driverRegisteredAddress", "driverActualAddress"] as const;
export function isOptionalContractPrintField(key: string): boolean { return (OPTIONAL_CONTRACT_PRINT_FIELDS as readonly string[]).includes(key); }
export type ContractPrintField = keyof typeof CONTRACT_PRINT_FIELDS;
export type ContractPrintValues = Record<ContractPrintField, string>;
export const REPRESENTATIVE_PROFILE_FIELDS = ["representativeDocument","representativeIssuer","authorityNumber","authorityDate"] as const;
export type RepresentativePrintProfile = Pick<ContractPrintValues, typeof REPRESENTATIVE_PROFILE_FIELDS[number]>;
export type ContractPrintEditableFields = Omit<ContractPrintValues, "currentUserName" | "contractCity" | "contractNumber" | "contractDate" | "representativeName" | "vehicleMakeModel" | "vehiclePlate" | "reimbursement" | "vehicleVin" | "principalAmount" | "principalAmountWords" | "dailyPayment" | "dailyPaymentWords" | "contractTerm">;
export type PrintNode = { type: string; text?: string; attrs?: Record<string, unknown>; marks?: {type:string;attrs?:Record<string,unknown>}[]; content?: PrintNode[] };
export type ContractPrintTemplate = { id: "purchase" | "handover" | "supplement" | "obligations" | "service" | "termination"; title: string; pages: PrintNode[] };
export type ContractPrintTemplateSet = { cityFieldsVersion?:1; revision: string; documents: ContractPrintTemplate[] };
export function requiredContractPrintFields(templates:ContractPrintTemplateSet,requireLicense=true):ContractPrintField[]{
 const keys=new Set<ContractPrintField>(requireLicense?["driverLicenseNumber","driverLicenseIssuedDate"]:[]);
 const collect=(node:PrintNode)=>{if(node.type==="printField"&&typeof node.attrs?.key==="string"&&node.attrs.key in CONTRACT_PRINT_FIELDS&&!isOptionalContractPrintField(node.attrs.key))keys.add(node.attrs.key as ContractPrintField);for(const child of node.content??[])collect(child);};
 for(const doc of templates.documents)for(const page of doc.pages)collect(page);
 return [...keys];
}
export type ContractPrintPreparation = {
  requiredFields?: ContractPrintField[];
  values: ContractPrintValues;
  canSaveProfile: boolean;
  saved: boolean;
  documentCount: number;
  documentTitles?: string[];
  templateRevision: string;
  documentVersion?:string|null;
};

export const COMPANY_PRINT_FIELDS=["sellerName","sellerInn","sellerRegistration","sellerOkpo","sellerAddress"] as const;
export type CompanyPrintProfile=Pick<ContractPrintValues,typeof COMPANY_PRINT_FIELDS[number]>;
export type OwnPrintProfile={representativeName:string;profile:RepresentativePrintProfile};
export const DRIVER_PRINT_PROFILE_FIELDS=["driverLicenseNumber","driverLicenseIssuedDate","driverName","driverInn","driverPassport","driverIssuer","relativeContact","driverBirthDate","driverPassportIssuedDate","driverRegisteredAddress","driverActualAddress"] as const;
export type DriverPrintProfile=Partial<Pick<ContractPrintValues,typeof DRIVER_PRINT_PROFILE_FIELDS[number]>>;
