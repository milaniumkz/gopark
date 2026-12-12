import type { ContractListItem, DriverListItem, VehicleListItem } from "@gopark/contracts";
export type IntakeDriverInput = {firstName:string;lastName:string;phone:string;companyName?:string;weeklyDayOff?:string;[key:string]:unknown};
export type IntakeCarInput = {vin:string;plateNumber:string;make:string;model:string;companyName?:string;[key:string]:unknown};
export type IntakeContractInput = {principalAmount:number;financedAmount:number;installmentAmount:number;startDate:string;endDate:string;[key:string]:unknown};
export type IntakePorts = {
  drivers:()=>Promise<DriverListItem[]>;cars:()=>Promise<VehicleListItem[]>;contracts:()=>Promise<ContractListItem[]>;
  updateDriver?:(id:string,input:IntakeDriverInput)=>Promise<DriverListItem>;
  updateCar?:(id:string,input:IntakeCarInput)=>Promise<VehicleListItem>;
  updateContract?:(id:string,input:IntakeContractInput)=>Promise<ContractListItem>;
  createDriver:(input:IntakeDriverInput)=>Promise<DriverListItem>;
  createCar:(input:IntakeCarInput)=>Promise<VehicleListItem>;
  createContract:(input:IntakeContractInput&{driverId:string;carId:string})=>Promise<ContractListItem>;
};
const key=(v:string)=>v.trim().replace(/\s+/g,"").toUpperCase();
const phone=(v:string)=>v.replace(/\D/g,"");
export function isValidIntakePhone(value:string):boolean{return /^\+?[\d() .-]+$/.test(value.trim())&&/^\d{9,15}$/.test(phone(value));}
/** Re-read persisted progress before every attempt, including after an uncertain network response. */
export async function saveContractIntake(input:{driver:IntakeDriverInput;car:IntakeCarInput;contract:IntakeContractInput;editing?:{contractId:string;driverId:string;carId:string}},ports:IntakePorts){
  if(!isValidIntakePhone(input.driver.phone))throw Error("Укажите корректный телефон водителя: от 9 до 15 цифр.");
  const [drivers,cars,contracts]=await Promise.all([ports.drivers(),ports.cars(),ports.contracts()]);
  if(input.editing){
    const existing=contracts.find(c=>c.id===input.editing!.contractId);
    if(!existing||existing.driverId!==input.editing.driverId||existing.carId!==input.editing.carId)throw Error("Не найден исходный договор для редактирования. Обновите страницу.");
    if(!ports.updateDriver||!ports.updateCar||!ports.updateContract)throw Error("Редактирование этой формы недоступно");
    const driver=await ports.updateDriver(input.editing.driverId,input.driver);
    const car=await ports.updateCar(input.editing.carId,input.car);
    const contract=await ports.updateContract(input.editing.contractId,input.contract);
    return {driver,car,contract,reusedDriver:true};
  }

  const matchedDrivers=drivers.filter(d=>phone(d.phone)===phone(input.driver.phone));
  if(matchedDrivers.length>1)throw Error("По этому телефону найдено несколько водителей. Выберите нужного в разделе «Договоры».");
  const existingDriver=matchedDrivers[0];
  if(existingDriver?.status==="terminated")throw Error("Водитель с этим телефоном расторгнут. Проверьте его карточку перед оформлением договора.");
  const company=input.car.companyName?.trim();
  if(existingDriver?.companyName&&company&&existingDriver.companyName.trim()!==company)throw Error("Водитель и автомобиль должны относиться к одной компании. Проверьте выбранную компанию.");
  const matches=cars.filter(c=>key(c.vin)===key(input.car.vin)||key(c.plateNumber)===key(input.car.plateNumber));
  const existingCar=matches[0];
  if(matches.length>1||existingCar&&(key(existingCar.vin)!==key(input.car.vin)||key(existingCar.plateNumber)!==key(input.car.plateNumber)))throw Error("VIN или госномер уже принадлежат другому автомобилю. Проверьте оба поля.");
  if(existingCar?.companyName&&company&&existingCar.companyName.trim()!==company)throw Error("Автомобиль уже записан в другой компании. Проверьте его карточку.");
  const active=existingCar?contracts.filter(c=>c.carId===existingCar.id&&c.status==="active"):[];
  if(active.length){
    const same=active.find(c=>c.driverId===existingDriver?.id&&c.startDate===input.contract.startDate&&c.endDate===input.contract.endDate&&c.financedAmount===input.contract.financedAmount&&c.installmentAmount===input.contract.installmentAmount);
    if(same)return{driver:existingDriver!,car:existingCar!,contract:same,reusedDriver:true};
    throw Error("На автомобиль уже есть действующий договор. Откройте его карточку; повторный договор не создан.");
  }
  if(existingCar&&existingCar.status!=="free")throw Error("Автомобиль уже занят или недоступен для выдачи. Проверьте его карточку.");
  if(existingDriver&&(existingDriver.weeklyDayOff??"")!==(input.driver.weeklyDayOff??""))throw Error("Выходной выбранного водителя отличается от указанного в форме. Укажите его действующий выходной и пересчитайте срок.");
  const driver=existingDriver??await ports.createDriver(input.driver);
  const car=existingCar??await ports.createCar(input.car);
  let contract:ContractListItem;
  try { contract=await ports.createContract({...input.contract,driverId:driver.id,carId:car.id}); }
  catch(error) { throw Error(`Не удалось подтвердить создание договора: ${error instanceof Error?error.message:"ошибка сервера"}. Водитель и автомобиль сохранены; повторное сохранение продолжит оформление без дублей.`); }
  return{driver,car,contract,reusedDriver:!!existingDriver};
}
