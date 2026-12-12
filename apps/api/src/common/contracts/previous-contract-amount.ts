import { BadRequestException } from "@nestjs/common";
export function assertPreviousContractAmount(amount:number,previous:number|null):void {
  if(previous!==null && amount>previous)throw new BadRequestException(`Сумма договора по этому авто не может быть выше предыдущего договора: максимум ${previous}.`);
}
/** Issuance order is independent of the entered start date and driver. */
export async function previousContractAmount(client:any,carId:string,beforeContractId?:string):Promise<number|null>{
  const before=beforeContractId?await client.contract.findUnique({where:{id:beforeContractId},select:{createdAt:true,id:true}}):null;
  const previous=await client.contract.findFirst({where:{carId,...(before?{OR:[{createdAt:{lt:before.createdAt}},{createdAt:before.createdAt,id:{lt:before.id}}]}:{})},orderBy:[{createdAt:"desc"},{id:"desc"}],select:{principalAmount:true}});
  return previous?Number(previous.principalAmount):null;
}
