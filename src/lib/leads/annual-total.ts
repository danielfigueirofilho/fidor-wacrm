/** One expense as stored: the amount the lead typed, in cents. */
export interface AnnualExpense {
  periodicity: string;
  valueCents: number;
  installments: number | null;
}

/**
 * Annual cents for one expense.
 * Mensal × 12, Anual × 1, Parcelado = installment × count.
 * Any other periodicity counts once, so a new label does not drop the amount.
 * The same rules live in `lead_expense_annual_cents` (migration 074).
 */
export function expenseAnnualCents(expense: AnnualExpense): number {
  const value = expense.valueCents;
  switch (expense.periodicity) {
    case 'Mensal':
      return value * 12;
    case 'Anual':
      return value;
    case 'Parcelado':
      return value * (expense.installments ?? 0);
    default:
      return value;
  }
}

/** Annual total of one simulation, in cents. */
export function simulationAnnualCents(
  expenses: readonly AnnualExpense[]
): number {
  return expenses.reduce(
    (sum, expense) => sum + expenseAnnualCents(expense),
    0
  );
}
