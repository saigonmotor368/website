"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CASE_FILE_ACCEPT, caseFileError, caseFileExtension, caseFileSize } from "@/lib/case-documents";
import styles from "./CaseDocuments.module.css";

type UploadItem = { id: string; file: File; name: string; status: "queued" | "uploading" | "done" | "error"; progress: number; error?: string; started?: boolean };
async function action(caseId: string, body: unknown) {
  const response = await fetch(`/api/internal/cases/${caseId}/files`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || "Không thể lưu chứng từ."), { status: response.status });
  return data;
}
function putFile(url: string, file: File, type: string, progress: (value: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest(); xhr.open("PUT", url); xhr.timeout = 180_000;
    xhr.setRequestHeader("Content-Type", type); xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("apikey", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "");
    xhr.setRequestHeader("Authorization", `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""}`);
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.min(95, Math.round(event.loaded / event.total * 95))); };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 || xhr.status === 409 ? resolve() : reject(new Error("Chưa tải được file lên kho. Anh vui lòng thử lại."));
    xhr.onerror = () => reject(new Error("Mất kết nối khi tải file. Anh có thể thử lại."));
    xhr.ontimeout = () => reject(new Error("Tải file quá lâu. Anh kiểm tra mạng rồi thử lại."));
    xhr.send(file);
  });
}
export function useCaseDocumentQueue() {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [error, setError] = useState("");
  const source = useRef<UploadItem[]>([]), busy = useRef(false);
  const update = useCallback((fn: (old: UploadItem[]) => UploadItem[]) => { source.current = fn(source.current); setItems(source.current); }, []);
  const hasPending = items.some(item => item.status !== "done");
  useEffect(() => {
    if (!hasPending) return;
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.("a");
      if (!link || link.target === "_blank" || link.hasAttribute("download") || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if (busy.current || !confirm("Còn chứng từ chưa lưu. Rời trang sẽ mất các file đang chọn. Anh vẫn muốn rời trang?")) { event.preventDefault(); event.stopPropagation(); }
    };
    document.addEventListener("click", onClick, true); return () => document.removeEventListener("click", onClick, true);
  }, [hasPending]);
  useEffect(() => { if (!hasPending) return; const onLeave = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; }; window.addEventListener("beforeunload", onLeave); return () => window.removeEventListener("beforeunload", onLeave); }, [hasPending]);
  async function upload(caseId: string) {
    if (busy.current) return false;
    busy.current = true;
    try {
      for (const item of source.current.filter(entry => entry.status !== "done")) {
        const patch = (value: Partial<UploadItem>) => update(old => old.map(entry => entry.id === item.id ? { ...entry, ...value } : entry));
        patch({ status: "uploading", progress: 0, error: "" });
        try {
          const digest = await crypto.subtle.digest("SHA-256", await item.file.arrayBuffer());
          const sha256 = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
          const title = item.name.trim();
          if (!title) throw new Error("Nhập tên chứng từ trước khi lưu.");
          const ext = caseFileExtension(item.file.name);
          const name = title.toLowerCase().endsWith(`.${ext}`) ? title : `${title}.${ext}`;
          const prepared = await action(caseId, { action: "prepare", fileId: item.id, name, size: item.file.size, sha256 });
          patch({ started: true });
          if (!prepared.existing) {
            if (item.started) {
              try { await action(caseId, { action: "complete", fileId: item.id }); patch({ status: "done", progress: 100 }); continue; }
              catch (cause) { if (!(cause instanceof Error && "status" in cause && [400,409].includes(Number(cause.status)))) throw cause; }
            }
            await putFile(prepared.signedUrl, item.file, prepared.type, progress => patch({ progress }));
            await action(caseId, { action: "complete", fileId: item.id });
          }
          patch({ status: "done", progress: 100 });
        } catch (cause) { patch({ status: "error", error: cause instanceof Error ? cause.message : "Chưa lưu được file." }); }
      }
      return source.current.every(item => item.status === "done");
    } finally { busy.current = false; }
  }
  function add(files: FileList | null) {
    setError(""); if (!files) return;
    const messages: string[] = [];
    const next: UploadItem[] = [];
    for (const file of Array.from(files)) {
      const invalid = caseFileError(file.name, file.size);
      if (invalid) { messages.push(`${file.name}: ${invalid}`); continue; }
      if (source.current.length + next.length >= 10) { messages.push("Mỗi lượt chọn tối đa 10 file."); break; }
      if (source.current.some(item => item.file.name === file.name && item.file.size === file.size && item.file.lastModified === file.lastModified)) continue;
      next.push({ id: crypto.randomUUID(), file, name: file.name.length > 160 ? `${file.name.slice(0, 145)}.${caseFileExtension(file.name)}` : file.name, status: "queued", progress: 0 });
    }
    update(old => [...old, ...next]); setError(messages.join(" "));
  }
  async function remove(id: string, caseId?: string) {
    const item = source.current.find(entry => entry.id === id); if (!item || busy.current || item.status === "done") return;
    if (item.started && caseId) {
      const response = await fetch(`/api/internal/cases/${caseId}/files?fileId=${id}`, { method: "DELETE" });
      if (!response.ok && response.status !== 404) { setError("Chưa bỏ được file đang chờ. Vui lòng thử lại."); return; }
    }
    update(old => old.filter(entry => entry.id !== id));
  }
  return { items, error, add, upload, remove, hasPending, rename: (id: string, name: string) => update(old => old.map(item => item.id === id && !item.started ? { ...item, name } : item)), resetDone: () => update(old => old.filter(item => item.status !== "done")) };
}
export type CaseDocumentQueue = ReturnType<typeof useCaseDocumentQueue>;
export function DocumentQueue({ queue, disabled = false, caseId }: { queue: CaseDocumentQueue; disabled?: boolean; caseId?: string }) {
  return <section className={styles.panel} aria-label="Chứng từ tiếp nhận"><h2>Chứng từ tiếp nhận</h2><p className={styles.hint}>Chỉ những file chọn tại đây mới được lưu vào hồ sơ. Ảnh quét AI không tự lưu.</p>
    <div className={styles.pickers}><label><span>＋ Chọn ảnh / tài liệu</span><input type="file" aria-label="Chọn chứng từ tiếp nhận" multiple accept={CASE_FILE_ACCEPT} disabled={disabled} onChange={event => { queue.add(event.target.files); event.target.value = ""; }} /></label><label><span>Chụp ảnh</span><input type="file" aria-label="Chụp ảnh chứng từ" accept="image/*" capture="environment" disabled={disabled} onChange={event => { queue.add(event.target.files); event.target.value = ""; }} /></label></div>
    <p className={styles.meta}>Ảnh, PDF, Word, Excel · Tối đa 10 MB/file, 10 file/lượt. Có thể đặt tên chứng từ; định dạng file được giữ nguyên.</p>
    {queue.error && <p role="alert" className={styles.error}>{queue.error}</p>}
    <ul className={styles.queue}>{queue.items.map(item => <li key={item.id}>
      <div className={styles.queueTitle}><span className={styles.fileIcon}>{caseFileExtension(item.file.name).toUpperCase()}</span><label><span className="sr-only">Tên chứng từ {item.file.name}</span><input value={item.name} maxLength={160} disabled={disabled || item.started} onChange={event => queue.rename(item.id, event.target.value)} /></label>{item.status !== "done" && <button type="button" disabled={disabled} aria-label={`Bỏ file ${item.name}`} onClick={() => void queue.remove(item.id, caseId)}>×</button>}</div>
      <div className={styles.fileStatus}><small>{caseFileSize(item.file.size)}</small><span role="status">{item.status === "done" ? "✓ Đã lưu" : item.status === "uploading" ? item.progress >= 95 ? "Đang kiểm tra file…" : `Đang tải ${item.progress}%` : item.status === "error" ? "Chưa lưu được" : "Chờ lưu cùng hồ sơ"}</span></div>
      {item.status === "uploading" && <progress value={item.progress} max={100} aria-label={`Tiến độ ${item.name}`} />}{item.error && <p className={styles.error}>{item.error}</p>}
    </li>)}</ul>
  </section>;
}
