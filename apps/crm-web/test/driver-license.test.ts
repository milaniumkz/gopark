import assert from "node:assert/strict";
import test from "node:test";
import { formatLicenseExperience } from "../src/lib/driver-license.js";
test("license experience counts complete months and years from issuance",()=>{
 assert.equal(formatLicenseExperience("2020-02-10","2026-02-09"),"5 г. 11 мес.");
 assert.equal(formatLicenseExperience("2020-02-10","2026-02-10"),"6 г.");
 assert.equal(formatLicenseExperience("2026-01-31","2026-02-28"),"менее месяца");
 assert.equal(formatLicenseExperience("2020-02-29","2024-02-29"),"4 г.");
 assert.equal(formatLicenseExperience("2026-02-30","2026-03-01"),"укажите дату выдачи");
 assert.equal(formatLicenseExperience("","2026-03-01"),"укажите дату выдачи");
 assert.equal(formatLicenseExperience("2026-03-02","2026-03-01"),"дата выдачи не может быть в будущем");
});
