(() => {
  const $ = id => document.getElementById(id);
  const configured = window.SCHOOL_SUPABASE_URL && window.SCHOOL_SUPABASE_ANON_KEY && window.supabase?.createClient;
  let client = null;
  let currentUser = null;
  let currentProfile = null;
  let complaintNotificationTimer = null;
  if (configured) client = window.supabase.createClient(window.SCHOOL_SUPABASE_URL,window.SCHOOL_SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  const setStatus = (id,message,error=false) => {
    const node=$(id); if(!node)return;
    node.textContent=message;node.dataset.error=error?"true":"false";
  };
  const requestedTab=new URLSearchParams(location.search).get("tab");
  function toggleAuthTab(tab){
    document.querySelectorAll("[data-auth-tab]").forEach(button=>button.classList.toggle("active",button.dataset.authTab===tab));
    $("portalLoginForm").hidden=tab!=="login";
    $("portalSignupForm").hidden=tab!=="signup";
  }
  document.querySelectorAll("[data-auth-tab]").forEach(button=>button.addEventListener("click",()=>toggleAuthTab(button.dataset.authTab)));
  if(requestedTab==="signup"||requestedTab==="login")toggleAuthTab(requestedTab);
  $("signupRole").addEventListener("change",()=>{
    $("studentSignupFields").hidden=$("signupRole").value!=="student";
  });
  if(!client){
    setStatus("authStatus","تعذر الاتصال بخدمة الحسابات. حاول تحديث الصفحة.",true);
    return;
  }
  $("portalLoginForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const button=event.currentTarget.querySelector("button[type=submit]");button.disabled=true;
    setStatus("authStatus","جارٍ التحقق من الحساب…");
    const {data,error}=await client.auth.signInWithPassword({email:$("loginEmail").value.trim(),password:$("loginPassword").value});
    button.disabled=false;
    if(error)return setStatus("authStatus","تعذر تسجيل الدخول. تحقق من البريد الإلكتروني وكلمة المرور.",true);
    await loadPortal(data.user);
  });
  $("portalSignupForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const button=event.currentTarget.querySelector("button[type=submit]");button.disabled=true;
    setStatus("authStatus","جارٍ إرسال طلب التسجيل…");
    const role=$("signupRole").value;
    const metadata={
      display_name:$("signupName").value.trim(),
      phone:$("signupPhone").value.trim(),
      requested_role:role,
      grade:role==="student"?$("signupGrade").value.trim():"",
      class_name:role==="student"?$("signupClass").value.trim():"",
      seat_number:role==="student"?$("signupSeat").value.trim():""
    };
    const {data,error}=await client.auth.signUp({
      email:$("signupEmail").value.trim(),
      password:$("signupPassword").value,
      options:{data:metadata,emailRedirectTo:location.origin+location.pathname}
    });
    button.disabled=false;
    if(error)return setStatus("authStatus","تعذر إنشاء الحساب: "+error.message,true);
    if(data.session&&data.user){setStatus("authStatus","تم إنشاء الحساب. طلبك الآن قيد مراجعة الإدارة.");await loadPortal(data.user);}
    else setStatus("authStatus","تم إرسال طلب التسجيل. راجع بريدك الإلكتروني لتأكيد الحساب، ثم انتظر موافقة إدارة المدرسة.");
  });
  async function loadPortal(user){
    currentUser=user;
    const {data:profile,error}=await client.from("user_profiles").select("id,display_name,phone,role,status,grade,class_name,seat_number").eq("id",user.id).single();
    if(error||!profile){setStatus("authStatus","تم تسجيل الدخول لكن تعذر تحميل ملف الحساب. تواصل مع إدارة الموقع.",true);return;}
    currentProfile=profile;
    $("authArea").hidden=true;$("dashboardArea").hidden=false;
    $("welcomeName").textContent="أهلًا، "+(profile.display_name||"بك");
    $("profileSummary").textContent=({student:"طالب",guardian:"ولي أمر",teacher:"معلم"}[profile.role]||"مستخدم")+" • "+(profile.grade||"")+(profile.class_name?" • الفصل "+profile.class_name:"");
    $("pendingNotice").hidden=profile.status==="approved";
    $("approvedDashboard").hidden=profile.status!=="approved";
    if(profile.status!=="approved"){
      $("pendingNotice").querySelector("b").textContent=profile.status==="rejected"?"تعذر اعتماد الحساب":"طلبك قيد المراجعة";
      $("pendingNotice").querySelector("p").textContent=profile.status==="rejected"?"يرجى التواصل مع إدارة المدرسة لمراجعة بيانات التسجيل.":"تم إنشاء حسابك بنجاح. ستتاح الخدمات بعد اعتماد الحساب من إدارة المدرسة.";
      return;
    }
    $("guardianLinkPanel").hidden=profile.role!=="guardian";
    $("teacherNotice").hidden=profile.role!=="teacher";
    await Promise.all([loadResults(),loadComplaints(),loadAttendance(),loadServiceRequests(),loadComplaintNotifications()]);
    if(complaintNotificationTimer)clearInterval(complaintNotificationTimer);
    complaintNotificationTimer=setInterval(loadComplaintNotifications,60000);
    if(profile.role==="guardian")loadGuardianLinks();
    const nextPage=new URLSearchParams(location.search).get("next");
    if(nextPage==="forum.html")location.href="forum.html";
  }
  function resultCard(item){
    const card=document.createElement("article");card.className="portal-result-card";
    const title=document.createElement("b");title.textContent=item.academic_year||"نتيجة دراسية";
    const grade=document.createElement("small");grade.textContent=item.grade||"";
    const score=document.createElement("strong");score.textContent="المجموع: "+(item.total??"—")+" / "+(item.max_total??"—");
    card.append(title,grade,score);
    if(item.details&&typeof item.details==="object"){
      const list=document.createElement("dl");
      Object.entries(item.details).forEach(([key,value])=>{const dt=document.createElement("dt");dt.textContent=key;const dd=document.createElement("dd");dd.textContent=String(value);list.append(dt,dd)});
      card.append(list);
    }
    return card;
  }
  async function loadResults(){
    const target=$("portalResults");target.replaceChildren();
    let studentIds=[];
    if(currentProfile.role==="student")studentIds=[currentUser.id];
    if(currentProfile.role==="guardian"){
      const {data:links,error}=await client.from("guardian_student_links").select("student_id").eq("guardian_id",currentUser.id).eq("status","approved");
      if(error){target.textContent="تعذر تحميل بيانات الربط.";return;}
      studentIds=(links||[]).map(x=>x.student_id);
    }
    if(!studentIds.length){target.textContent=currentProfile.role==="guardian"?"لا توجد حسابات طلاب مرتبطة ومعتمدة حتى الآن.":"لا توجد نتائج منشورة لحسابك حاليًا.";return;}
    const {data,error}=await client.from("school_results").select("academic_year,grade,seat_number,total,max_total,details,student_id").in("student_id",studentIds).eq("is_published",true).order("created_at",{ascending:false});
    if(error){target.textContent="تعذر تحميل النتائج حاليًا.";return;}
    if(!data?.length){target.textContent="لا توجد نتائج منشورة حتى الآن.";return;}
    data.forEach(item=>target.append(resultCard(item)));
  }
  async function loadAttendance(){
    const target=$("portalAttendance");if(!target)return;target.replaceChildren();
    let studentIds=[];
    if(currentProfile.role==="student")studentIds=[currentUser.id];
    if(currentProfile.role==="guardian"){
      const {data:links,error:linksError}=await client.from("guardian_student_links").select("student_id").eq("guardian_id",currentUser.id).eq("status","approved");
      if(linksError){target.textContent="تعذر تحميل بيانات الربط.";return;}
      studentIds=(links||[]).map(link=>link.student_id);
    }
    if(!studentIds.length){target.textContent=currentProfile.role==="guardian"?"لا توجد حسابات طلاب مرتبطة ومعتمدة لعرض الحضور.":"لا يوجد سجل حضور لحسابك حتى الآن.";return;}
    const {data,error}=await client.from("school_attendance").select("attendance_date,status,notes").in("student_id",studentIds).order("attendance_date",{ascending:false}).limit(60);
    if(error){target.textContent="تعذر تحميل سجل الحضور.";return;}
    if(!data?.length){target.textContent="لا يوجد سجل حضور لحسابك حتى الآن.";return;}
    data.forEach(item=>{const row=document.createElement("article");row.className="portal-message-card";const b=document.createElement("b");b.textContent=item.attendance_date;const p=document.createElement("p");p.textContent=({present:"حاضر",absent:"غائب",late:"متأخر",excused:"غياب بعذر"}[item.status]||item.status)+(item.notes?" • "+item.notes:"");row.append(b,p);target.append(row);});
  }
  async function loadServiceRequests(){
    const target=$("portalServiceRequests");if(!target)return;target.replaceChildren();
    const {data,error}=await client.from("school_service_requests").select("request_type,subject,details,status,admin_reply,created_at").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(30);
    if(error){target.textContent="تعذر تحميل طلباتك.";return;}
    if(!data?.length){target.textContent="لم ترسل طلبات خدمات بعد.";return;}
    data.forEach(item=>{const card=document.createElement("article");card.className="portal-message-card";const b=document.createElement("b");b.textContent=item.subject;const p=document.createElement("p");p.textContent=item.details;const m=document.createElement("small");m.textContent=({pending:"قيد المراجعة",in_progress:"قيد التنفيذ",completed:"مكتمل",rejected:"مرفوض"}[item.status]||item.status);card.append(b,m,p);if(item.admin_reply){const q=document.createElement("blockquote");q.textContent="رد الإدارة: "+item.admin_reply;card.append(q);}target.append(card);});
  }
  const serviceForm=$("serviceRequestForm");
  if(serviceForm)serviceForm.addEventListener("submit",async event=>{
    event.preventDefault();if(currentProfile?.status!=="approved")return;
    const button=serviceForm.querySelector("button[type=submit]");button.disabled=true;
    const {error}=await client.from("school_service_requests").insert({user_id:currentUser.id,request_type:$("serviceRequestType").value,subject:$("serviceRequestSubject").value.trim(),details:$("serviceRequestDetails").value.trim()});
    button.disabled=false;if(error){setStatus("serviceRequestStatus","تعذر إرسال الطلب: "+error.message,true);return;}
    serviceForm.reset();setStatus("serviceRequestStatus","تم إرسال طلبك إلى الإدارة.");await loadServiceRequests();
  });
  async function loadComplaintNotifications(){
    const target=$("portalComplaintNotifications");if(!target||!currentUser)return;
    const {data,error}=await client.from("school_complaint_notifications")
      .select("id,title,body,read_at,created_at")
      .eq("recipient_user_id",currentUser.id)
      .order("created_at",{ascending:false}).limit(20);
    if(error){target.textContent="تعذر تحميل التنبيهات حاليًا.";return;}
    target.replaceChildren();
    if(!data?.length){target.textContent="لا توجد تنبيهات جديدة. ستظهر هنا أي تحديثات على شكاواك ومقترحاتك.";return;}
    data.forEach(item=>{
      const card=document.createElement("article");card.className="portal-message-card";
      if(!item.read_at)card.dataset.unread="true";
      const heading=document.createElement("b");heading.textContent=item.title;
      const body=document.createElement("p");body.textContent=item.body;
      const meta=document.createElement("small");meta.textContent=new Date(item.created_at).toLocaleString("ar-EG")+(item.read_at?" • تمت القراءة":" • جديد");
      card.append(heading,body,meta);
      if(!item.read_at){
        const mark=document.createElement("button");mark.type="button";mark.className="secondary-btn";mark.textContent="تحديد كمقروء";
        mark.addEventListener("click",async()=>{
          mark.disabled=true;
          const {error:updateError}=await client.from("school_complaint_notifications").update({read_at:new Date().toISOString()}).eq("id",item.id).eq("recipient_user_id",currentUser.id);
          if(updateError){mark.disabled=false;return setStatus("complaintStatus","تعذر تحديث حالة التنبيه.",true);}
          await loadComplaintNotifications();
        });
        card.append(mark);
      }
      target.append(card);
    });
  }
  async function loadComplaints(){
    const target=$("portalComplaints");target.replaceChildren();
    const {data,error}=await client.from("school_complaints").select("category,subject,message,status,admin_reply,created_at,replied_at").eq("submitted_by",currentUser.id).order("created_at",{ascending:false}).limit(30);
    if(error){target.textContent="تعذر تحميل رسائلك.";return;}
    if(!data?.length){target.textContent="لم ترسل أي شكاوى أو مقترحات بعد.";return;}
    data.forEach(item=>{
      const card=document.createElement("article");card.className="portal-message-card";
      const heading=document.createElement("b");heading.textContent=item.subject;
      const meta=document.createElement("small");meta.textContent=item.category+" • "+({new:"جديدة",in_progress:"قيد المتابعة",resolved:"تم الحل",closed:"مغلقة"}[item.status]||item.status);
      const body=document.createElement("p");body.textContent=item.message;
      card.append(heading,meta,body);
      if(item.admin_reply){const reply=document.createElement("blockquote");reply.textContent="رد الإدارة: "+item.admin_reply;card.append(reply)}
      target.append(card);
    });
  }
  $("complaintForm").addEventListener("submit",async event=>{
    event.preventDefault();
    if(currentProfile?.status!=="approved")return;
    const button=event.currentTarget.querySelector("button[type=submit]");button.disabled=true;
    const {error}=await client.from("school_complaints").insert({
      submitted_by:currentUser.id,
      related_student_id:currentProfile.role==="student"?currentUser.id:null,
      category:$("complaintCategory").value,
      subject:$("complaintSubject").value.trim(),
      message:$("complaintMessage").value.trim()
    });
    button.disabled=false;
    if(error)return setStatus("complaintStatus","تعذر إرسال الرسالة: "+error.message,true);
    event.currentTarget.reset();setStatus("complaintStatus","تم إرسال رسالتك إلى إدارة المدرسة.");
    await loadComplaints();
  });
  $("guardianLinkForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const button=event.currentTarget.querySelector("button[type=submit]");button.disabled=true;
    setStatus("guardianLinkStatus","جارٍ التحقق من بيانات الطالب…");
    const {data,error}=await client.functions.invoke("request-guardian-link",{body:{
      student_name:$("linkedStudentName").value.trim(),
      seat_number:$("linkedStudentSeat").value.trim(),
      relationship:$("relationship").value
    }});
    button.disabled=false;
    if(error||data?.error)return setStatus("guardianLinkStatus",data?.error||"تعذر إرسال طلب الربط.",true);
    setStatus("guardianLinkStatus",data.message||"تم إرسال الطلب.");
    event.currentTarget.reset();await loadGuardianLinks();
  });
  async function loadGuardianLinks(){
    const target=$("guardianLinksList");target.replaceChildren();
    const {data,error}=await client.from("guardian_student_links").select("id,student_id,status,relationship,created_at").eq("guardian_id",currentUser.id).order("created_at",{ascending:false});
    if(error){target.textContent="تعذر تحميل طلبات الربط.";return;}
    if(!data?.length){target.textContent="لم ترسل طلبات ربط بعد.";return;}
    const studentIds=data.map(item=>item.student_id);
    const {data:students}=await client.from("user_profiles").select("id,display_name,seat_number").in("id",studentIds);
    const studentMap=new Map((students||[]).map(student=>[student.id,student]));
    data.forEach(item=>{
      const row=document.createElement("p");row.className="link-status";
      const student=studentMap.get(item.student_id);
      const studentLabel=student?(student.display_name+" • رقم الجلوس "+(student.seat_number||"—")):"بيانات الطالب بعد اعتماد الربط";
      row.textContent=studentLabel+" • "+(item.relationship||"ولي أمر")+" • "+({pending:"بانتظار مراجعة الإدارة",approved:"تم اعتماد الربط",rejected:"تم رفض الطلب"}[item.status]||item.status);
      target.append(row);
    });
  }
  $("portalLogout").addEventListener("click",async()=>{
    await client.auth.signOut();currentUser=null;currentProfile=null;
    if(complaintNotificationTimer){clearInterval(complaintNotificationTimer);complaintNotificationTimer=null;}
    $("dashboardArea").hidden=true;$("authArea").hidden=false;toggleAuthTab("login");
    setStatus("authStatus","تم تسجيل الخروج بأمان.");
  });
  client.auth.getSession().then(({data})=>{if(data.session?.user)loadPortal(data.session.user)});
})();