import { BadRequestException, Injectable } from "@nestjs/common";
import type { ReportsOverview } from "@gopark/contracts";
import {
  makeDriverRepository,
  makeIncidentRepository,
  makeObligationRepository,
  makeOutboxRepository,
  makePayoutRepository,
} from "../../common/application/repository.factory.js";
import type {
  DriverRepository,
  IncidentRepository,
  ObligationRepository,
  OutboxRepository,
  PayoutRepository,
} from "../../common/repositories/index.js";

@Injectable()
export class ReportsService {
  private readonly driverRepository: DriverRepository = makeDriverRepository();
  private readonly obligationRepository: ObligationRepository = makeObligationRepository();
  private readonly payoutRepository: PayoutRepository = makePayoutRepository();
  private readonly outboxRepository: OutboxRepository = makeOutboxRepository();
  private readonly incidentRepository: IncidentRepository = makeIncidentRepository();

  async getOverview(companyName?: string | null,from?:string,to?:string): Promise<ReportsOverview> {
    const [drivers, incidents, payouts, outboxEvents] = await Promise.all([
      companyName ? this.driverRepository.listByCompany(companyName) : this.driverRepository.list(),
      companyName ? this.incidentRepository.listByCompany(companyName) : this.incidentRepository.list(),
      companyName ? this.payoutRepository.listByCompany(companyName) : this.payoutRepository.list(),
      companyName ? this.outboxRepository.listByCompany(companyName) : this.outboxRepository.list(),
    ]);
    const scopedDrivers = drivers;
    for(const value of [from,to])if(value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))throw new BadRequestException("Укажите корректный период");
    if(from&&to&&from>to)throw new BadRequestException("Дата от не может быть позже даты до");
    const matches=(value?:string|null)=>!from&&!to||!!value&&(!from||value.slice(0,10)>=from)&&(!to||value.slice(0,10)<=to);
    const period=from||to?{startDate:from||"1970-01-01",endDate:to||"9999-12-31"}:null;
    if(period){
      const driverIds=drivers.map(d=>d.id);
      const [due,paid,policies]=await Promise.all([
        this.obligationRepository.getTotalDueByDriversInPeriod(driverIds,period.startDate,period.endDate),
        this.obligationRepository.getTotalPaidByDriversInPeriod(driverIds,period.startDate,period.endDate),
        this.obligationRepository.getBasePolicies?.(drivers,new Date().toISOString().slice(0,10),period),
      ]);
      return {collectionRatePercent:due===0?0:Math.round(paid/due*100),overdueDebtTotal:Object.values(policies??{}).reduce((sum,p)=>sum+p.overdueDebt,0),openIncidentsCount:incidents.filter(i=>i.status==="open"&&matches(i.occurredAt)).length,requestedPayoutsCount:payouts.filter(p=>p.status==="requested"&&matches(p.createdAt)).length,pendingOutboxCount:outboxEvents.filter(e=>e.status==="pending"&&matches(e.createdAt)).length};
    }

    const openIncidentsCount = incidents.filter((item) => item.status === "open").length;
    const requestedPayoutsCount = payouts.filter((item) => item.status === "requested").length;
    const pendingOutboxCount = outboxEvents.filter((item) => item.status === "pending").length;

    const [totalDue, totalPaid, overdueDebtTotal] = await Promise.all([
      companyName ? this.obligationRepository.getTotalDueByCompany(companyName) : this.obligationRepository.getTotalDueByDrivers(scopedDrivers.map((item) => item.id)),
      companyName ? this.obligationRepository.getTotalPaidByCompany(companyName) : this.obligationRepository.getTotalPaidByDrivers(scopedDrivers.map((item) => item.id)),
      companyName ? this.obligationRepository.getOverdueAmountByCompany(companyName) : this.obligationRepository.getOverdueAmountByDrivers(scopedDrivers.map((item) => item.id)),
    ]);

    return {
      collectionRatePercent: totalDue === 0 ? 0 : Math.round((totalPaid / totalDue) * 100),
      overdueDebtTotal,
      requestedPayoutsCount,
      openIncidentsCount,
      pendingOutboxCount,
    };
  }
}
