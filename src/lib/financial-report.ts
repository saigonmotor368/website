import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { reportBounds, type ReportRange } from "@/lib/report-range";
import { dashboardCharts } from "@/lib/dashboard-series";

// Paginate with a stable key: Supabase's per-request row cap must not truncate totals.
export async function reportRows<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await query(from, from + 499);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < 500) return rows;
  }
}

type Invoice = { id: string; total_amount: number; issued_at: string | null; created_at: string };
type Payment = { invoice_id: string; amount: number; payment_date: string };
export function calculatePeriodFinancials(invoices: Invoice[], payments: Payment[], approvedCosts: number, range: ReportRange) {
  const { startAt, endBefore } = reportBounds(range);
  const inRange = (date: string) => date >= startAt && date < endBefore;
  const validIds = new Set(invoices.map(invoice => invoice.id));
  const periodInvoices = invoices.filter(invoice => inRange(new Date(invoice.issued_at || invoice.created_at).toISOString()));
  const paidByInvoice = new Map<string, number>();
  let collectedMoney = 0;
  for (const payment of payments) {
    if (!validIds.has(payment.invoice_id)) continue;
    const date = new Date(payment.payment_date).toISOString();
    if (inRange(date)) collectedMoney += Number(payment.amount || 0);
    if (date < endBefore) paidByInvoice.set(payment.invoice_id, (paidByInvoice.get(payment.invoice_id) || 0) + Number(payment.amount || 0));
  }
  const issuedRevenue = periodInvoices.reduce((sum, invoice) => sum + Number(invoice.total_amount || 0), 0);
  const pendingDebt = periodInvoices.reduce((sum, invoice) => sum + Math.max(0, Number(invoice.total_amount || 0) - (paidByInvoice.get(invoice.id) || 0)), 0);
  return { issuedRevenue, collectedMoney, pendingDebt, approvedCosts, netProfit: Math.max(0, issuedRevenue - approvedCosts) };
}

export async function periodFinancialReport(range: ReportRange) {
  const admin = getSupabaseAdmin();
  const { startAt, endBefore } = reportBounds(range);
  const [invoices, payments, costs, cases, quotes] = await Promise.all([
    reportRows<Invoice>((from, to) => admin.from("invoices").select("id,total_amount,issued_at,created_at").eq("status", "issued").order("id").range(from, to)),
    reportRows<Payment>((from, to) => admin.from("payments").select("invoice_id,amount,payment_date").lt("payment_date", endBefore).order("id").range(from, to)),
    reportRows<{ amount: number }>((from, to) => admin.from("case_costs").select("amount").eq("status", "approved").gte("incurred_date", range.start).lte("incurred_date", range.end).order("id").range(from, to)),
    reportRows<{ status: string }>((from, to) => admin.from("cases").select("status").gte("received_at", startAt).lt("received_at", endBefore).order("id").range(from, to)),
    admin.from("quotes").select("id", { count: "exact", head: true }).is("data->>_entity_type", null).gte("created_at", startAt).lt("created_at", endBefore),
  ]);
  if (quotes.error) throw new Error(quotes.error.message);
  const metrics = {
    ...calculatePeriodFinancials(invoices, payments, costs.reduce((sum, cost) => sum + Number(cost.amount || 0), 0), range),
    totalQuotes: quotes.count || 0,
    activeCases: cases.filter(item => item.status === "new" || item.status === "processing").length,
    completedCases: cases.filter(item => item.status === "completed").length,
  };
  return { metrics, charts: dashboardCharts(invoices, payments, cases, range) };
}

export async function periodFinancialMetrics(range: ReportRange) { return (await periodFinancialReport(range)).metrics; }
