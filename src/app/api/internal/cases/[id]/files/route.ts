import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentStaff } from "@/lib/staff-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { CASE_DOCUMENT_BUCKET, CASE_FILE_TYPES, caseFileError, caseFileExtension, caseFileName } from "@/lib/case-documents";

export const maxDuration = 60;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
type Params = { params: Promise<{ id: string }> };
async function context(request: NextRequest, params: Params, write = false) {
  const staff = await getCurrentStaff();
  if (!staff) return { response: reply({ error: "Chưa đăng nhập" }, 401) };
  if (write && request.headers.get("origin") !== new URL(request.url).origin) return { response: reply({ error: "Nguồn yêu cầu không hợp lệ." }, 403) };
  const { id } = await params.params;
  if (!uuid.test(id)) return { response: reply({ error: "Mã hồ sơ không hợp lệ." }, 400) };
  const admin = getSupabaseAdmin();
  const result = await admin.from("cases").select("id,is_locked").eq("id", id).maybeSingle();
  if (result.error) return { response: reply({ error: "Không thể kiểm tra hồ sơ." }, 503) };
  if (!result.data) return { response: reply({ error: "Không tìm thấy hồ sơ." }, 404) };
  if (write && result.data.is_locked) return { response: reply({ error: "Hồ sơ đã khóa. Chủ hệ thống cần mở khóa trước khi thay đổi chứng từ." }, 403) };
  return { staff, admin, id };
}
function validPath(path: string, caseId: string, fileId: string) { return path.startsWith(`received/${caseId}/${fileId}/`) && path.split("/").length === 4; }
async function audit(actor: string, action: string, fileId: string, caseId: string, name: string, actorName: string) {
  const hash = createHash("sha256").update(`case-document:${actor}:${action}:${caseId}:${fileId}`).digest("hex");
  const auditId = `${hash.slice(0,8)}-${hash.slice(8,12)}-${hash.slice(12,16)}-${hash.slice(16,20)}-${hash.slice(20,32)}`;
  const { error } = await getSupabaseAdmin().from("audit_logs").upsert({ id: auditId, actor_id: actor, action, entity_type: "case", entity_id: caseId, new_data: { case_id: caseId, file_id: fileId, name, actor_name: actorName, details: `${action === "case_document_received" ? "Tiếp nhận" : "Gỡ"} chứng từ: ${name}` } }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error("Không thể ghi lịch sử chứng từ.");
}

export async function GET(request: NextRequest, params: Params) {
  try {
    const ctx = await context(request, params); if (ctx.response) return ctx.response;
    const { admin, id, staff } = ctx;
    const fileId = request.nextUrl.searchParams.get("fileId");
    if (fileId) {
      const { data: file, error } = await admin.from("case_files").select("*").eq("id", fileId).eq("case_id", id).is("deleted_at", null).is("expires_at", null).maybeSingle();
      if (error) throw error;
      if (!file || !validPath(file.storage_path, id, file.id)) return reply({ error: "Không tìm thấy tài liệu đã lưu." }, 404);
      const name = caseFileName(file.storage_path);
      const download = request.nextUrl.searchParams.get("download") === "1" || !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.file_type);
      const result = await admin.storage.from(CASE_DOCUMENT_BUCKET).createSignedUrl(file.storage_path, 60, download ? { download: name } : undefined);
      if (result.error) throw result.error;
      const response = NextResponse.redirect(result.data.signedUrl, 307); response.headers.set("Cache-Control", "private, no-store");response.headers.set("Referrer-Policy", "no-referrer"); return response;
    }
    const { data, error } = await admin.from("case_files").select("id,storage_path,file_type,file_size,uploaded_by,created_at").eq("case_id", id).like("storage_path", `received/${id}/%`).is("deleted_at", null).is("expires_at", null).order("created_at", { ascending: false });
    if (error) throw error;
    const uploaders = [...new Set((data || []).map(file => file.uploaded_by).filter(Boolean))];
    const profiles = uploaders.length ? await admin.from("staff_profiles").select("user_id,full_name").in("user_id", uploaders) : { data: [] };
    const names = new Map((profiles.data || []).map(profile => [profile.user_id, profile.full_name]));
    return reply({ canDelete: staff.profile.role === "owner", files: (data || []).map(file => ({ id: file.id, name: caseFileName(file.storage_path), type: file.file_type, size: file.file_size, createdAt: file.created_at, uploadedBy: names.get(file.uploaded_by) || "Nhân sự" })) });
  } catch { return reply({ error: "Không thể tải tài liệu hồ sơ. Vui lòng thử lại." }, 503); }
}

export async function POST(request: NextRequest, params: Params) {
  try {
    const ctx = await context(request, params, true); if (ctx.response) return ctx.response;
    const { admin, id, staff } = ctx;
    if (Number(request.headers.get("content-length")) > 12_000) return reply({ error: "Yêu cầu quá lớn." }, 413);
    const body = await request.json().catch(() => null);
    if (!body || !uuid.test(body.fileId || "")) return reply({ error: "Thông tin file không hợp lệ." }, 400);
    const { data: existing, error: lookupError } = await admin.from("case_files").select("*").eq("id", body.fileId).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing && (existing.case_id !== id || existing.uploaded_by !== staff.user.id || existing.deleted_at || !validPath(existing.storage_path, id, existing.id))) return reply({ error: "Không được thay thế tài liệu này." }, 403);
    if (body.action === "prepare") {
      if (typeof body.name !== "string" || typeof body.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(body.sha256)) return reply({ error: "Thông tin file không hợp lệ." }, 400);
      const name = body.name.normalize("NFC").trim().replace(/[\x00-\x1f\x7f/\\]/g, "_");
      const validation = caseFileError(name, body.size);
      if (validation || name.length > 180) return reply({ error: validation || "Tên tài liệu tối đa 180 ký tự." }, 400);
      const ext = caseFileExtension(name);
      const path = `received/${id}/${body.fileId}/${Buffer.from(name).toString("base64url")}.${ext}`;
      // Signed upload grants expire after two hours. Only clean abandoned drafts older than a day.
      const stale = await admin.from("case_files").select("id,storage_path").eq("case_id", id).eq("uploaded_by", staff.user.id).neq("id", body.fileId).lt("expires_at", new Date().toISOString()).is("deleted_at", null).limit(20);
      if (!stale.error && stale.data?.length) {
        const cleaned = await admin.storage.from(CASE_DOCUMENT_BUCKET).remove(stale.data.filter(file => validPath(file.storage_path, id, file.id)).map(file => file.storage_path));
        if (!cleaned.error) await admin.from("case_files").update({ deleted_at: new Date().toISOString() }).in("id", stale.data.map(file => file.id)).eq("case_id", id);
      }
      if (existing && (existing.storage_path !== path || existing.file_hash !== body.sha256 || Number(existing.file_size) !== body.size)) return reply({ error: "File đã thay đổi. Hãy bỏ file và chọn lại." }, 409);
      if (existing && !existing.expires_at) return reply({ ok: true, existing: true, fileId: existing.id });
      if (existing?.expires_at) {
        const extended = await admin.from("case_files").update({ expires_at: new Date(Date.now() + 86_400_000).toISOString() }).eq("id", existing.id).eq("uploaded_by", staff.user.id);
        if (extended.error) throw extended.error;
      }
      if (!existing) {
        const result = await admin.from("case_files").insert({ id: body.fileId, case_id: id, storage_path: path, file_type: CASE_FILE_TYPES[ext], file_size: body.size, file_hash: body.sha256, uploaded_by: staff.user.id, expires_at: new Date(Date.now() + 86_400_000).toISOString() });
        if (result.error && result.error.code !== "23505") throw result.error;
        if (result.error) return reply({ error: "Đang chuẩn bị file. Vui lòng thử lại." }, 409);
      }
      const upload = await admin.storage.from(CASE_DOCUMENT_BUCKET).createSignedUploadUrl(path, { upsert: false });
      if (upload.error) throw upload.error;
      return reply({ ok: true, fileId: body.fileId, signedUrl: upload.data.signedUrl, type: CASE_FILE_TYPES[ext] });
    }
    if (body.action === "complete") {
      if (!existing) return reply({ error: "Chưa chuẩn bị file. Vui lòng thử lại." }, 404);
      if (!existing.expires_at) return reply({ ok: true, fileId: existing.id });
      const downloaded = await admin.storage.from(CASE_DOCUMENT_BUCKET).download(existing.storage_path);
      if (downloaded.error) return reply({ error: "File chưa tải lên xong. Vui lòng thử lại." }, 409);
      const buffer = Buffer.from(await downloaded.data.arrayBuffer());
      const ext = caseFileExtension(caseFileName(existing.storage_path));
      const signatureOK = ext === "pdf" ? buffer.subarray(0,5).toString() === "%PDF-" : ["docx","xlsx"].includes(ext) ? buffer[0] === 0x50 && buffer[1] === 0x4b : ["doc","xls"].includes(ext) ? buffer.subarray(0,8).toString("hex") === "d0cf11e0a1b11ae1" : ["jpg","jpeg"].includes(ext) ? buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff : ext === "png" ? buffer.subarray(0,8).toString("hex") === "89504e470d0a1a0a" : ext === "webp" ? buffer.subarray(0,4).toString() === "RIFF" && buffer.subarray(8,12).toString() === "WEBP" : ["heic","heif"].includes(ext) && buffer.subarray(4,8).toString() === "ftyp";
      if (!signatureOK || buffer.length !== Number(existing.file_size) || createHash("sha256").update(buffer).digest("hex") !== existing.file_hash) {
        await admin.storage.from(CASE_DOCUMENT_BUCKET).remove([existing.storage_path]);
        return reply({ error: "Nội dung file không khớp định dạng hoặc bị thiếu. Hãy kiểm tra và tải lại." }, 400);
      }
      // Audit first: retries can safely repeat finalization without acknowledging an unlogged attachment.
      const latestCase = await admin.from("cases").select("is_locked").eq("id", id).single();
      if (latestCase.error) throw latestCase.error;
      if (latestCase.data.is_locked) return reply({ error: "Hồ sơ vừa được khóa. Cần mở khóa để hoàn tất chứng từ." }, 403);
      await audit(staff.user.id, "case_document_received", existing.id, id, caseFileName(existing.storage_path), staff.profile.full_name || staff.user.email || "Nhân sự");
      const result = await admin.from("case_files").update({ expires_at: null }).eq("id", existing.id).eq("case_id", id).is("deleted_at", null);
      if (result.error) throw result.error;
      return reply({ ok: true, fileId: existing.id });
    }
    return reply({ error: "Thao tác không hợp lệ." }, 400);
  } catch { return reply({ error: "Chưa lưu được tài liệu. Vui lòng thử lại." }, 503); }
}

export async function DELETE(request: NextRequest, params: Params) {
  try {
    const ctx = await context(request, params, true); if (ctx.response) return ctx.response;
    const { admin, id, staff } = ctx;
    const fileId = request.nextUrl.searchParams.get("fileId");
    const { data: file, error } = await admin.from("case_files").select("*").eq("id", fileId).eq("case_id", id).is("deleted_at", null).maybeSingle();
    if (error) throw error;
    if (!file || !validPath(file.storage_path, id, file.id)) return reply({ error: "Không tìm thấy tài liệu." }, 404);
    if (staff.profile.role !== "owner" && !(file.expires_at && file.uploaded_by === staff.user.id)) return reply({ error: "Chỉ chủ hệ thống được gỡ tài liệu đã tiếp nhận." }, 403);
    if (file.expires_at) {
      const removed = await admin.storage.from(CASE_DOCUMENT_BUCKET).remove([file.storage_path]);
      if (removed.error) throw removed.error;
    }
    await audit(staff.user.id, "case_document_removed", file.id, id, caseFileName(file.storage_path), staff.profile.full_name || staff.user.email || "Nhân sự");
    const result = await admin.from("case_files").update({ deleted_at: new Date().toISOString() }).eq("id", file.id).eq("case_id", id);
    if (result.error) throw result.error;
    return reply({ ok: true });
  } catch { return reply({ error: "Không thể gỡ tài liệu. Vui lòng thử lại." }, 503); }
}
