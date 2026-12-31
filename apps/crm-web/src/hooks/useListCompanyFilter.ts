import {useEffect,useState} from "react";
import {useSearchParams} from "react-router-dom";
export function useListCompanyFilter(fallback="all"){
 const [params]=useSearchParams();const state=useState(params.get("companyName")??fallback);
 useEffect(()=>{if(params.has("companyName"))state[1](params.get("companyName")||"all");},[params]);
 return state;
}
