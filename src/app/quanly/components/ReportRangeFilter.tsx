"use client";

import { useState } from "react";
import { parseReportRange, reportPreset, reportQuery, type ReportRange } from "@/lib/report-range";

export default function ReportRangeFilter({ value, onChange }: { value: ReportRange; onChange: (range: ReportRange) => void }) {
  const [draft, setDraft] = useState(value);
  const [preset, setPreset] = useState(() => reportQuery(value) === reportQuery(reportPreset()) ? "month" : "custom");
  const [error, setError] = useState("");
  return <section className="ql-report-filter" aria-label="Lọc thời gian báo cáo">
    <div className="ql-report-presets" role="group" aria-label="Khoảng thời gian">
      {[["today", "Hôm nay"], ["month", "Tháng này"], ["last-month", "Tháng trước"], ["year", "Năm nay"]].map(([key, label]) => <button key={key} type="button" aria-pressed={preset === key} onClick={() => { const range = reportPreset(key); setDraft(range); setPreset(key); setError(""); onChange(range); }}>{label}</button>)}
    </div>
    <form className="ql-report-dates" onSubmit={event => { event.preventDefault(); try { const range = parseReportRange(new URLSearchParams(reportQuery(draft))); setError(""); onChange(range); } catch (error) { setError((error as Error).message); } }}>
      <label>Từ ngày<input className="ql-field" type="date" required min="2000-01-01" max="2100-12-31" value={draft.start} onChange={event => { setDraft({ ...draft, start: event.target.value }); setPreset("custom"); }} /></label>
      <label>Đến ngày<input className="ql-field" type="date" required min={draft.start || "2000-01-01"} max="2100-12-31" value={draft.end} onChange={event => { setDraft({ ...draft, end: event.target.value }); setPreset("custom"); }} /></label>
      <button type="submit" className="quanly-btn-primary">Áp dụng</button>
    </form>
    <p className="ql-report-caption">Đang xem: {value.start.split("-").reverse().join("/")} – {value.end.split("-").reverse().join("/")} · Giờ Việt Nam</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </section>;
}
