const ones=["","один","два","три","четыре","пять","шесть","семь","восемь","девять"];
const teens=["десять","одиннадцать","двенадцать","тринадцать","четырнадцать","пятнадцать","шестнадцать","семнадцать","восемнадцать","девятнадцать"];
const tens=["","","двадцать","тридцать","сорок","пятьдесят","шестьдесят","семьдесят","восемьдесят","девяносто"];
const hundreds=["","сто","двести","триста","четыреста","пятьсот","шестьсот","семьсот","восемьсот","девятьсот"];
export function russianPlural(n:number,forms:readonly string[]):string{const mod=n%100;return mod>=11&&mod<=14?forms[2]:n%10===1?forms[0]:n%10>=2&&n%10<=4?forms[1]:forms[2];}
export function russianNumber(n:number):string{
 if(!Number.isSafeInteger(n)||n<0||n>=1e12)throw Error("Число вне диапазона печатного договора");if(n===0)return"ноль";
 const groups:readonly (readonly string[])[]=[["","",""],["тысяча","тысячи","тысяч"],["миллион","миллиона","миллионов"],["миллиард","миллиарда","миллиардов"]];
 const out:string[]=[];
 for(let group=0;n>0;group++,n=Math.floor(n/1000)){
  const part=n%1000;if(!part)continue;const words:string[]=[];const h=Math.floor(part/100);if(h)words.push(hundreds[h]);const rem=part%100;
  if(rem>=10&&rem<=19)words.push(teens[rem-10]);else{if(rem>=20)words.push(tens[Math.floor(rem/10)]);if(rem%10)words.push(group===1&&rem%10<3?["","одна","две"][rem%10]:ones[rem%10]);}
  if(group)words.push(russianPlural(part,groups[group]));out.unshift(words.join(" "));
 }return out.join(" ");
}
export function moneyInRussian(amount:number):string{
 const cents=Math.round(amount*100);if(!Number.isSafeInteger(cents)||cents<0)throw Error("Некорректная сумма договора");const whole=Math.floor(cents/100);
 return `${russianNumber(whole)} ${russianPlural(whole,["сом","сома","сомов"])}${cents%100?` ${String(cents%100).padStart(2,"0")} тыйын`:""}`;
}
export function printedContractTerm(startDate:string,endDate:string|null):string{
 if(!endDate)return"";
 const start=new Date(`${startDate}T00:00:00Z`),end=new Date(`${endDate}T00:00:00Z`);end.setUTCDate(end.getUTCDate()+1);
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<start)return"";
 const anniversary=(months:number)=>{const first=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+months,1));const last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();first.setUTCDate(Math.min(start.getUTCDate(),last));return first;};
 let months=(end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth();if(anniversary(months)>end)months--;
 const days=Math.round((end.getTime()-anniversary(months).getTime())/86400000);
 return[months?`${months} (${russianNumber(months)}) ${russianPlural(months,["месяц","месяца","месяцев"])}`:"",days?`${days} (${russianNumber(days)}) ${russianPlural(days,["день","дня","дней"])}`:""].filter(Boolean).join(" ");
}
