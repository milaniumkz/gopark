import test from "node:test";
import assert from "node:assert/strict";
import {filterPeriodRows,inSectionPeriod} from "../src/lib/section-period.js";
import {excelRows} from "../src/lib/section-excel-format.js";
import {crmAccessMatrix,hasCrmAccess,hasCrmCapability} from "../src/lib/crm-access.js";
import * as XLSX from "xlsx";
test("period boundaries are inclusive and timestamps use the operating day",()=>{
 const p={from:"2026-12-10",to:"2026-12-12"};
 assert.ok(inSectionPeriod("2026-12-10",p));assert.ok(inSectionPeriod("2026-12-12",p));assert.ok(!inSectionPeriod("2026-12-13",p));
 assert.ok(inSectionPeriod("2026-12-09T20:00:00Z",p));assert.ok(!inSectionPeriod("2026-12-12T20:00:00Z",p));assert.ok(!inSectionPeriod(undefined,p));assert.ok(inSectionPeriod(undefined,{from:"",to:""}));
 assert.deepEqual(filterPeriodRows([{createdAt:"2026-12-01"},{createdAt:"2026-12-11"}],p,row=>row.createdAt),[{createdAt:"2026-12-11"}]);
});
test("Excel preserves numeric amounts, resolves visible names and treats user text as text",()=>{
 const rows=excelRows([{driverId:"d",carId:"c",contractId:"k",money:{amount:1200,currency:"KGS"},note:'=HYPERLINK("https://invalid.test")',beforeData:{password:"do-not-export",name:"Visible"},passwordHash:"private"}],{drivers:[{id:"d",fullName:"Тестовый Водитель"}],cars:[{id:"c",plateNumber:"TEST001",make:"BYD",model:"E2"}],contracts:[{id:"k",contractNumber:"42"}]});
 assert.equal(rows[0]["Сумма"],1200);assert.equal(rows[0]["Водитель"],"Тестовый Водитель");assert.equal(rows[0]["Номер договора"],"42");assert.ok(!JSON.stringify(rows).includes("do-not-export"));assert.ok(!JSON.stringify(rows).includes("private"));
 const sheet=XLSX.utils.json_to_sheet(rows);const key=Object.keys(sheet).find(key=>!key.startsWith("!")&&sheet[key].v===rows[0]["Комментарий"]);assert.ok(key);assert.equal(sheet[key!].t,"s");assert.equal(sheet[key!].f,undefined);
});
test("built-in admin can access all sections even with a stale restricted route configuration",()=>{
 for(const route of Object.keys(crmAccessMatrix) as (keyof typeof crmAccessMatrix)[])assert.ok(hasCrmAccess("admin",route,{admin:[]}));
 assert.ok(!hasCrmAccess("admin","payments",{custom:[]},"custom"));assert.ok(!hasCrmAccess("driver","users"));assert.ok(!hasCrmCapability("manager","create-car","regular"));assert.ok(hasCrmCapability("admin","approve-status-request"));
});
