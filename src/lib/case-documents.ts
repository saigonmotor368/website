export const CASE_DOCUMENT_BUCKET = "case-received-documents";
export const MAX_CASE_FILE_SIZE = 10 * 1024 * 1024;
export const CASE_FILE_TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif",
  pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
export const CASE_FILE_ACCEPT = Object.keys(CASE_FILE_TYPES).map(ext => `.${ext}`).join(",");
export function caseFileSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.ceil(size / 1024).toLocaleString("vi-VN")} KB`;
  return `${(size / 1024 / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} MB`;
}
export function caseFileExtension(name: string) { return name.split(".").pop()?.toLowerCase() || ""; }
export function caseFileError(name: string, size: number) {
  if (!CASE_FILE_TYPES[caseFileExtension(name)]) return "Chỉ nhận ảnh JPG, PNG, WebP, HEIC, PDF, Word hoặc Excel.";
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_CASE_FILE_SIZE) return "Mỗi file cần có dung lượng từ 1 byte đến 10 MB.";
  return "";
}
export function caseFileName(path: string) {
  try { const tail = path.split("/").pop() || ""; const encoded = tail.slice(0, tail.lastIndexOf(".")); return new TextDecoder().decode(Uint8Array.from(atob(encoded.replace(/-/g,"+").replace(/_/g,"/")), c=>c.charCodeAt(0))); }
  catch { return "Tài liệu tiếp nhận"; }
}
