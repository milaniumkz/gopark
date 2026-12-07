import type { DriverPrintProfile } from "@gopark/contracts";
export class UpdateDriverDto {
  printProfile?: DriverPrintProfile;
  middleName?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  nearestRelativePhone?: string;
  licenseNumber?: string;
  passportNumber?: string;
  companyName?: string | null;
  weeklyDayOff?: string | null;
  status?: string;
  riskStatus?: string;
}
