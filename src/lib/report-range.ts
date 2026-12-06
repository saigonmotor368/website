export type ReportRange = { start: string; end: string };

export function vietnamDate(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function reportPreset(preset = "month", now = new Date()): ReportRange {
  const today = vietnamDate(now);
  const [year, month] = today.split("-").map(Number);
  if (preset === "today") return { start: today, end: today };
  if (preset === "year") return { start: `${year}-01-01`, end: `${year}-12-31` };
  const first = new Date(Date.UTC(year, month - (preset === "last-month" ? 2 : 1), 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  return { start: first.toISOString().slice(0, 10), end: last.toISOString().slice(0, 10) };
}

function validDate(value: string) {
  const parsed = new Date(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= "2000-01-01" && value <= "2100-12-31" && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function parseReportRange(params: URLSearchParams): ReportRange {
  const start = params.get("start"), end = params.get("end");
  if (!start && !end) return reportPreset();
  if (!start || !end || !validDate(start) || !validDate(end) || start > end) throw new Error("Khoảng ngày không hợp lệ. Chọn ngày bắt đầu trước hoặc bằng ngày kết thúc.");
  return { start, end };
}

export function reportBounds(range: ReportRange) {
  const startAt = new Date(`${range.start}T00:00:00+07:00`).toISOString();
  const endBefore = new Date(new Date(`${range.end}T00:00:00+07:00`).getTime() + 86_400_000).toISOString();
  return { startAt, endBefore };
}

export function reportQuery(range: ReportRange) { return new URLSearchParams(range).toString(); }
