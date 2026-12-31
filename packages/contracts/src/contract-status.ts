/** Keep summary counters consistent with the existing contract list groups. */
export function matchesContractStatus(contract:{status:string},status:string):boolean{
 if(status==="all")return true;
 if(status==="bought_out")return contract.status==="closed";
 if(status==="terminated")return contract.status==="terminated"||contract.status==="defaulted";
 return contract.status===status;
}
