import {countVehicleStatuses,matchesVehicleStatus} from "@gopark/contracts";
import { Injectable } from "@nestjs/common";
import type { DashboardOverview, DashboardSummary } from "@gopark/contracts";
import {
  makeCarRepository,
  makeDriverRepository,
  makeObligationRepository,
  makePaymentRepository,
  makePayoutRepository,
} from "../../common/application/repository.factory.js";
import type {
  CarRepository,
  DriverRepository,
  ObligationRepository,
  PaymentRepository,
  PayoutRepository,
} from "../../common/repositories/index.js";
import { DriverStatusRequestPolicyService } from "../mobile-read/driver-status-request-policy.service.js";

@Injectable()
export class DashboardService {
  private readonly driverRepository: DriverRepository = makeDriverRepository();
  private readonly carRepository: CarRepository = makeCarRepository();
  private readonly obligationRepository: ObligationRepository = makeObligationRepository();
  private readonly paymentRepository: PaymentRepository = makePaymentRepository();
  private readonly payoutRepository: PayoutRepository = makePayoutRepository();
  private readonly statusRequestPolicyService = new DriverStatusRequestPolicyService();

  async getSummary(companyName?: string | null): Promise<DashboardSummary> {
    const [drivers, cars, pendingPayouts] = await Promise.all([
      companyName ? this.driverRepository.listByCompany(companyName) : this.driverRepository.list(),
      companyName ? this.carRepository.listByCompany(companyName) : this.carRepository.list(),
      companyName ? this.payoutRepository.listByCompany(companyName) : this.payoutRepository.list(),
    ]);
    const scopedDrivers = drivers;
    const scopedCars = cars;
    const effectiveStatuses = await this.statusRequestPolicyService.getEffectiveCurrentStatuses(
      scopedDrivers.map((driver) => ({ id: driver.id, status: driver.status })),
      this.today(),
    );

    const workingDriverIds = this.getWorkingDriverIds(scopedCars, effectiveStatuses);
    const debtTotal = await this.obligationRepository.getTotalDebtByDrivers(workingDriverIds);

    return {
      activeDrivers: scopedDrivers.filter((item) => effectiveStatuses[item.id] === "active").length,
      activeCars: countVehicleStatuses(scopedCars).assigned,
      debtTotal,
      pendingPayouts: pendingPayouts.filter((item) => item.status === "requested").length,
    };
  }

  async getOverview(
    period: "today" | "week" | "month" | "year",
    companyName?: string | null,
    startDate?: string | null,
    endDate?: string | null,
  ): Promise<DashboardOverview> {
    const [scopedDrivers, scopedCars] = await Promise.all([
      companyName ? this.driverRepository.listByCompany(companyName) : this.driverRepository.list(),
      companyName ? this.carRepository.listByCompany(companyName) : this.carRepository.list(),
    ]);
    const effectiveStatuses = await this.statusRequestPolicyService.getEffectiveCurrentStatuses(
      scopedDrivers.map((driver) => ({ id: driver.id, status: driver.status })),
      this.today(),
    );
    const periodRange = this.getPeriodRange(period, startDate, endDate);
    const scopedDriverIds = scopedDrivers.map((driver) => driver.id);
    const [periodDebts, plannedPaymentBase, payments] = await Promise.all([
      this.statusRequestPolicyService.getEffectiveDebtPolicies(scopedDrivers,this.today(),Object.fromEntries(scopedDrivers.map(d=>[d.id,d.creditBalance??0])),periodRange),
      companyName
        ? this.obligationRepository.getTotalDueByCompanyInPeriod(companyName, periodRange.startDate, periodRange.endDate)
        : this.obligationRepository.getTotalDueByDriversInPeriod(scopedDriverIds, periodRange.startDate, periodRange.endDate),
      companyName ? this.paymentRepository.listByCompany(companyName) : this.paymentRepository.list(),
    ]);
    const periodPayments = payments
      .filter((item) => {
        const paymentDate = (item.paymentForDate ?? item.createdAt).slice(0, 10);
        return item.status === "succeeded" && paymentDate >= periodRange.startDate && paymentDate <= periodRange.endDate;
      });
    const actualPaymentBase=periodPayments.reduce((sum,item)=>sum+(item.amount??item.appliedAmount),0);
    const driverStatusCounts = scopedDrivers.reduce<Record<string, number>>((acc, item) => {
      const effectiveStatus = effectiveStatuses[item.id] ?? item.status;
      acc[effectiveStatus] = (acc[effectiveStatus] ?? 0) + 1;
      return acc;
    }, {});
    const fleet=countVehicleStatuses(scopedCars);

    return {
      plannedPayment: plannedPaymentBase,
      actualPayment: actualPaymentBase,
      debt: Object.values(periodDebts).reduce((sum,value)=>sum+value.currentDebt,0),
      overpayment: periodPayments.reduce((sum,item)=>sum+(item.unappliedAmount??0),0),
      drivers: {
        total: scopedDrivers.length,
        active: driverStatusCounts.active ?? 0,
        paid: new Set(periodPayments.filter(p=>p.appliedAmount>0).map(p=>p.driverId)).size,
        unpaid: Object.values(periodDebts).filter(p=>p.currentDebt>0).length,
        dayoff: driverStatusCounts.day_off ?? 0,
        vacation: driverStatusCounts.vacation ?? 0,
      },
      vehicles: {
        installment: fleet.assigned,
        office: fleet.office,
        customs: fleet.customs,
        accident: fleet.accident,
        idle: fleet.idle,
        writtenOff: fleet.written_off,
        sold: fleet.sold,
      },
    };
  }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private getPeriodRange(
    period: "today" | "week" | "month" | "year",
    startDate?: string | null,
    endDate?: string | null,
  ): { startDate: string; endDate: string } {
    if (this.isDateOnly(startDate)) {
      return {
        startDate,
        endDate: this.isDateOnly(endDate) ? endDate : startDate,
      };
    }

    const start = new Date(`${this.today()}T00:00:00.000Z`);
    const end = new Date(start);
    const days = period === "today" ? 0 : period === "week" ? 6 : period === "month" ? 29 : 364;
    end.setUTCDate(end.getUTCDate() + days);
    return {
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
    };
  }

  private isDateOnly(value?: string | null): value is string {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  }

  private getWorkingDriverIds(
    cars: Awaited<ReturnType<CarRepository["list"]>>,
    effectiveStatuses: Record<string, string>,
  ): string[] {
    return cars
      .filter((car) => (
        matchesVehicleStatus(car,"assigned")
        && !!car.assignedDriverId
        && effectiveStatuses[car.assignedDriverId] === "active"
      ))
      .map((car) => car.assignedDriverId as string);
  }
}
