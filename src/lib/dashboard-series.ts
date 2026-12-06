import { reportBounds, vietnamDate, type ReportRange } from "@/lib/report-range";

export type RevenuePoint = { start: string; end: string; label: string; issued: number; collected: number };
export type DashboardCharts = { revenue: RevenuePoint[]; cases: { new: number; processing: number; completed: number; other: number } };

export function dashboardCharts(
  invoices: Array<{ id: string; total_amount: number; issued_at: string | null; created_at: string }>,
  payments: Array<{ invoice_id: string; amount: number; payment_date: string }>,
  cases: Array<{ status: string }>, range: ReportRange,
): DashboardCharts {
  const { startAt, endBefore } = reportBounds(range);
  const first = Date.parse(startAt), last = Date.parse(endBefore);
  const days = Math.round((last - first) / 86_400_000);
  const step = Math.ceil(days / 7);
  const revenue: RevenuePoint[] = [];
  for (let day = 0; day < days; day += step) {
    const start = vietnamDate(new Date(first + day * 86_400_000));
    const end = vietnamDate(new Date(Math.min(last, first + (day + step) * 86_400_000) - 1));
    revenue.push({ start, end, label: days > 366 ? start.slice(0, 7).split("-").reverse().join("/") : start.slice(5).split("-").reverse().join("/"), issued: 0, collected: 0 });
  }
  function bucket(date: string) {
    const time = Date.parse(date);
    return time >= first && time < last ? revenue[Math.floor((time - first) / (step * 86_400_000))] : null;
  }
  const ids = new Set(invoices.map(item => item.id));
  for (const invoice of invoices) { const point = bucket(invoice.issued_at || invoice.created_at); if (point) point.issued += Number(invoice.total_amount || 0); }
  for (const payment of payments) { const point = bucket(payment.payment_date); if (point && ids.has(payment.invoice_id)) point.collected += Number(payment.amount || 0); }
  const counts = { new: 0, processing: 0, completed: 0, other: 0 };
  for (const item of cases) {
    if (item.status === "new" || item.status === "processing" || item.status === "completed") counts[item.status]++;
    else counts.other++;
  }
  return { revenue, cases: counts };
}
