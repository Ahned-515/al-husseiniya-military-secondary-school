(() => {
  const $ = id => document.getElementById(id);
  const loginView=$("loginView"), appView=$("appView"), loginForm=$("loginForm");
  let client=null, currentUser=null, classes=[], selectedStudents=[];
  const studentById=new Map();
  const show=(node,visible)=>{node.hidden=!visible;};
  const status=(id,message,error=false)=>{const node=$(id);node.textContent=message;node.dataset.error=error?"true":"false";};
  const normalizePhone=value=>{
    let digits=String(value||"").trim().replace(/[\s().-]/g,"");
    if(digits.startsWith("+")) return /^\+[1-9]\d{7,14}$/.test(digits)?digits:null;
    digits=digits.replace(/^00/,"");
    if(/^01[0125]\d{8}$/.test(digits)) return "+2"+digits;
    if(/^201[0125]\d{8}$/.test(digits)) return "+"+digits;
    return null;
  };
  const invoke=async payload=>{
    const {data,error}=await client.functions.invoke("manage-school-attendance",{body:payload});
    if(error)throw new Error(data?.error||error.message||"تعذر الاتصال بخدمة المدرسة.");
    if(data?.error)throw new Error(data.error);
    return data||{};
  };
  const requireAdmin=async user=>{
    if(user.app_metadata?.role==="admin")return true;
    const {data,error}=await client.from("user_profiles").select("is_site_admin").eq("id",user.id).maybeSingle();
    if(error)throw error;
    return data?.is_site_admin===true;
  };
  async function loadClasses(){
    const data=await invoke({action:"classes"});
    classes=Array.isArray(data.classes)?data.classes:[];
    const grades=[...new Set(classes.map(x=>x.grade))];
    $("gradeSelect").replaceChildren(new Option("اختر الصف",""));
    grades.forEach(x=>$("gradeSelect").add(new Option(x,x)));
    $("classSelect").replaceChildren(new Option("اختر الفصل",""));
    $("studentSelect").replaceChildren(new Option("اختر الطالب",""));
    status("rosterStatus","اختر الصف والفصل لتحميل الطلاب.");
  }
  async function loadStudents(){
    const grade=$("gradeSelect").value, className=$("classSelect").value;
    $("studentSelect").replaceChildren(new Option("جارٍ التحميل…",""));
    selectedStudents=[];
    if(!grade||!className){$("studentSelect").replaceChildren(new Option("اختر الطالب",""));return;}
    try{
      const result=await invoke({action:"roster",grade,class_name:className});
      selectedStudents=Array.isArray(result.students)?result.students:[];
      selectedStudents.forEach(s=>studentById.set(s.id,s));
      $("studentSelect").replaceChildren(new Option("اختر الطالب",""));
      selectedStudents.forEach(s=>$("studentSelect").add(new Option(s.display_name||"طالب بدون اسم",s.id)));
      status("rosterStatus",selectedStudents.length?"تم تحميل "+selectedStudents.length+" طالبًا من الفصل.":"لا توجد أسماء في هذا الفصل.");
    }catch(error){$("studentSelect").replaceChildren(new Option("تعذر التحميل",""));status("rosterStatus",error.message,true);}
  }
  async function loadContacts(){
    const studentId=$("studentSelect").value;
    const list=$("contactsList");list.replaceChildren();
    if(!studentId){list.innerHTML='<div class="empty">اختر طالبًا لعرض جهات الاتصال.</div>';return;}
    const {data,error}=await client.from("school_student_guardian_contacts")
      .select("id,roster_student_id,guardian_name,phone_e164,relationship,is_active,whatsapp_opt_in,consent_recorded_at,consent_source,consent_revoked_at")
      .eq("roster_student_id",studentId).order("created_at",{ascending:false});
    if(error){list.textContent="تعذر تحميل جهات الاتصال: "+error.message;return;}
    $("contactCount").textContent=String((data||[]).length);
    if(!data?.length){list.innerHTML='<div class="empty">لا توجد جهات اتصال مسجلة لهذا الطالب.</div>';return;}
    data.forEach(contact=>{
      const row=document.createElement("article");row.className="record";
      const main=document.createElement("div");main.className="record-main";
      const name=document.createElement("strong");name.textContent=contact.guardian_name||"ولي أمر";
      const detail=document.createElement("small");detail.textContent=[contact.phone_e164,contact.relationship||"صلة القرابة غير محددة",contact.consent_source?"مصدر الموافقة: "+contact.consent_source:""].filter(Boolean).join(" • ");
      main.append(name,detail);
      const actions=document.createElement("div");actions.className="record-actions";
      const tag=document.createElement("span");tag.className="tag"+(contact.is_active&&contact.whatsapp_opt_in&&!contact.consent_revoked_at?"":" off");
      tag.textContent=contact.is_active&&contact.whatsapp_opt_in&&!contact.consent_revoked_at?"موافقة نشطة":"غير مفعّل";
      actions.append(tag);
      if(contact.is_active){
        const pushBtn=document.createElement("button");
        pushBtn.className="secondary-btn";
        pushBtn.type="button";
        pushBtn.textContent="إنشاء رمز تفعيل إشعارات";
        pushBtn.addEventListener("click",async()=>{
          pushBtn.disabled=true;
          try{
            const {data,error}=await client.functions.invoke("manage-guardian-push",{
              body:{action:"create_enrollment_code",guardian_contact_id:contact.id}
            });
            if(error)throw new Error(data?.error||error.message||"تعذر إنشاء الرمز.");
            if(!data?.code)throw new Error(data?.error||"لم يتم إنشاء رمز التفعيل.");
            const pageUrl=location.origin+location.pathname.replace(/communications\\.html$/,"guardian-notifications.html");
            const message="رابط تفعيل إشعارات المدرسة: "+pageUrl+"\\nرمز التفعيل: "+data.code+"\\nصالح لمدة 7 أيام ويُستخدم مرة واحدة.";
            try{await navigator.clipboard.writeText(message);}catch{}
            alert("رمز تفعيل إشعارات ولي الأمر:\\n\\n"+data.code+"\\n\\nالرابط: "+pageUrl+"\\n\\nسلّم الرمز لولي الأمر المقصود فقط. "+(data.expires_in_days||7)+" أيام للصلاحية.");
          }catch(error){alert(error.message);}
          finally{pushBtn.disabled=false;}
        });
        actions.append(pushBtn);
      }
      if(contact.is_active||contact.whatsapp_opt_in){
        const revoke=document.createElement("button");revoke.className="danger-btn";revoke.type="button";revoke.textContent="إيقاف الرقم";
        revoke.addEventListener("click",async()=>{
          if(!confirm("سيتم إيقاف الرقم وإلغاء موافقة واتساب لهذا الطالب. متابعة؟"))return;
          revoke.disabled=true;
          const {error:updateError}=await client.from("school_student_guardian_contacts").update({is_active:false,whatsapp_opt_in:false,consent_revoked_at:new Date().toISOString()}).eq("id",contact.id);
          if(updateError){alert("تعذر إيقاف الرقم: "+updateError.message);revoke.disabled=false;return;}
          await loadContacts();await loadJobs();
        });
        actions.append(revoke);
      }
      row.append(main,actions);list.append(row);
    });
  }
  async function loadJobs(){
    const list=$("jobsList");list.replaceChildren();
    const {data,error}=await client.from("school_whatsapp_notification_jobs")
      .select("id,roster_student_id,guardian_contact_id,attendance_date,status,attempt_count,created_at,sent_at,last_error_code")
      .order("created_at",{ascending:false}).limit(100);
    if(error){list.innerHTML='<div class="empty">تعذر تحميل قائمة الانتظار. راجع صلاحيات مسؤول الموقع.</div>';return;}
    if(!data?.length){list.innerHTML='<div class="empty">لا توجد إشعارات في قائمة الانتظار حتى الآن. ستُضاف بعد اعتماد كشف يحتوي على حالات غياب وأرقام موافق عليها.</div>';return;}
    data.forEach(job=>{
      const student=studentById.get(job.roster_student_id);
      const row=document.createElement("article");row.className="record";
      const main=document.createElement("div");main.className="record-main";
      const title=document.createElement("strong");title.textContent=student?.display_name||("سجل طالب — "+job.roster_student_id.slice(0,8));
      const detail=document.createElement("small");detail.textContent="تاريخ الغياب: "+job.attendance_date+" • جهة الاتصال: "+job.guardian_contact_id.slice(0,8);
      main.append(title,detail);
      const tag=document.createElement("span");tag.className="tag off";tag.textContent=job.status==="queued"?"بانتظار تفعيل الإرسال":job.status==="sent"?"تم الإرسال":job.status==="failed"?"فشل الإرسال":"ملغى";
      row.append(main,tag);list.append(row);
    });
  }
  $("gradeSelect").addEventListener("change",()=>{
    const grade=$("gradeSelect").value;
    $("classSelect").replaceChildren(new Option("اختر الفصل",""));
    classes.filter(x=>x.grade===grade).forEach(x=>$("classSelect").add(new Option(x.class_name,x.class_name)));
    $("studentSelect").replaceChildren(new Option("اختر الطالب",""));
    $("contactsList").innerHTML='<div class="empty">اختر طالبًا لعرض جهات الاتصال.</div>';
  });
  $("classSelect").addEventListener("change",loadStudents);
  $("studentSelect").addEventListener("change",loadContacts);
  $("refreshJobsBtn").addEventListener("click",loadJobs);
  $("contactForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const studentId=$("studentSelect").value;
    if(!studentId){status("contactStatus","اختر الطالب أولًا.",true);return;}
    const phone=normalizePhone($("guardianPhone").value);
    if(!phone){status("contactStatus","رقم الهاتف غير صحيح. استخدم رقمًا مصريًا يبدأ بـ 01 أو رقمًا دوليًا يبدأ بـ +20.",true);return;}
    if(!$("consent").checked){status("contactStatus","لا يمكن حفظ الرقم دون تأكيد موافقة ولي الأمر.",true);return;}
    const btn=$("saveContactBtn");btn.disabled=true;
    const payload={
      roster_student_id:studentId,
      guardian_name:$("guardianName").value.trim(),
      phone_e164:phone,
      relationship:$("relationship").value.trim()||null,
      is_active:true,
      whatsapp_opt_in:true,
      consent_recorded_at:new Date().toISOString(),
      consent_source:$("consentSource").value.trim(),
      consent_revoked_at:null
    };
    const {error}=await client.from("school_student_guardian_contacts").insert(payload);
    btn.disabled=false;
    if(error){status("contactStatus",error.code==="23505"?"هذا الرقم مسجل بالفعل لهذا الطالب.":("تعذر حفظ جهة الاتصال: "+error.message),true);return;}
    $("contactForm").reset();
    status("contactStatus","تم حفظ جهة الاتصال والموافقة. لم يتم إرسال أي رسالة.");
    await loadContacts();
  });
  $("logoutBtn").addEventListener("click",async()=>{await client.auth.signOut();location.reload();});
  loginForm.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!client){status("loginStatus","تعذر إعداد اتصال قاعدة البيانات.",true);return;}
    const button=loginForm.querySelector("button");button.disabled=true;
    const {data,error}=await client.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
    if(error){status("loginStatus","تعذر تسجيل الدخول. راجع بيانات الحساب.",true);button.disabled=false;return;}
    currentUser=data.user;
    try{
      if(!await requireAdmin(currentUser)){await client.auth.signOut();status("loginStatus","هذا الحساب ليس مسؤولًا مخولًا للوصول إلى بيانات أولياء الأمور.",true);button.disabled=false;return;}
      $("userLabel").textContent=currentUser.user_metadata?.display_name||"مسؤول المدرسة";
      show(loginView,false);show(appView,true);show($("logoutBtn"),true);
      await loadClasses();await loadJobs();
    }catch(err){await client.auth.signOut();status("loginStatus","تعذر التحقق من صلاحيات الحساب: "+err.message,true);}
    button.disabled=false;
  });
  if(window.SCHOOL_SUPABASE_URL&&window.SCHOOL_SUPABASE_ANON_KEY&&window.supabase?.createClient){
    client=window.supabase.createClient(window.SCHOOL_SUPABASE_URL,window.SCHOOL_SUPABASE_ANON_KEY);
    client.auth.getSession().then(async({data})=>{
      if(data.session?.user){
        currentUser=data.session.user;
        try{
          if(await requireAdmin(currentUser)){
            $("userLabel").textContent=currentUser.user_metadata?.display_name||"مسؤول المدرسة";
            show(loginView,false);show(appView,true);show($("logoutBtn"),true);
            await loadClasses();await loadJobs();
          }else{await client.auth.signOut();}
        }catch{await client.auth.signOut();}
      }
    });
  }else{status("loginStatus","إعداد Supabase غير مكتمل.",true);}
})();