import { createClient } from "npm:@supabase/supabase-js@2";

const origin = "https://ahned-515.github.io";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});
const validDate = (value: unknown) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const classKey = (grade: string, className: string) => grade + "||" + className;

const writeAttendanceEvent = async (admin: ReturnType<typeof createClient>, event: {
  event_type: string; grade: string; class_name: string; attendance_date: string;
  actor_id: string; actor_role: string; reason?: string; payload?: unknown;
}) => await admin.from("school_attendance_events").insert({
  event_type: event.event_type, grade: event.grade, class_name: event.class_name,
  attendance_date: event.attendance_date, actor_id: event.actor_id,
  actor_role: event.actor_role, reason: event.reason || "", payload: event.payload || []
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.headers.get("origin") !== origin) return reply({ error: "طلب غير مسموح." }, 403);
  if (req.method !== "POST") return reply({ error: "طريقة الطلب غير مدعومة." }, 405);

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return reply({ error: "سجّل الدخول أولًا." }, 401);

  let body: {
    action?: string; grade?: string; class_name?: string; attendance_date?: string;
    entries?: { student_id: string; status: string; notes?: string }[]; reason?: string;
  };
  try { body = await req.json(); } catch { return reply({ error: "بيانات الطلب غير صحيحة." }, 400); }

  const url = Deno.env.get("SUPABASE_URL") || "";
  let pub = "", secret = "";
  try {
    pub = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || "";
    secret = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || "";
  } catch {}
  if (!url || !pub || !secret) return reply({ error: "خدمة الحضور غير متاحة حاليًا." }, 503);

  const userClient = createClient(url, pub, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  const actor = authData?.user;
  if (authError || !actor) return reply({ error: "انتهت جلسة الدخول." }, 401);

  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const isMainAdmin = actor.app_metadata?.role === "admin";
  let allowedClasses: string[] = [];

  if (!isMainAdmin) {
    if (actor.app_metadata?.role !== "school_staff") return reply({ error: "ليس لديك صلاحية استخدام نظام الحضور." }, 403);
    const { data: account, error: accountError } = await admin.from("school_admin_accounts")
      .select("permissions,is_active").eq("user_id", actor.id).maybeSingle();
    if (accountError || !account || account.is_active !== true || account.permissions?.attendance !== true) {
      return reply({ error: "حسابك غير مفوض لتسجيل الحضور." }, 403);
    }
    allowedClasses = Array.isArray(account.permissions?.attendance_classes)
      ? account.permissions.attendance_classes.filter((value: unknown) => typeof value === "string")
      : [];
    if (!allowedClasses.length) return reply({ error: "لم يتم تحديد فصول مسموح لك بمتابعتها." }, 403);
  }

  const action = String(body.action || "");
  if (!["classes", "roster", "records", "save_batch", "approve_batch", "return_batch"].includes(action)) {
    return reply({ error: "الإجراء المطلوب غير مدعوم." }, 400);
  }
  if ((action === "approve_batch" || action === "return_batch") && !isMainAdmin) return reply({ error: "مراجعة واعتماد الكشوف متاحان للمدير فقط." }, 403);

  const { data: classRows, error: classError } = await admin.from("school_roster_classes")
    .select("grade,class_name")
    .eq("academic_year", "2026/2027")
    .limit(5000);
  if (classError) return reply({ error: "تعذر تحميل الفصول الدراسية." }, 503);

  const classMap = new Map<string, { grade: string; class_name: string; key: string }>();
  for (const row of classRows || []) {
    const grade = String(row.grade || "").trim();
    const className = String(row.class_name || "").trim();
    if (!grade || !className) continue;
    const key = classKey(grade, className);
    if (isMainAdmin || allowedClasses.includes(key)) classMap.set(key, { grade, class_name: className, key });
  }
  const classes = [...classMap.values()].sort((a, b) =>
    a.grade.localeCompare(b.grade, "ar") || a.class_name.localeCompare(b.class_name, "ar")
  );

  if (action === "classes") return reply({ classes });

  const grade = String(body.grade || "").trim();
  const className = String(body.class_name || "").trim();
  const key = classKey(grade, className);
  if (!grade || !className || !classMap.has(key)) return reply({ error: "هذا الفصل غير متاح لحسابك أو لا يحتوي على طلاب معتمدين." }, 403);

  const { data: students, error: studentsError } = await admin.from("school_student_roster")
    .select("id,student_name,roster_order,grade,class_name")
    .eq("academic_year", "2026/2027")
    .eq("grade", grade).eq("class_name", className)
    .order("roster_order").limit(500);
  if (studentsError) return reply({ error: "تعذر تحميل كشف الطلاب." }, 503);
  const roster = (students || []).map((student) => ({
    id: student.id,
    display_name: student.student_name,
    seat_number: String(student.roster_order),
    roster_order: student.roster_order,
    grade: student.grade,
    class_name: student.class_name
  }));
  const studentIds = roster.map((student) => student.id);

  if (action === "roster") return reply({ students: roster });

  const attendanceDate = body.attendance_date;
  if (!validDate(attendanceDate)) return reply({ error: "تاريخ كشف الحضور غير صحيح." }, 400);
  if (!studentIds.length) return reply({ error: "لا يوجد طلاب معتمدون في هذا الفصل." }, 404);

  if (action === "records") {
    const { data: rows, error: rowsError } = await admin.from("school_attendance")
      .select("id,student_id,roster_student_id,attendance_date,status,notes,approval_status,created_at,approved_at,review_reason,reviewed_by,reviewed_at")
      .in("roster_student_id", studentIds).eq("attendance_date", attendanceDate)
      .order("created_at", { ascending: false });
    if (rowsError) return reply({ error: "تعذر تحميل سجل الحضور." }, 503);
    const byId = new Map(roster.map((student) => [student.id, student]));
    return reply({
      records: (rows || []).map((row) => ({
        ...row,
        student_id: row.roster_student_id,
        student_name: byId.get(row.roster_student_id)?.display_name || "طالب غير متاح",
        seat_number: byId.get(row.roster_student_id)?.seat_number || ""
      }))
    });
  }

  if (action === "save_batch") {
    const cairoTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
    const [hour, minute] = cairoTime.split(":").map(Number);
    const currentMinute = hour * 60 + minute;
    if (currentMinute < 7 * 60 + 15 || currentMinute >= 8 * 60 + 30) {
      return reply({ error: "وقت تسجيل الحضور من 7:15 صباحًا حتى 8:30 صباحًا فقط بتوقيت القاهرة." }, 403);
    }
    if (!Array.isArray(body.entries) || body.entries.length !== studentIds.length) {
      return reply({ error: "يجب تسجيل حالة كل طالب في الفصل قبل حفظ الكشف." }, 400);
    }
    const validStatuses = new Set(["present", "late", "absent", "excused"]);
    const submitted = new Map<string, { roster_student_id: string; status: string; notes: string }>();
    for (const entry of body.entries) {
      if (!entry || typeof entry.student_id !== "string" || !studentIds.includes(entry.student_id) ||
          !validStatuses.has(entry.status) || submitted.has(entry.student_id)) {
        return reply({ error: "توجد بيانات طالب أو حالة حضور غير صحيحة في الكشف." }, 400);
      }
      submitted.set(entry.student_id, {
        roster_student_id: entry.student_id,
        status: entry.status,
        notes: String(entry.notes || "").trim().slice(0, 500)
      });
    }
    if (submitted.size !== studentIds.length) return reply({ error: "الكشف غير مكتمل؛ راجع جميع الطلاب." }, 400);

    const { data: existing, error: existingError } = await admin.from("school_attendance")
      .select("roster_student_id,approval_status")
      .in("roster_student_id", studentIds).eq("attendance_date", attendanceDate);
    if (existingError) return reply({ error: "تعذر التحقق من وجود كشف سابق." }, 503);
    if ((existing || []).some((row) => row.approval_status === "approved")) {
      return reply({ error: "يوجد كشف معتمد لهذا اليوم. لا يمكن استبداله من شاشة التسجيل." }, 409);
    }
    if ((existing || []).some((row) => row.approval_status === "pending")) {
      return reply({ error: "تم إرسال هذا الكشف بالفعل وينتظر مراجعة المدير. تم قفل التعديل عليه." }, 409);
    }
    const rejectedRows = (existing || []).filter((row) => row.approval_status === "rejected");
    if (rejectedRows.length) {
      const { data: prior, error: priorError } = await admin.from("school_attendance").select("roster_student_id,status,notes,review_reason").in("roster_student_id", studentIds).eq("attendance_date", attendanceDate);
      if (priorError) return reply({ error: "تعذر حفظ سجل النسخة السابقة." }, 503);
      const { error: auditError } = await admin.from("school_attendance_audit").insert({ grade, class_name: className, attendance_date: attendanceDate, action: "resubmitted", reason: "", actor_id: actor.id, actor_role: "school_staff", records: prior || [] });
      if (auditError) return reply({ error: "تعذر تسجيل تاريخ التصحيح." }, 503);
    }
    const payload = [...submitted.values()].map((entry) => ({
      ...entry,
      student_id: null,
      attendance_date: attendanceDate,
      created_by: actor.id,
      approval_status: "pending",
      approved_by: null,
      approved_at: null,
      review_reason: null,
      reviewed_by: null,
      reviewed_at: null
    }));
    const { data: savedRows, error: saveError } = await admin.from("school_attendance")
      .upsert(payload, { onConflict: "roster_student_id,attendance_date" })
      .select("roster_student_id,status,notes,approval_status");
    if (saveError) return reply({ error: "تعذر حفظ كشف الحضور: " + saveError.message }, 503);
    const { error: eventError } = await writeAttendanceEvent(admin, {
      event_type: rejectedRows.length ? "resubmitted" : "submitted",
      grade, class_name: className, attendance_date: attendanceDate,
      actor_id: actor.id, actor_role: isMainAdmin ? "admin" : "school_staff",
      reason: rejectedRows.length ? "إعادة إرسال كشف بعد التصحيح" : "",
      payload: savedRows || payload
    });
    if (eventError) return reply({ error: "تم حفظ الكشف، لكن تعذر تسجيل الحدث التاريخي. أبلغ الإدارة قبل إعادة الإرسال." }, 503);
    return reply({ message: "تم حفظ الكشف وإرساله إلى الإدارة للمراجعة والاعتماد.", saved_count: payload.length });
  }

  if (action === "return_batch") {
    const reason = String(body.reason || "").trim().slice(0, 1000);
    if (reason.length < 5) return reply({ error: "اكتب سبب الإعادة للتصحيح (5 أحرف على الأقل)." }, 400);
    const { data: pendingRows, error: pendingError } = await admin.from("school_attendance")
      .select("roster_student_id,status,notes").in("roster_student_id", studentIds).eq("attendance_date", attendanceDate).eq("approval_status", "pending");
    if (pendingError) return reply({ error: "تعذر تحميل الكشف المعلق." }, 503);
    if (!pendingRows?.length || pendingRows.length !== studentIds.length) return reply({ error: "لا يوجد كشف كامل معلق لإعادته للتصحيح." }, 409);
    const { error: auditError } = await admin.from("school_attendance_audit").insert({ grade, class_name: className, attendance_date: attendanceDate, action: "returned_for_correction", reason, actor_id: actor.id, actor_role: "admin", records: pendingRows });
    if (auditError) return reply({ error: "تعذر حفظ سجل المراجعة." }, 503);
    const { data: returnedRows, error: returnError } = await admin.from("school_attendance")
      .update({ approval_status: "rejected", review_reason: reason, reviewed_by: actor.id, reviewed_at: new Date().toISOString() })
      .in("roster_student_id", studentIds).eq("attendance_date", attendanceDate).eq("approval_status", "pending").select("id");
    if (returnError) return reply({ error: "تعذر إعادة الكشف للتصحيح." }, 503);
    const { error: eventError } = await writeAttendanceEvent(admin, {
      event_type: "returned_for_correction", grade, class_name: className,
      attendance_date: attendanceDate, actor_id: actor.id, actor_role: "admin",
      reason, payload: pendingRows
    });
    if (eventError) return reply({ error: "تمت إعادة الكشف، لكن تعذر تسجيل الحدث التاريخي." }, 503);
    return reply({ message: "تمت إعادة الكشف لمسؤول الغياب مع تسجيل سبب التصحيح.", returned_count: returnedRows?.length || 0 });
  }

  if (action === "approve_batch") {
    const { data: pendingSnapshot, error: snapshotError } = await admin.from("school_attendance")
      .select("roster_student_id,status,notes").in("roster_student_id", studentIds).eq("attendance_date", attendanceDate).eq("approval_status", "pending");
    if (snapshotError) return reply({ error: "تعذر تحميل نسخة الكشف قبل الاعتماد." }, 503);
    const pendingStudentIds = new Set((pendingSnapshot || []).map((row) => row.roster_student_id));
    if (pendingStudentIds.size !== studentIds.length || studentIds.some((id) => !pendingStudentIds.has(id))) {
      return reply({ error: "لا يمكن اعتماد الكشف: يجب أن يحتوي على حالة معلقة واحدة لكل طالب في الفصل." }, 409);
    }
    const { data: approvedRows, error: approveError } = await admin.from("school_attendance")
      .update({ approval_status: "approved", approved_by: actor.id, approved_at: new Date().toISOString(), reviewed_by: actor.id, reviewed_at: new Date().toISOString() })
      .in("roster_student_id", studentIds).eq("attendance_date", attendanceDate)
      .eq("approval_status", "pending")
      .select("id");
    if (approveError) return reply({ error: "تعذر اعتماد الكشف." }, 503);
    if (!approvedRows?.length) return reply({ error: "لا توجد سجلات معلقة للاعتماد في هذا الفصل وهذا التاريخ." }, 404);
    const { error: auditError } = await admin.from("school_attendance_audit").insert({ grade, class_name: className, attendance_date: attendanceDate, action: "approved", reason: "", actor_id: actor.id, actor_role: "admin", records: pendingSnapshot || [] });
    if (auditError) return reply({ error: "تم الاعتماد لكن تعذر تسجيل سجل المراجعة." }, 503);
    const { error: eventError } = await writeAttendanceEvent(admin, {
      event_type: "approved", grade, class_name: className,
      attendance_date: attendanceDate, actor_id: actor.id, actor_role: "admin",
      payload: pendingSnapshot || []
    });
    if (eventError) return reply({ error: "تم الاعتماد، لكن تعذر تسجيل الحدث التاريخي." }, 503);
    return reply({ message: "تم اعتماد كشف الحضور بنجاح.", approved_count: approvedRows.length });
  }

  return reply({ error: "تعذر تنفيذ العملية." }, 400);
});
