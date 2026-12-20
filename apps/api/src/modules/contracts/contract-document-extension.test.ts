import test from "node:test";
import assert from "node:assert/strict";
import { completeContractPrintTemplates, DEFAULT_CONTRACT_PRINT_TEMPLATES, moneyInRussian, printedContractTerm, russianNumber } from "@gopark/contracts";
import { validatePrintValues } from "./contract-print.service.js";
import { fixturePrintValues } from "./contract-print.fixture.js";
import { normalizeDriverPrintProfile, assertDriverLicenseProfile } from "../../common/contracts/driver-print-profile.js";
import { defaultCompanyPrintProfile, readPrintProfile } from "./contract-print-profiles.service.js";
test("new primary contract and handover are added without replacing existing customer legal edits",()=>{
 const legacy=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);legacy.documents=legacy.documents.filter(d=>!["purchase","handover","termination"].includes(d.id));legacy.documents[0].pages[0].content!.push({type:"paragraph",content:[{type:"text",text:"Изменённое клиентом условие"}]});legacy.revision="customer-edition";
 const expanded=completeContractPrintTemplates(legacy);assert.deepEqual(expanded.documents.map(d=>d.id),["purchase","handover","service","supplement","obligations","termination"]);assert.equal(expanded.revision,"customer-edition");assert.deepEqual(expanded.documents[2],legacy.documents[0]);assert.equal(legacy.documents.length,3);
 const values=fixturePrintValues();delete (values as any).vehicleVin;assert.doesNotThrow(()=>validatePrintValues(values,legacy));assert.throws(()=>validatePrintValues(values,expanded),/VIN/);
});
test("money and inclusive calendar terms are derived rather than copied from the paper example",()=>{
 assert.equal(russianNumber(1512000),"один миллион пятьсот двенадцать тысяч");assert.equal(russianNumber(1400),"одна тысяча четыреста");assert.equal(moneyInRussian(2300),"две тысячи триста сомов");assert.equal(moneyInRussian(1.5),"один сом 50 тыйын");assert.equal(printedContractTerm("2026-12-04","2028-04-23"),"16 (шестнадцать) месяцев 20 (двадцать) дней");
});
test("profile inputs accept only documented fields and valid dates",()=>{
 assert.deepEqual(normalizeDriverPrintProfile({driverInn:" 00000000000000 ",password:"secret"}),{driverInn:"00000000000000"});assert.throws(()=>normalizeDriverPrintProfile({driverBirthDate:"2026-02-30"}),/дат/);assert.deepEqual(readPrintProfile({representativeIssuer:" МКК тест ",representativeName:"Forged"},["representativeIssuer"]),{representativeIssuer:"МКК тест"});
});

test("company defaults do not reuse GoPark legal identifiers for a different company",()=>{
 assert.equal(defaultCompanyPrintProfile("GO PARK").sellerInn,"02604202410294");assert.equal(defaultCompanyPrintProfile("GoPark Service").sellerInn,"");assert.equal(defaultCompanyPrintProfile("Другая компания").sellerName,"Другая компания");
});

test("registration and residence addresses are optional in print, but required identity data remains protected",()=>{
 const values={...fixturePrintValues(),driverRegisteredAddress:"",driverActualAddress:""};
 assert.doesNotThrow(()=>validatePrintValues(values));
 assert.throws(()=>validatePrintValues({...values,driverInn:""}),/ПИН/);
 assert.doesNotThrow(()=>assertDriverLicenseProfile(values));
 assert.throws(()=>assertDriverLicenseProfile({...values,driverLicenseNumber:" "}),/номер водительского/);
 assert.throws(()=>assertDriverLicenseProfile({...values,driverLicenseIssuedDate:""}),/дату выдачи/);
 assert.throws(()=>assertDriverLicenseProfile({...values,driverLicenseIssuedDate:"2020-02-30"}),/дату выдачи/);
 assert.throws(()=>assertDriverLicenseProfile({...values,driverLicenseIssuedDate:"2999-01-01"}),/в будущем/);
 const legacy={...values};delete (legacy as any).driverLicenseNumber;delete (legacy as any).driverLicenseIssuedDate;
 assert.doesNotThrow(()=>validatePrintValues(legacy));
});

test("untouched legacy handover caption becomes a right block without overwriting custom alignment",()=>{
 const legacy=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);const header=legacy.documents.find(d=>d.id==="handover")!.pages[0].content![0]!;delete header.attrs;
 const upgraded=completeContractPrintTemplates(legacy);assert.equal(upgraded.documents.find(d=>d.id==="handover")!.pages[0].content![0]!.attrs?.blockWidth,50);assert.equal(header.attrs,undefined);
 header.attrs={textAlign:"center"};const custom=completeContractPrintTemplates(legacy);assert.deepEqual(custom.documents.find(d=>d.id==="handover")!.pages[0].content![0]!.attrs,{textAlign:"center"});
});
