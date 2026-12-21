import { CONTRACT_PRINT_FIELDS, type ContractPrintValues } from "@gopark/contracts";
export function fixturePrintValues():ContractPrintValues {
  const v=Object.fromEntries(Object.entries(CONTRACT_PRINT_FIELDS).map(([key,label])=>[key,`Тест: ${label}`])) as ContractPrintValues;
  Object.assign(v,{contractCity:"Каракол",driverLicenseNumber:"TEST-LICENSE-123",driverLicenseIssuedDate:"2020-02-10",contractNumber:"42",supplementNumber:"42",contractDate:"2026-12-04",signedDate:"2026-12-04",authorityDate:"2026-11-01",driverBirthDate:"1990-01-02",driverPassportIssuedDate:"2020-01-02",vehicleRegistrationDate:"2026-11-01",representativeName:"Тестов Создатель Сотрудникович",driverName:"Примеров Водитель Тестович",sellerName:"ОсОО «Тестовая компания»",reimbursement:"страхование 100 сом в день; GPS 10 сом в день"});
  return v;
}
