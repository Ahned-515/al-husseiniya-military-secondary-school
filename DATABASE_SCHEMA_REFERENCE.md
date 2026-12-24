# مرجع بنية قاعدة بيانات موقع المدرسة

توثيق لبنية قاعدة البيانات الحية، يتضمن أسماء الجداول والأعمدة فقط. لا يتضمن سجلات الطلاب أو كلمات المرور أو مفاتيح API أو بيانات تسجيل الدخول.

تاريخ التصدير: 2026-12-24
عدد جداول public: 58

> هذا مرجع Schema وليس نسخة احتياطية من بيانات الإنتاج.

## الجداول والأعمدة

### `school_news`
- RLS: مفعّل
- الأعمدة: `id`، `title`، `body`، `is_published`، `created_by`، `created_at`، `updated_at`

### `school_gallery`
- RLS: مفعّل
- الأعمدة: `id`، `title`، `caption`، `storage_path`، `is_published`، `created_by`، `created_at`، `media_type`

### `user_profiles`
- RLS: مفعّل
- الأعمدة: `id`، `display_name`، `phone`، `role`، `status`، `grade`، `class_name`، `seat_number`، `created_at`، `updated_at`، `is_site_admin`، `username`

### `guardian_student_links`
- RLS: مفعّل
- الأعمدة: `id`، `guardian_id`، `student_id`، `status`، `relationship`، `created_at`

### `school_complaints`
- RLS: مفعّل
- الأعمدة: `id`، `submitted_by`، `related_student_id`، `category`، `subject`، `message`، `status`، `admin_reply`، `replied_by`، `created_at`، `replied_at`

### `school_timetable`
- RLS: مفعّل
- الأعمدة: `id`، `stage`، `grade`، `class_name`، `weekday`، `period_number`، `subject`، `teacher_name`، `starts_at`، `ends_at`، `is_published`، `created_at`

### `school_events`
- RLS: مفعّل
- الأعمدة: `id`، `event_type`، `title`، `description`، `starts_at`، `ends_at`، `location`، `external_url`، `is_published`، `created_at`

### `school_library`
- RLS: مفعّل
- الأعمدة: `id`، `title`، `description`، `subject`، `stage`، `grade`، `track`، `resource_type`، `resource_url`، `storage_path`، `is_published`، `created_at`

### `school_results`
- RLS: مفعّل
- الأعمدة: `id`، `student_id`، `academic_year`، `grade`، `seat_number`، `total`، `max_total`، `details`، `is_published`، `created_at`، `student_name`

### `school_content`
- RLS: مفعّل
- الأعمدة: `id`، `slug`، `title`، `body`، `sort_order`، `is_published`، `updated_at`

### `school_settings`
- RLS: مفعّل
- الأعمدة: `id`، `school_name`، `principal_name`، `vice_principal_name`، `address`، `official_email`، `whatsapp`، `facebook_url`، `study_hours`، `description`، `updated_at`، `logo_url`، `hero_image_url`، `favicon_url`، `manager_image_url`، `military_commander_image_url`، `military_commander_name`، `director_general_name`، `director_general_image_url`، `directorate_female_deputy_name`، `directorate_female_deputy_image_url`، `directorate_male_deputy_name`، `directorate_male_deputy_image_url`، `vice_principal_image_url`، `developer_name`، `developer_title`، `developer_bio`، `developer_image_url`، `developer_website_url`، `developer_github_url`، `developer_email`

### `school_result_lookup_attempts`
- RLS: مفعّل
- الأعمدة: `ip_hash`، `created_at`

### `school_teachers`
- RLS: مفعّل
- الأعمدة: `id`، `display_name`، `subject`، `bio`، `sort_order`، `is_published`، `created_at`، `image_url`

### `school_student_union`
- RLS: مفعّل
- الأعمدة: `id`، `member_name`، `committee`، `role_title`، `description`، `academic_year`، `is_published`، `created_at`، `image_url`

### `school_homework`
- RLS: مفعّل
- الأعمدة: `id`، `title`، `description`، `subject`، `grade`، `class_name`، `due_at`، `resource_url`، `is_published`، `created_at`

### `school_question_bank`
- RLS: مفعّل
- الأعمدة: `id`، `question`، `subject`، `grade`، `topic`، `options`، `answer`، `explanation`، `is_published`، `created_at`، `difficulty`

### `school_honors`
- RLS: مفعّل
- الأعمدة: `id`، `student_name`، `grade`، `achievement`، `academic_year`، `sort_order`، `is_published`، `created_at`، `image_url`

### `school_service_requests`
- RLS: مفعّل
- الأعمدة: `id`، `user_id`، `request_type`، `subject`، `details`، `status`، `admin_reply`، `created_at`، `updated_at`

### `school_notifications`
- RLS: مفعّل
- الأعمدة: `id`، `title`، `body`، `notification_type`، `is_published`، `created_at`

### `school_military_archive`
- RLS: مفعّل
- الأعمدة: `id`، `title`، `description`، `activity_date`، `image_url`، `is_published`، `created_at`

### `school_attendance`
- RLS: مفعّل
- الأعمدة: `id`، `student_id`، `attendance_date`، `status`، `notes`، `created_by`، `created_at`، `approval_status`، `approved_by`، `approved_at`، `roster_student_id`، `review_reason`، `reviewed_by`، `reviewed_at`

### `school_site_sections`
- RLS: مفعّل
- الأعمدة: `section_key`، `title`، `page_path`، `is_visible`، `sort_order`، `updated_at`

### `school_result_files`
- RLS: مفعّل
- الأعمدة: `id`، `title`، `academic_year`، `file_name`، `storage_path`، `public_url`، `is_published`، `created_by`، `created_at`

### `school_result_batches`
- RLS: مفعّل
- الأعمدة: `id`، `title`، `academic_year`، `source_file_name`، `record_count`، `is_published`، `created_by`، `created_at`

### `school_student_results`
- RLS: مفعّل
- الأعمدة: `id`، `batch_id`، `student_name`، `normalized_name`، `seat_number`، `grades`، `created_at`

### `school_result_lookup_limits`
- RLS: مفعّل
- الأعمدة: `client_key`، `window_started_at`، `attempts`

### `school_forum_settings`
- RLS: مفعّل
- الأعمدة: `id`، `forum_name`، `rules`، `is_open`، `members_only`، `posting_enabled`، `replies_enabled`، `reactions_enabled`، `notifications_enabled`، `updated_at`، `updated_by`

### `school_forum_members`
- RLS: مفعّل
- الأعمدة: `user_id`، `accepted_rules_at`، `is_banned`، `can_post`، `can_reply`، `can_react`، `joined_at`

### `school_forum_messages`
- RLS: مفعّل
- الأعمدة: `id`، `user_id`، `parent_id`، `body`، `created_at`، `author_name`، `category`، `attachment_path`، `attachment_name`، `attachment_mime`، `attachment_size`، `message_type`، `class_group_id`

### `school_forum_reactions`
- RLS: مفعّل
- الأعمدة: `id`، `message_id`، `user_id`، `reaction`، `created_at`

### `school_forum_notifications`
- RLS: مفعّل
- الأعمدة: `id`، `recipient_id`، `message_id`، `actor_id`، `notification_type`، `is_read`، `created_at`

### `school_union_posts`
- RLS: مفعّل
- الأعمدة: `id`، `post_type`، `title`، `body`، `is_published`، `created_by`، `created_at`

### `school_union_media`
- RLS: مفعّل
- الأعمدة: `id`، `title`، `caption`، `media_type`، `storage_path`، `is_published`، `created_by`، `created_at`

### `school_admin_accounts`
- RLS: مفعّل
- الأعمدة: `user_id`، `username`، `display_name`، `permissions`، `is_active`، `created_at`، `updated_at`

### `school_admin_activity`
- RLS: مفعّل
- الأعمدة: `id`، `actor_id`، `actor_name`، `action`، `section`، `target_table`، `target_id`، `description`، `details`، `created_at`

### `school_complaint_notifications`
- RLS: مفعّل
- الأعمدة: `id`، `recipient_user_id`، `complaint_id`، `title`، `body`، `notification_type`، `read_at`، `created_at`

### `school_page_visits`
- RLS: مفعّل
- الأعمدة: `id`، `page_key`، `visitor_id`، `visited_at`

### `school_admin_login_attempts`
- RLS: مفعّل
- الأعمدة: `id`، `identifier_hash`، `identifier_type`، `succeeded`، `failure_code`، `attempted_at`

### `school_forum_pins`
- RLS: مفعّل
- الأعمدة: `message_id`، `pinned_by`، `pinned_at`

### `school_forum_public_profiles`
- RLS: مفعّل
- الأعمدة: `user_id`، `bio`، `avatar_path`، `updated_at`، `allow_direct_messages`

### `school_forum_reports`
- RLS: مفعّل
- الأعمدة: `id`، `message_id`، `reporter_id`، `reason`، `details`، `status`، `created_at`، `reviewed_at`، `reviewed_by`

### `school_forum_moderation_log`
- RLS: مفعّل
- الأعمدة: `id`، `target_user_id`، `message_id`، `report_id`، `action`، `reason`، `performed_by`، `created_at`، `dm_report_id`

### `school_forum_groups`
- RLS: مفعّل
- الأعمدة: `category`، `display_name`، `description`، `is_active`، `sort_order`، `updated_at`

### `school_forum_dm_blocks`
- RLS: مفعّل
- الأعمدة: `blocker_id`، `blocked_user_id`، `created_at`

### `school_forum_conversations`
- RLS: مفعّل
- الأعمدة: `id`، `participant_a`، `participant_b`، `participant_a_name`، `participant_b_name`، `created_at`، `last_message_at`

### `school_forum_direct_messages`
- RLS: مفعّل
- الأعمدة: `id`، `conversation_id`، `sender_id`، `recipient_id`، `sender_name`، `body`، `created_at`، `read_at`

### `school_forum_dm_reports`
- RLS: مفعّل
- الأعمدة: `id`، `message_id`، `reporter_id`، `reason`، `details`، `status`، `created_at`، `reviewed_at`، `reviewed_by`

### `school_forum_saved_messages`
- RLS: مفعّل
- الأعمدة: `id`، `user_id`، `message_id`، `created_at`

### `school_student_roster`
- RLS: مفعّل
- الأعمدة: `id`، `student_name`، `normalized_name`، `grade`، `class_name`، `roster_order`، `academic_year`، `source_document`، `verification_status`، `created_at`، `updated_at`، `school_student_id`

### `school_roster_classes`
- RLS: مفعّل
- الأعمدة: `id`، `academic_year`، `grade`، `class_name`، `created_at`

### `school_attendance_audit`
- RLS: مفعّل
- الأعمدة: `id`، `grade`، `class_name`، `attendance_date`، `action`، `reason`، `actor_id`، `actor_role`، `records`، `created_at`

### `school_students`
- RLS: مفعّل
- الأعمدة: `id`، `identity_status`، `created_at`، `confirmed_at`، `confirmed_by`، `auth_user_id`

### `school_student_enrollments`
- RLS: مفعّل
- الأعمدة: `id`، `school_student_id`، `roster_student_id`، `academic_year`، `grade`، `class_name`، `enrollment_status`، `created_at`

### `school_attendance_events`
- RLS: مفعّل
- الأعمدة: `id`، `operation_key`، `event_type`، `grade`، `class_name`، `attendance_date`، `actor_id`، `actor_role`، `reason`، `payload`، `previous_event_id`، `created_at`

### `school_student_identity_requests`
- RLS: مفعّل
- الأعمدة: `id`، `auth_user_id`، `requested_name`، `grade`، `class_name`، `status`، `linked_school_student_id`، `review_reason`، `reviewed_by`، `reviewed_at`، `created_at`

### `school_public_settings`
- RLS: مفعّل
- الأعمدة: `id`، `school_name`، `principal_name`، `vice_principal_name`، `address`، `official_email`، `facebook_url`، `study_hours`، `description`، `updated_at`، `logo_url`، `hero_image_url`، `favicon_url`، `manager_image_url`، `military_commander_image_url`، `military_commander_name`، `director_general_name`، `director_general_image_url`، `directorate_female_deputy_name`، `directorate_female_deputy_image_url`، `directorate_male_deputy_name`، `directorate_male_deputy_image_url`، `vice_principal_image_url`، `developer_name`، `developer_title`، `developer_bio`، `developer_image_url`، `developer_website_url`، `developer_github_url`

### `school_username_login_attempts`
- RLS: مفعّل
- الأعمدة: `ip_hash`، `identifier_hash`، `created_at`

### `school_forum_class_groups`
- RLS: مفعّل
- الأعمدة: `id`، `academic_year`، `grade`، `class_name`، `display_name`، `description`، `is_active`، `created_at`

## نتيجة مراجعة الأمان
- RLS مفعّل على جميع جداول public الظاهرة في هذا الفحص.
- سبعة جداول داخلية بلا سياسات RLS؛ فحص الصلاحيات أظهر أن الوصول الممنوح لها مقتصر على service_role، ولا توجد منح مباشرة لـ anon أو authenticated. لا تضف سياسات عامة لها.
- تنبيه الأمان الوحيد بمستوى Warning: حماية كلمات المرور المسرّبة غير مفعّلة في Supabase Auth. يلزم تفعيلها من لوحة Authentication > Settings > Password Security.
- لم يُظهر فحص Supabase الحالي أي تنبيه أمني مصنف Critical. هذا لا يعادل اختبار اختراق شاملًا.
- لم يتم تعديل أو حذف أي جدول أو سجل أو حساب خلال هذا الفحص.

## تنبيه
لا تشارك مفاتيح service_role أو secret أو كلمات المرور. هذا الملف مناسب للعرض الفني لأنه يحتوي وصف البنية فقط.