"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ReportRangeFilter from "./components/ReportRangeFilter";
import { IconCases, IconCosts, IconInvoices, IconQuotes, IconServices } from "./components/QuanlyIcons";
import { reportPreset, reportQuery } from "@/lib/report-range";
import type { DashboardCharts } from "@/lib/dashboard-series";
import styles from "./dashboard.module.css";

type Metrics = { totalQuotes: number; activeCases: number; completedCases: number; issuedRevenue: number; collectedMoney: number; pendingDebt: number; approvedCosts: number; netProfit: number };
type Quote = { id: string; quote_number: string; customer_name: string; total_amount: number; created_at: string; status: string };
type Case = { id: string; case_number: string; customer: { name: string }; status: string; final_amount: number; received_at: string; created_at: string };
type DashboardData = { metrics: Metrics; charts?: DashboardCharts; recentQuotes: Quote[]; recentCases: Case[] };
const money = (value: number) => value.toLocaleString("vi-VN") + " ₫";
const shortMoney = (value: number) => value >= 1_000_000_000 ? (value / 1_000_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 2 }) + " tỷ ₫" : money(value);
const dayLabel = (date: string) => date.split("-").reverse().join("/");
const chartAmount = (value: number) => value >= 1_000_000_000 ? `${(value / 1_000_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tỷ` : value >= 1_000_000 ? `${(value / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}tr` : value >= 1000 ? `${(value / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 0 })}k` : value.toLocaleString("vi-VN");

function RevenueChart({ charts }: { charts: DashboardCharts }) {
  const [selected, setSelected] = useState<number | null>(null);
  const points = charts.revenue;
  const max = Math.max(0, ...points.flatMap(point => [point.issued, point.collected]));
  const scale = max > 0 ? Math.ceil(max / (10 ** Math.floor(Math.log10(max)))) * (10 ** Math.floor(Math.log10(max))) : 1;
  const point = selected === null ? null : points[selected];
  return <section className={styles.panel} aria-labelledby="revenue-chart-title">
    <div className={styles.panelHead}><div><p className={styles.eyebrow}>DÒNG TIỀN</p><h2 id="revenue-chart-title">Doanh thu & thực thu</h2></div><span className={styles.chartBadge}><IconInvoices /></span></div>
    <div className={styles.legend}><span><i className={styles.revenueDot} />Phát hành</span><span><i className={styles.cashDot} />Thực thu</span><small>Đơn vị: ₫</small></div>
    {max === 0 ? <div className={styles.emptyChart}><IconInvoices /><strong>Chưa có doanh thu trong kỳ</strong><span>Biểu đồ sẽ xuất hiện khi có phiếu phát hành hoặc khoản thu.</span></div> : <>
      <div className={styles.chart} role="group" aria-label="Biểu đồ doanh thu theo thời gian. Chọn một cột để xem số tiền.">
        <div className={styles.axis} aria-hidden="true"><span>{chartAmount(scale)}</span><span>{chartAmount(scale / 2)}</span><span>0</span></div>
        <div className={styles.plot}>
          <div className={styles.gridLines} aria-hidden="true"><i /><i /><i /></div>
          <div className={styles.bars}>{points.map((item, index) => <button key={item.start} type="button" aria-pressed={selected === index} className={styles.bucket} onClick={() => setSelected(index)} aria-label={`${dayLabel(item.start)} đến ${dayLabel(item.end)}: phát hành ${money(item.issued)}, thực thu ${money(item.collected)}`}>
            <span className={styles.barPair}><span className={styles.issuedBar} style={{ height: `${item.issued / scale * 100}%` }} /><span className={styles.collectedBar} style={{ height: `${item.collected / scale * 100}%` }} /></span>
            <span className={styles.tick}>{item.label}</span>
          </button>)}</div>
        </div>
      </div>
      <div className={styles.chartDetail} aria-live="polite">{point ? <><span>{dayLabel(point.start)} – {dayLabel(point.end)}</span><strong>Phát hành {money(point.issued)} · Thu {money(point.collected)}</strong></> : <span>Chạm vào cột để xem số tiền từng giai đoạn.</span>}</div>
      <details className={styles.chartTable}><summary>Xem bảng số liệu</summary><div><table><caption>Doanh thu và thực thu trong kỳ (₫)</caption><thead><tr><th>Khoảng ngày</th><th>Phát hành</th><th>Thực thu</th></tr></thead><tbody>{points.map(item => <tr key={item.start}><th>{dayLabel(item.start)} – {dayLabel(item.end)}</th><td>{money(item.issued)}</td><td>{money(item.collected)}</td></tr>)}</tbody></table></div></details>
    </>}
  </section>;
}

function CaseChart({ charts, quotes }: { charts: DashboardCharts; quotes: number }) {
  const rows = [{ name: "Mới tiếp nhận", count: charts.cases.new, color: "#e6ad50" }, { name: "Đang xử lý", count: charts.cases.processing, color: "#669bd2" }, { name: "Hoàn thành", count: charts.cases.completed, color: "#258569" }, ...(charts.cases.other ? [{ name: "Khác", count: charts.cases.other, color: "#abb8b1" }] : [])];
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  let angle = 0;
  const stops = rows.map(row => { const from = angle; angle += total ? row.count / total * 360 : 0; return `${row.color} ${from}deg ${angle}deg`; }).join(",");
  return <section className={styles.panel} aria-labelledby="case-chart-title">
    <div className={styles.panelHead}><div><p className={styles.eyebrow}>TIẾN ĐỘ CÔNG VIỆC</p><h2 id="case-chart-title">Hồ sơ trong kỳ</h2></div><Link href="/quanly/cases" className={styles.textLink}>Xem tất cả ↗</Link></div>
    <div className={styles.caseChart}>
      <div className={styles.donut} role="img" aria-label={`${total} hồ sơ: ${rows.map(row => `${row.count} ${row.name.toLowerCase()}`).join(", ")}`} style={{ background: total ? `conic-gradient(${stops})` : "#e9eeeb" }}><div><strong>{total}</strong><span>hồ sơ</span></div></div>
      <div className={styles.caseLegend}>{rows.map(row => <div key={row.name}><span><i style={{ background: row.color }} />{row.name}</span><strong>{row.count}</strong></div>)}</div>
    </div>
    <Link href="/quanly/quotes" className={styles.quoteCount}><IconQuotes /><span><strong>{quotes}</strong> báo giá đã tạo trong kỳ</span><span aria-hidden="true">→</span></Link>
    {!total && <p className={styles.zeroNote}>Chưa có hồ sơ tiếp nhận trong khoảng ngày này.</p>}
  </section>;
}

export default function QuanlyDashboardPage() {
  const [range, setRange] = useState(() => reportPreset());
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [tab, setTab] = useState<"cases" | "quotes">("cases");
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/internal/dashboard?${reportQuery(range)}`, { cache: "no-store", signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error("Không thể tải tổng quan. Anh vui lòng thử lại."); return response.json(); })
      .then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Không thể kết nối."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [range, refresh]);
  const available = !loading && !error && data;
  const periodName = reportQuery(range) === reportQuery(reportPreset()) ? "Tháng này" : reportQuery(range) === reportQuery(reportPreset("last-month")) ? "Tháng trước" : "Khoảng ngày";
  const cards = [
    { label: "Doanh thu phát hành", value: data?.metrics.issuedRevenue, hint: "Theo ngày phát hành", tone: styles.blue, Icon: IconInvoices },
    { label: "Tiền thực thu", value: data?.metrics.collectedMoney, hint: "Theo ngày thanh toán", tone: styles.green, Icon: IconCosts },
    { label: "Chi phí đã duyệt", value: data?.metrics.approvedCosts, hint: "Theo ngày phát sinh", tone: styles.peach, Icon: IconServices },
    { label: "Lợi nhuận gộp", value: data?.metrics.netProfit, hint: "Doanh thu − chi phí duyệt", tone: styles.violet, Icon: IconQuotes },
  ];
  return <div className={styles.dashboard} aria-busy={loading}>
    <header className={styles.header}><div><p className={styles.eyebrow}>SAIGON MOTOR</p><h1>Tổng quan</h1></div><Link href="/quanly/costs" className={styles.reportLink}>Báo cáo chi tiết <span aria-hidden="true">↗</span></Link></header>
    <details className={styles.period}><summary aria-label="Chọn thời gian báo cáo"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 11h18" /></svg><strong>{periodName}</strong><small>{dayLabel(range.start)} – {dayLabel(range.end)}</small></span><span aria-hidden="true">⌄</span></summary><ReportRangeFilter value={range} onChange={value => { setLoading(true); setError(""); setRange(value); }} /></details>
    {error && <div role="alert" className={styles.error}><span>{error}</span><button type="button" onClick={() => { setLoading(true); setError(""); setRefresh(value => value + 1); }}>Thử lại</button></div>}
    <section className={styles.metrics} aria-label="Số liệu kinh doanh trong kỳ">{cards.map(({ label, value, hint, tone, Icon }) => <article key={label} className={`${styles.metric} ${tone}`}><div><span>{label}</span><Icon /></div><strong title={available ? money(value || 0) : undefined} aria-label={available ? `${label}: ${money(value || 0)}` : `${label}: ${loading ? "đang tải" : "chưa tải được"}`}>{available ? shortMoney(value || 0) : "—"}</strong><small>{hint}</small></article>)}</section>
    <nav className={styles.actions} aria-label="Thao tác nhanh">{[{ href: "/quanly/quick-quote", label: "Báo giá nhanh", Icon: IconQuotes, tone: styles.green }, { href: "/quanly/cases/create", label: "Nhận hồ sơ", Icon: IconCases, tone: styles.blue }, { href: "/quanly/services", label: "Bảng giá", Icon: IconServices, tone: styles.violet }, { href: "/quanly/invoices/create", label: "Lập phiếu thu", Icon: IconInvoices, tone: styles.peach }].map(({ href, label, Icon, tone }) => <Link key={href} href={href}><span className={tone}><Icon /></span><strong>{label}</strong></Link>)}</nav>
    {available && data.charts ? <div className={styles.charts}><RevenueChart key={reportQuery(range)} charts={data.charts} /><CaseChart charts={data.charts} quotes={data.metrics.totalQuotes} /></div> : <div className={styles.chartPlaceholder} role="status">{loading ? "Đang cập nhật biểu đồ…" : error ? "Biểu đồ chưa tải được." : "Chưa tải được dữ liệu biểu đồ."}</div>}
    <div className={styles.debt}><span><i />Công nợ phiếu phát hành trong kỳ</span><strong>{available ? shortMoney(data.metrics.pendingDebt) : "—"}</strong><small>Số còn phải thu tại cuối kỳ đã chọn.</small></div>
    <section className={styles.panel} aria-labelledby="recent-title"><div className={styles.panelHead}><h2 id="recent-title">Hoạt động gần đây</h2><Link href={tab === "cases" ? "/quanly/cases" : "/quanly/quotes"} className={styles.textLink}>Xem tất cả ↗</Link></div>
      <div className={styles.tabs} role="tablist" aria-label="Loại hoạt động" onKeyDown={event => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) { event.preventDefault(); const next = event.key === "Home" ? "cases" : event.key === "End" ? "quotes" : tab === "cases" ? "quotes" : "cases"; setTab(next); document.getElementById(`recent-${next}-tab`)?.focus(); } }}><button id="recent-cases-tab" role="tab" tabIndex={tab === "cases" ? 0 : -1} aria-controls="recent-panel" aria-selected={tab === "cases"} onClick={() => setTab("cases")}>Hồ sơ</button><button id="recent-quotes-tab" role="tab" tabIndex={tab === "quotes" ? 0 : -1} aria-controls="recent-panel" aria-selected={tab === "quotes"} onClick={() => setTab("quotes")}>Báo giá</button></div>
      <div id="recent-panel" role="tabpanel" aria-labelledby={tab === "cases" ? "recent-cases-tab" : "recent-quotes-tab"}>
        {!available ? <p className={styles.empty}>{loading ? "Đang tải hoạt động…" : "Chưa tải được hoạt động."}</p> : tab === "cases" ? data.recentCases.length ? data.recentCases.slice(0, 3).map(item => <Link key={item.id} href={`/quanly/cases/${item.id}`} className={styles.activity}><span className={styles.activityIcon}><IconCases /></span><span className={styles.activityMain}><strong>{item.customer.name}</strong><small>{item.case_number}</small></span><span className={styles.activityEnd}><strong>{shortMoney(item.final_amount)}</strong><small className={item.status === "completed" ? styles.done : styles.working}>{item.status === "completed" ? "Hoàn thành" : item.status === "new" ? "Mới tiếp nhận" : "Đang xử lý"}</small></span></Link>) : <p className={styles.empty}>Chưa có hồ sơ tiếp nhận trong kỳ.</p> : data.recentQuotes.length ? data.recentQuotes.slice(0, 3).map(item => <div key={item.id} className={styles.activity}><span className={styles.activityIcon}><IconQuotes /></span><Link href={`/quanly/quotes/create?edit=${item.id}`} className={styles.activityMain}><strong>{item.customer_name}</strong><small>{item.quote_number}</small></Link><span className={styles.activityEnd}><strong>{shortMoney(item.total_amount)}</strong><Link href={`/quanly/cases/create?quoteId=${item.id}`}>Lập hồ sơ →</Link></span></div>) : <p className={styles.empty}>Chưa có báo giá trong kỳ.</p>}
      </div>
    </section>
    <p className={styles.footnote}>Số liệu theo giờ Việt Nam · Hồ sơ theo ngày tiếp nhận. <Link href="/quanly/quotes/create">Tạo báo giá chi tiết ↗</Link></p>
  </div>;
}
