import type { DriverPrintProfile } from "@gopark/contracts";
export interface CreateDriverDto {
  printProfile?: DriverPrintProfile;
  middleName?: string;
  firstName: string;
  lastName: string;
  phone: string;
  nearestRelativePhone?: string;
  licenseNumber?: string;
  passportNumber?: string;
  companyName?: string;
  weeklyDayOff?: string;
  managerId?: string;
}
