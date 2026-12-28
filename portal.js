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
    $("passwordRecoveryForm").hidden=tab!=="reset";
  }
  document.querySelectorAll("[data-auth-tab]").forEach(button=>button.addEventListener("click",()=>toggleAuthTab(button.dataset.authTab)));
  if(requestedTab==="signup"||requestedTab==="login"||requestedTab==="reset")toggleAuthTab(requestedTab);
  $("signupRole").addEventListener("change",()=>{
    $("studentSignupFields").hidden=$("signupRole").value!=="student";
  });
  if(!client){
    setStatus("authStatus","تعذر الاتصال بخدمة الحسابات. حاول تحديث الصفحة.",true);
    return;
  }
  $("forgotPasswordBtn").addEventListener("click",async()=>{
    const loginValue=$("loginIdentifier").value.trim();
    let email=loginValue.includes("@")?loginValue.toLowerCase():$("signupEmail").value.trim().toLowerCase();
    if(!email)email=prompt("اكتب البريد الإلكتروني المسجل في حسابك:");
    if(!email||! /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)){
      return setStatus("authStatus","اكتب بريدًا إلكترونيًا صحيحًا لاستلام رابط الاستعادة.",true);
    }
    const button=$("forgotPasswordBtn");button.disabled=true;
    setStatus("authStatus","جارٍ إرسال طلب استعادة كلمة المرور…");
    try{
      const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname+"?tab=reset"});
      if(error)throw error;
      setStatus("authStatus","إذا كان البريد مسجلًا، فسيصلك رابط استعادة. افحص البريد الوارد وغير الهام.");
    }catch(error){
      setStatus("authStatus","تعذر إرسال رابط الاستعادة حاليًا. تأكد من إعداد رابط الموقع والبريد ثم حاول مرة أخرى.",true);
    }finally{button.disabled=false;}
  });
  client.auth.onAuthStateChange((event)=>{
    if(event==="PASSWORD_RECOVERY"){
      toggleAuthTab("reset");
      setStatus("authStatus","أدخل كلمة مرور جديدة لحسابك.");
    }
  });
  $("passwordRecoveryForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const password=$("recoveryPassword").value;
    const confirmation=$("recoveryPasswordConfirm").value;
    if(password.length<8)return setStatus("authStatus","كلمة المرور يجب ألا تقل عن 8 أحرف.",true);
    if(password!==confirmation)return setStatus("authStatus","كلمتا المرور غير متطابقتين.",true);
    const button=event.currentTarget.querySelector('button[type="submit"]');button.disabled=true;
    const {error}=await client.auth.updateUser({password});
    button.disabled=false;
    if(error)return setStatus("authStatus","تعذر تحديث كلمة المرور. قد يكون رابط الاستعادة منتهي الصلاحية؛ اطلب رابطًا جديدًا.",true);
    await client.auth.signOut();
    event.currentTarget.reset();
    toggleAuthTab("login");
    history.replaceState({},document.title,location.pathname+"?tab=login");
    setStatus("authStatus","تم تحديث كلمة المرور. يمكنك تسجيل الدخول الآن.");
  });
  $("portalLoginForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const button=event.currentTarget.querySelector("button[type=submit]");button.disabled=true;
    setStatus("authStatus","جارٍ التحقق من الحساب…");
    const identifier=$("loginIdentifier").value.trim();
    let sessionData=null;
    if(identifier.includes("@")){
      const {data,error}=await client.auth.signInWithPassword({email:identifier.toLowerCase(),password:$("loginPassword").value});
      if(error){button.disabled=false;return setStatus("authStatus","اسم المستخدم أو البريد الإلكتروني أو كلمة المرور غير صحيحة.",true);}
      sessionData=data;
    }else{
      const {data,error}=await client.functions.invoke("username-login",{body:{username:identifier,password:$("loginPassword").value}});
      if(error||data?.error||!data?.session){button.disabled=false;return setStatus("authStatus",data?.error||"اسم المستخدم أو كلمة المرور غير صحيحة.",true);}
      const {data:session,error:sessionError}=await client.auth.setSession(data.session);
      if(sessionError){button.disabled=false;return setStatus("authStatus","تم التحقق من الحساب لكن تعذر إنشاء جلسة الدخول. حاول مرة أخرى.",true);}
      sessionData=session;
    }
    button.disabled=false;
    await loadPortal(sessionData.user);
  });
  let pendingSignupEmail = "";
  const resendButton = $("resendSignupConfirmation");
  resendButton.addEventListener("click",async()=>{
    if(!pendingSignupEmail)return;
    resendButton.disabled=true;
    setStatus("authStatus","جارٍ إعادة إرسال رسالة التأكيد…");
    try{
      const {error}=await client.auth.resend({type:"signup",email:pendingSignupEmail,options:{emailRedirectTo:location.origin+location.pathname}});
      if(error)throw error;
      setStatus("authStatus","تم طلب إعادة إرسال رسالة التأكيد. افحص الوارد والبريد غير الهام.");
    }catch(error){
      setStatus("authStatus","تعذر إرسال رسالة التأكيد حاليًا. انتظر قليلًا ثم حاول مرة أخرى.",true);
    }finally{resendButton.disabled=false;}
  });
  $("portalSignupForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const button=form.querySelector("button[type=submit]");
    const email=$("signupEmail").value.trim().toLowerCase();
    const password=$("signupPassword").value;
    const confirmation=$("signupPasswordConfirm").value;
    const role=$("signupRole").value;
    const name=$("signupName").value.trim();
    const username=$("signupUsername").value.trim().toLowerCase();
    if(name.length<4)return setStatus("authStatus","اكتب الاسم بالكامل (4 أحرف على الأقل).",true);
    if(!/^[a-z0-9._-]{3,24}$/.test(username))return setStatus("authStatus","اسم المستخدم يجب أن يكون من 3 إلى 24 حرفًا إنجليزيًا أو رقمًا، ويمكن استخدام النقطة والشرطة والشرطة السفلية.",true);
    if(password.length<8)return setStatus("authStatus","كلمة المرور يجب ألا تقل عن 8 أحرف.",true);
    if(password!==confirmation)return setStatus("authStatus","كلمتا المرور غير متطابقتين. راجعهما وحاول مرة أخرى.",true);
    if(role==="student"&&(!$("signupGrade").value.trim()||!$("signupClass").value.trim()))
      return setStatus("authStatus","اختر الصف الدراسي واكتب الفصل قبل إنشاء حساب الطالب.",true);
    button.disabled=true;
    resendButton.hidden=true;
    setStatus("authStatus","جارٍ إنشاء الحساب والتحقق من البيانات…");
    const metadata={
      display_name:name,
      username,
      phone:$("signupPhone").value.trim(),
      requested_role:role,
      grade:role==="student"?$("signupGrade").value.trim():"",
      class_name:role==="student"?$("signupClass").value.trim():"",
      seat_number:role==="student"?$("signupSeat").value.trim():""
    };
    try{
      const {data,error}=await client.auth.signUp({
        email,
        password,
        options:{data:metadata,emailRedirectTo:location.origin+location.pathname}
      });
      if(error){
        const message=error.message||"";
        if(/already registered|already exists|user already/i.test(message))
          return setStatus("authStatus","هذا البريد مسجل بالفعل. انتقل إلى تسجيل الدخول أو استخدم بريدًا آخر.",true);
        if(/password/i.test(message))
          return setStatus("authStatus","كلمة المرور غير مقبولة. استخدم 8 أحرف على الأقل واختر كلمة مرور أقوى.",true);
        if(/rate limit|too many requests/i.test(message))
          return setStatus("authStatus","تم إرسال طلبات كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مجددًا.",true);
        return setStatus("authStatus","تعذر إنشاء الحساب حاليًا. راجع البيانات وحاول مرة أخرى.",true);
      }
      if(!data.user)return setStatus("authStatus","لم تُرجع خدمة الحسابات بيانات الحساب. حاول مرة أخرى.",true);
      if(data.session){
        setStatus("authStatus","تم إنشاء حسابك بنجاح! 🎉 يمكنك الآن تصفح الموقع، وسيتم تفعيل حسابك بالكامل بعد مراجعة المسؤول.");
        await loadPortal(data.user);
      }else{
        pendingSignupEmail=email;
        resendButton.hidden=false;
        setStatus("authStatus","تم إنشاء حسابك بنجاح! 🎉 يمكنك الآن تصفح الموقع، وسيتم تفعيل حسابك بالكامل بعد مراجعة المسؤول. ستحتاج إلى تأكيد بريدك الإلكتروني قبل تسجيل الدخول.");
      }
    }catch(error){
      setStatus("authStatus","حدث خطأ أثناء الاتصال بخدمة الحسابات. تحقق من الإنترنت ثم حاول مرة أخرى.",true);
    }finally{button.disabled=false;}
  });
  $("accountProfileForm").addEventListener("submit",async event=>{
    event.preventDefault();
    if(!currentUser||!currentProfile)return;
    const name=$("profileDisplayName").value.trim();
    const phone=$("profilePhone").value.trim();
    if(name.length<4)return setStatus("accountProfileStatus","اكتب الاسم بالكامل (4 أحرف على الأقل).",true);
    const button=$("saveAccountProfile");button.disabled=true;
    setStatus("accountProfileStatus","جارٍ حفظ بيانات الملف الشخصي…");
    try{
      const {error}=await client.from("user_profiles")
        .update({display_name:name,phone}).eq("id",currentUser.id);
      if(error)throw error;
      currentProfile.display_name=name;currentProfile.phone=phone;
      $("welcomeName").textContent="أهلًا، "+name;
      setStatus("accountProfileStatus","تم تحديث الاسم ورقم الهاتف بنجاح.");
    }catch{
      setStatus("accountProfileStatus","تعذر حفظ التعديلات. حدّث الصفحة وحاول مرة أخرى.",true);
    }finally{button.disabled=false;}
  });
  $("requestPasswordReset").addEventListener("click",async()=>{
    if(!currentUser?.email)return setStatus("accountProfileStatus","لا يوجد بريد إلكتروني مرتبط بالحساب.",true);
    const button=$("requestPasswordReset");button.disabled=true;
    setStatus("accountProfileStatus","جارٍ إرسال رابط تغيير كلمة المرور إلى بريدك المسجل…");
    try{
      const {error}=await client.auth.resetPasswordForEmail(currentUser.email,{redirectTo:location.origin+location.pathname+"?tab=reset"});
      if(error)throw error;
      setStatus("accountProfileStatus","إذا كان البريد صالحًا، فسيصلك رابط تغيير كلمة المرور. افحص الوارد وغير الهام.");
    }catch{
      setStatus("accountProfileStatus","تعذر إرسال رابط تغيير كلمة المرور حاليًا. حاول لاحقًا.",true);
    }finally{button.disabled=false;}
  });
  async function loadPortal(user){
    currentUser=user;
    const {data:profile,error}=await client.from("user_profiles").select("id,display_name,phone,username,role,status,grade,class_name,seat_number").eq("id",user.id).single();
    if(error||!profile){setStatus("authStatus","تم تسجيل الدخول لكن تعذر تحميل ملف الحساب. تواصل مع إدارة الموقع.",true);return;}
    currentProfile=profile;
    $("authArea").hidden=true;$("dashboardArea").hidden=false;
    $("welcomeName").textContent="أهلًا، "+(profile.display_name||"بك");
    $("profileSummary").textContent=({student:"طالب",guardian:"ولي أمر",teacher:"معلم"}[profile.role]||"مستخدم")+" • "+(profile.grade||"")+(profile.class_name?" • الفصل "+profile.class_name:"");
    $("profileDisplayName").value=profile.display_name||"";
    $("profilePhone").value=profile.phone||"";
    $("profileEmail").value=user.email||"";
    $("profileUsername").value=profile.username||"";
    $("profileSchoolData").textContent=[
      "نوع الحساب: "+({student:"طالب",guardian:"ولي أمر",teacher:"معلم"}[profile.role]||"مستخدم"),
      profile.grade?"الصف: "+profile.grade:"",
      profile.class_name?"الفصل: "+profile.class_name:"",
      profile.seat_number?"رقم الجلوس: "+profile.seat_number:""
    ].filter(Boolean).join(" • ");
    $("pendingNotice").hidden=profile.status==="approved";
    $("approvedDashboard").hidden=profile.status!=="approved";
    if(profile.status!=="approved"){
      $("pendingNotice").querySelector("b").textContent=profile.status==="rejected"?"تعذر اعتماد الحساب":"طلبك قيد المراجعة";
      $("pendingNotice").querySelector("p").textContent=profile.status==="rejected"?"يرجى التواصل مع إدارة المدرسة لمراجعة بيانات التسجيل.":"تم إنشاء حسابك بنجاح! 🎉 يمكنك الآن تصفح الموقع، وسيتم تفعيل حسابك بالكامل بعد مراجعة المسؤول.";
      return;
    }
    $("teacherNotice").hidden=profile.role!=="teacher";
    if(profile.role==="student")await loadStudentIdentityStatus();
    else if($("studentIdentityPanel"))$("studentIdentityPanel").hidden=true;
    if(profile.role==="guardian"){ $("guardianLinkPanel").hidden=false; await loadGuardianLinks(); }
    else if($("guardianLinkPanel"))$("guardianLinkPanel").hidden=true;
    await Promise.all([loadResults(),loadComplaints(),loadAttendance(),loadServiceRequests(),loadComplaintNotifications()]);
    if(complaintNotificationTimer)clearInterval(complaintNotificationTimer);
    complaintNotificationTimer=setInterval(loadComplaintNotifications,60000);
    const nextPage=new URLSearchParams(location.search).get("next");
    if(nextPage==="forum.html")location.href="forum.html";
  }
  function resultCard(item){
    const card=document.createElement("article");card.className="portal-result-card";
    const title=document.createElement("b");title.textContent=item.exam_title||"نتيجة دراسية";
    const meta=document.createElement("small");
    meta.textContent=(item.academic_year||"")+(currentProfile.role==="guardian"?" • "+(item.student_name||"الطالب")+" • رقم الجلوس "+(item.seat_number||"—"):" • رقم الجلوس "+(item.seat_number||"—"));
    const heading=document.createElement("strong");heading.textContent="تفاصيل الدرجات";
    card.append(title,meta,heading);
    if(item.grades&&typeof item.grades==="object"){
      const list=document.createElement("dl");
      Object.entries(item.grades).forEach(([key,value])=>{
        const dt=document.createElement("dt");dt.textContent=key;
        const dd=document.createElement("dd");dd.textContent=String(value);
        list.append(dt,dd);
      });
      card.append(list);
    }else{
      const note=document.createElement("p");note.textContent="لا توجد تفاصيل درجات مسجلة في هذا الكشف.";card.append(note);
    }
    return card;
  }
  async function loadResults(){
    const target=$("portalResults");target.replaceChildren();
    if(!["student","guardian"].includes(currentProfile?.role)){target.textContent="خدمة النتائج متاحة للطالب وولي الأمر فقط.";return;}
    const {data,error}=await client.rpc("get_my_school_results");
    if(error){target.textContent="تعذر تحميل النتائج المنشورة لحسابك حاليًا.";return;}
    if(!data?.length){target.textContent="لا توجد نتائج منشورة مرتبطة بحسابك حتى الآن.";return;}
    data.forEach(item=>target.append(resultCard(item)));
  }

  async function loadStudentIdentityStatus(){
    const panel=$("studentIdentityPanel");
    if(!panel||currentProfile?.role!=="student")return;
    panel.hidden=false;
    const status=$("studentIdentityStatus");
    const button=$("requestStudentIdentityBtn");
    button.hidden=true;
    const {data,error}=await client.rpc("get_my_student_identity_status");
    if(error){status.textContent="تعذر تحميل حالة ربط الهوية المدرسية.";return;}
    if(data?.linked){
      status.textContent="تم اعتماد هويتك المدرسية وربط حسابك بسجل المدرسة. سيظهر سجل الحضور المعتمد المرتبط بحسابك.";
      return;
    }
    if(data?.request_status==="pending"){
      status.textContent="تم إرسال طلب ربط هويتك إلى إدارة المدرسة، وهو قيد المراجعة. لن يظهر سجل الحضور قبل اعتماد الربط.";
      return;
    }
    if(data?.request_status==="rejected"){
      status.textContent="لم يتم اعتماد طلب الربط السابق. السبب: "+(data.review_reason||"يرجى مراجعة إدارة المدرسة.");
      button.textContent="إعادة إرسال طلب الربط";
    }else{
      status.textContent="ارسل طلبًا لربط حسابك بسجلك المدرسي. ستراجع الإدارة الاسم والصف والفصل قبل إظهار أي بيانات.";
      button.textContent="إرسال طلب ربط الهوية المدرسية";
    }
    button.hidden=false;
  }
  $("requestStudentIdentityBtn")?.addEventListener("click",async()=>{
    const button=$("requestStudentIdentityBtn");
    button.disabled=true;
    const {data,error}=await client.rpc("submit_my_student_identity_request");
    button.disabled=false;
    if(error){$("studentIdentityStatus").textContent="تعذر إرسال الطلب: "+error.message;return;}
    await loadStudentIdentityStatus();
  });
  async function loadGuardianLinks(){
    const target=$("guardianLinksList");if(!target)return;target.replaceChildren();
    const {data:links,error}=await client.from("guardian_student_links")
      .select("id,student_id,status,relationship,created_at")
      .eq("guardian_id",currentUser.id).order("created_at",{ascending:false}).limit(20);
    if(error){target.textContent="تعذر تحميل طلبات الربط حاليًا.";return;}
    if(!links?.length){target.textContent="لم ترسل طلبات ربط بعد.";return;}
    const approvedIds=links.filter(item=>item.status==="approved").map(item=>item.student_id);
    let people=[];
    if(approvedIds.length){
      const result=await client.from("user_profiles").select("id,display_name,grade,class_name").in("id",approvedIds);
      if(!result.error)people=result.data||[];
    }
    const peopleMap=new Map(people.map(item=>[item.id,item]));
    links.forEach(item=>{
      const card=document.createElement("article");card.className="portal-message-card";
      const person=peopleMap.get(item.student_id);
      const title=document.createElement("b");
      title.textContent=person?.display_name||(item.status==="pending"?"طلب ربط قيد المراجعة":"طلب ربط طالب");
      const detail=document.createElement("p");
      detail.textContent=(person?[person.grade,person.class_name?"الفصل "+person.class_name:""].filter(Boolean).join(" • "):"")+
        (item.relationship?" • صلة القرابة: "+item.relationship:"");
      const state=document.createElement("small");
      state.textContent=({pending:"بانتظار مراجعة إدارة المدرسة",approved:"تم اعتماد الربط",rejected:"تم رفض الطلب"}[item.status]||"حالة غير محددة")+
        " • "+new Date(item.created_at).toLocaleDateString("ar-EG");
      card.append(title,detail,state);target.append(card);
    });
  }
  const guardianLinkForm=$("guardianLinkForm");
  if(guardianLinkForm)guardianLinkForm.addEventListener("submit",async event=>{
    event.preventDefault();
    if(currentProfile?.role!=="guardian"||currentProfile?.status!=="approved")return;
    const button=guardianLinkForm.querySelector('button[type="submit"]');button.disabled=true;
    setStatus("guardianLinkStatus","جارٍ إرسال طلب الربط بأمان…");
    try{
      const {data,error}=await client.functions.invoke("request-guardian-link",{body:{
        student_name:$("guardianStudentName").value.trim(),
        seat_number:$("guardianStudentSeat").value.trim(),
        relationship:$("guardianRelationship").value
      }});
      if(error||data?.error){setStatus("guardianLinkStatus",data?.error||"تعذر إرسال الطلب. حاول مرة أخرى.",true);return;}
      guardianLinkForm.reset();
      setStatus("guardianLinkStatus",data?.message||"تم إرسال طلب الربط إلى إدارة المدرسة.");
      await loadGuardianLinks();
    }catch{
      setStatus("guardianLinkStatus","تعذر الاتصال بخدمة ربط الأبناء. حاول مرة أخرى.",true);
    }finally{button.disabled=false;}
  });
  async function loadAttendance(){
    const target=$("portalAttendance");if(!target)return;target.replaceChildren();
    let studentIds=[];
    if(currentProfile.role==="student")studentIds=[currentUser.id];
    if(currentProfile.role==="guardian"){
      const {data:links,error:linksError}=await client.from("guardian_student_links")
        .select("student_id").eq("guardian_id",currentUser.id).eq("status","approved");
      if(linksError){target.textContent="تعذر تحميل الأبناء المرتبطين بحسابك.";return;}
      studentIds=(links||[]).map(item=>item.student_id);
    }
    if(!studentIds.length){target.textContent=currentProfile.role==="guardian"?"بعد اعتماد ربط أحد الأبناء ستظهر سجلات الحضور هنا.":"لا يوجد سجل حضور مرتبط بحسابك حتى الآن.";return;}
    const {data,error}=await client.from("school_attendance").select("attendance_date,status,notes").eq("approval_status","approved").in("student_id",studentIds).order("attendance_date",{ascending:false}).limit(60);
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
  $("portalLogout").addEventListener("click",async()=>{
    await client.auth.signOut();currentUser=null;currentProfile=null;
    if(complaintNotificationTimer){clearInterval(complaintNotificationTimer);complaintNotificationTimer=null;}
    $("dashboardArea").hidden=true;$("authArea").hidden=false;toggleAuthTab("login");
    setStatus("authStatus","تم تسجيل الخروج بأمان.");
  });
  client.auth.getSession().then(({data})=>{if(data.session?.user)loadPortal(data.session.user)});
})();