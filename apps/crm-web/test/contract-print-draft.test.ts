import assert from "node:assert/strict";
import test from "node:test";
import type { ContractPrintValues } from "@gopark/contracts";
import {contractPrintDraftKey,saveContractPrintDraft,contractPrintDraftChanges,clearContractPrintDraft} from "../src/lib/contract-print-draft.js";
test("returning to an existing contract preserves pending requisites across financial edits",()=>{
 const base={driverIssuer:"Old",driverActualAddress:"Address",principalAmount:"1000",contractDate:"2026-12-01"} as ContractPrintValues;
 const key=contractPrintDraftKey("manager","employee","contract");
 saveContractPrintDraft(key,base,{...base,driverIssuer:"New",driverActualAddress:"",principalAmount:"9999"});
 assert.deepEqual(contractPrintDraftChanges(key,{...base,principalAmount:"2000",contractDate:"2026-12-02"}),{driverIssuer:"New",driverActualAddress:""});
 assert.deepEqual(contractPrintDraftChanges(key,{...base,driverIssuer:"Updated elsewhere"}),{driverActualAddress:""});
 assert.deepEqual(contractPrintDraftChanges(contractPrintDraftKey("manager","other","contract"),base),{});
 clearContractPrintDraft(key);
 assert.deepEqual(contractPrintDraftChanges(key,base),{});
});
