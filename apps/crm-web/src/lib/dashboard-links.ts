/** A dashboard card opens its full scoped list, rather than a remembered subset. */
export function dashboardListHref(path:string,company:string){
 const [pathname,query=""]=path.split("?");const params=new URLSearchParams(query);
 params.set("source","dashboard");params.set("companyName",company);
 return `${pathname}?${params}`;
}
export function dashboardNavigationPeriod(search:string){
 const p=new URLSearchParams(search);if(p.get("source")!=="dashboard")return null;
 const from=p.get("paymentDateFrom")??p.get("dueDateFrom")??"";
 return{from,to:p.get("paymentDateTo")??p.get("dueDateTo")??from};
}
