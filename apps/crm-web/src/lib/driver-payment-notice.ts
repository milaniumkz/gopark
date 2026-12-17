import type { DriverDebtSummary } from "@gopark/contracts";
/** The first unpaid obligation can be a small remainder; it is not total arrears. */
export function getDriverPaymentNotice(debt: DriverDebtSummary) {
    if (debt.overdueDebt > 0) {
        return {
            title: "Общая просрочка", amount: debt.overdueDebt, overdue: true,
            from: debt.overdueSinceDate ?? debt.nextPaymentDate,
            to: debt.overdueUntilDate ?? null,
        };
    }
    return debt.nextPaymentAmount > 0 ? {
        title: "Ближайшее обязательство", amount: debt.nextPaymentAmount, overdue: false,
        from: debt.nextPaymentDate, to: null,
    } : null;
}
