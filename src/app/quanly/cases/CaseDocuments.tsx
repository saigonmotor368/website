"use client";
import { useCallback, useEffect, useState } from "react";
import { DocumentQueue, useCaseDocumentQueue } from "./DocumentQueue";
import styles from "./CaseDocuments.module.css";
import { caseFileSize } from "@/lib/case-documents";
type StoredDocument = { id: string; name: string; size: number; type: string; uploadedBy: string; createdAt: string };
export default function CaseDocuments({ caseId, locked, onChanged }: { caseId: string; locked: boolean; onChanged?: () => void }) {
  const queue = useCaseDocumentQueue();
  const [files, setFiles] = useState<StoredDocument[]>([]), [canDelete, setCanDelete] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const response = await fetch(`/api/internal/cases/${caseId}/files`, { cache: "no-store" }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Chưa tải được chứng từ."); setFiles(data.files || []); setCanDelete(data.canDelete === true); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể tải chứng từ."); }
    finally { setLoading(false); }
  }, [caseId]);
  useEffect(() => { const timer = setTimeout(() => void load(), 0); return () => clearTimeout(timer); }, [load]);
  async function upload() { setBusy(true); try { await queue.upload(caseId); await load(); queue.resetDone(); onChanged?.(); } finally { setBusy(false); } }
  async function remove(file: StoredDocument) {
    if (!confirm(`Gỡ tài liệu “${file.name}” khỏi hồ sơ? Thao tác được ghi vào lịch sử.`)) return;
    setBusy(true);setError("");
    try { const response = await fetch(`/api/internal/cases/${caseId}/files?fileId=${file.id}`, { method: "DELETE" });const data=await response.json();if(!response.ok)throw new Error(data.error || "Không thể gỡ tài liệu.");await load(); onChanged?.(); }
    catch(cause){setError(cause instanceof Error?cause.message:"Không thể gỡ tài liệu.");}
    finally{setBusy(false);}
  }
  return <div className="space-y-3"><section className={styles.panel} aria-label="Tài liệu hồ sơ đã lưu"><div className={styles.toolbar}><h2>Tài liệu hồ sơ đã lưu</h2><button type="button" disabled={busy || loading} onClick={() => void load()}>Tải lại</button></div>
    <p className={styles.hint}>Chứng từ được chủ động đính kèm khi tiếp nhận. Mở ảnh/PDF để xem; Word, Excel và HEIC được tải về thiết bị.</p>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {loading ? <p role="status" className={styles.meta}>Đang tải chứng từ…</p> : !error && !files.length ? <p className={styles.meta}>Chưa có chứng từ được lưu trong hồ sơ này.</p> : null}
    <div className={styles.files}>{files.map(file => <article key={file.id} className={styles.file}><h3>{file.name}</h3><p className={styles.meta}>{caseFileSize(file.size)} · {file.uploadedBy} · {new Date(file.createdAt).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})}</p><div className={styles.fileActions}><a href={`/api/internal/cases/${caseId}/files?fileId=${file.id}`} target="_blank" rel="noopener noreferrer">Mở tài liệu ↗</a><a href={`/api/internal/cases/${caseId}/files?fileId=${file.id}&download=1`} target="_blank" rel="noopener noreferrer">Tải về</a>{canDelete && !locked && <button type="button" disabled={busy} onClick={() => void remove(file)}>Gỡ</button>}</div></article>)}</div>
    {locked && <p className={styles.meta}>Hồ sơ đã khóa: vẫn xem/tải tài liệu; cần mở khóa để tiếp nhận bổ sung hoặc gỡ file.</p>}
  </section>{!locked && <><DocumentQueue queue={queue} disabled={busy} caseId={caseId} />{queue.hasPending && <button type="button" className="quanly-btn-primary w-full" disabled={busy} onClick={() => void upload()}>{busy ? "Đang lưu chứng từ…" : "Lưu / thử lại chứng từ đã chọn"}</button>}</>}</div>;
}
