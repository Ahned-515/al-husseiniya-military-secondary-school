# قاعدة بيانات بوابة مدرسة الحسينية الثانوية العسكرية
تاريخ المراجعة: 24 ديسمبر 2026

هذا الملف مخصص للعرض على معلم/ة البرمجة. يحتوي على خريطة بنية قاعدة البيانات ونتائج مراجعة الأمان الأولية فقط.
**لا يحتوي على كلمات مرور أو مفاتيح API أو Service Role أو رموز جلسات أو سجلات الطلاب الفعلية.**

## ملخص قاعدة البيانات
- مخطط البيانات: Supabase PostgreSQL.
- عدد الجداول الموجودة حاليًا في مخطط public: **58 جدولًا**.
- تفعيل Row Level Security (RLS): تم التحقق من تفعيله على الجداول المدرجة في فحص Supabase.
- عمليات تسجيل الدخول والصلاحيات الحساسة تنفذ عبر Supabase Auth وEdge Functions.
- ملف تعريف المخطط الموجود بالمستودع: [supabase/schema.sql](./schema.sql). هذا ملف إنشاء/تحديث بنية، وليس نسخة من بيانات الطلاب.

## خريطة الجداول حسب الوظيفة

### الحسابات والهوية والصلاحيات
- `user_profiles`
- `school_students`
- `school_student_roster`
- `school_student_enrollments`
- `school_student_identity_requests`
- `guardian_student_links`
- `school_admin_accounts`
- `school_admin_activity`
- `school_admin_login_attempts`
- `school_username_login_attempts`

### المنتدى والمراسلات
- `school_forum_settings`
- `school_forum_members`
- `school_forum_messages`
- `school_forum_reactions`
- `school_forum_notifications`
- `school_forum_pins`
- `school_forum_public_profiles`
- `school_forum_reports`
- `school_forum_moderation_log`
- `school_forum_groups`
- `school_forum_class_groups`
- `school_forum_dm_blocks`
- `school_forum_conversations`
- `school_forum_direct_messages`
- `school_forum_dm_reports`
- `school_forum_saved_messages`

### الحضور والنتائج
- `school_attendance`
- `school_attendance_audit`
- `school_attendance_events`
- `school_results`
- `school_result_files`
- `school_result_batches`
- `school_student_results`
- `school_result_lookup_attempts`
- `school_result_lookup_limits`

### الشكاوى والخدمات والتواصل
- `school_complaints`
- `school_complaint_notifications`
- `school_service_requests`
- `school_page_visits`

### المحتوى والأنشطة التعليمية والمدرسية
- `school_news`
- `school_gallery`
- `school_teachers`
- `school_student_union`
- `school_union_posts`
- `school_union_media`
- `school_timetable`
- `school_events`
- `school_library`
- `school_homework`
- `school_question_bank`
- `school_honors`
- `school_notifications`
- `school_military_archive`
- `school_site_sections`
- `school_content`
- `school_settings`
- `school_public_settings`
- `school_roster_classes`

## وظائف الخادم (Edge Functions)
- `username-login`: تسجيل الدخول باسم المستخدم مع تحديد محاولات الدخول.
- `school-username-login`: دخول حسابات الإدارة والتحقق من الدور والصلاحيات.
- `manage-school-admin`: منح/إلغاء صلاحية مسؤول الموقع.
- `manage-school-staff`: إدارة حسابات المسؤولين المساعدين وصلاحياتهم.
- `manage-school-attendance`: تسجيل ومراجعة واعتماد كشوف الحضور.
- `lookup-school-result`: الاستعلام المقيد عن النتائج بعد التحقق من هوية الحساب وربطه بالطالب.
- `request-guardian-link`: طلب ربط ولي الأمر بالطالب بعد التحقق من الحساب والبيانات.
- `get-school-gallery`: جلب الوسائط المنشورة فقط.

## نتائج مراجعة الأمان الأولية

### 1. تنبيه يحتاج تفعيلًا من لوحة Supabase
أداة Supabase Security Advisor أظهرت:
- **Leaked Password Protection Disabled — Warning**.
- هذا إعداد حماية لكلمات المرور؛ يوصى بتفعيله حتى يرفض Supabase كلمات المرور المعروفة ضمن التسريبات.

المسار: Supabase Dashboard → Authentication → Settings / Password Security → تفعيل Leaked Password Protection (قد يختلف اسم القسم قليلًا حسب واجهة لوحة التحكم).

### 2. جداول RLS دون سياسات
أظهر الفحص 7 جداول عليها RLS ولا تحتوي سياسات:
- `school_attendance_audit`
- `school_attendance_events`
- `school_result_lookup_attempts`
- `school_result_lookup_limits`
- `school_roster_classes`
- `school_student_enrollments`
- `school_username_login_attempts`

تم التحقق من أن هذه الجداول لا تمنح صلاحيات مباشرة إلى `anon` أو `authenticated`؛ لذلك لا يعني غياب السياسات وحده أنها مكشوفة. الوصول إليها مخصص لمسارات الخادم الموثوقة.

### 3. طلبات ربط ولي الأمر
في قاعدة البيانات الحية، لا توجد سياسة INSERT مباشرة على `guardian_student_links`. طلب الربط يمر عبر Edge Function `request-guardian-link` التي تتحقق من جلسة المستخدم ومن أن حسابه ولي أمر معتمد، ثم تتحقق من الطالب ورقم الجلوس قبل إنشاء طلب ينتظر مراجعة الإدارة.

### 4. حالة النتائج
لم يُظهر فحص Supabase Security Advisor الحالي ثغرات حرجة أو عالية. ظهرت ملاحظة كلمات المرور أعلاه، إضافة إلى ملاحظات معلوماتية عن جداول الخادم المحمية.

## حدود التقرير
هذه مراجعة إعدادات وقواعد وسياسات وشفرة متاحة، وليست اختبار اختراق خارجيًا شاملًا. يلزم استكمال اختبار وظيفي لكل دور مستخدم، ومراجعة إعدادات Auth وStorage وEdge Functions، ثم إعادة تشغيل Security Advisor بعد التعديلات.

## تنبيه مهم
لا تشارك أبدًا `service_role` أو مفاتيح `secret` أو كلمات المرور أو رموز الجلسات. ملف المخطط وحده لا يحتاج هذه القيم.
