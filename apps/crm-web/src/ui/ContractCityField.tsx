export function ContractCityField({value,onChange}:{value:string;onChange:(value:string)=>void}){
 return <label className="field-group"><span>Место составления договора *</span><input name="conclusionCity" required maxLength={100} value={value} onChange={e=>onChange(e.target.value)} placeholder="Например, Бишкек или Каракол" autoComplete="off"/></label>;
}
