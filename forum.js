(()=>{
const $=id=>document.getElementById(id);
const gate=$("forumGate"),workspace=$("forumWorkspace");
if(!window.supabase?.createClient||!window.SCHOOL_SUPABASE_URL||!window.SCHOOL_SUPABASE_ANON_KEY){gate.textContent="خدمة المنتدى غير متاحة حاليًا.";return;}
const db=window.supabase.createClient(window.SCHOOL_SUPABASE_URL,window.SCHOOL_SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let user=null,profile=null,member=null,settings=null,channel=null,notificationChannel=null,activeCategory="all",activeClassGroup="all",activeFeed="all",sortOrder="newest",savedMessageIds=new Set(),selectedAttachment=null,mediaRecorder=null,recordingStream=null,recordedChunks=[],pinnedMessageIds=new Set(),searchTimer=null,forumGroups=[],forumClassGroups=[],dmRefreshTimer=null;
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const fmt=value=>new Date(value).toLocaleString("ar-EG",{dateStyle:"medium",timeStyle:"short"});
function gateView(title,body,links=""){gate.replaceChildren(node("h2","",title),node("p","",body));if(links){const wrap=node("div","forum-gate-actions");wrap.innerHTML=links;gate.append(wrap);}}
function updateStatus(text,error=false){$("forumMessageStatus").textContent=text;$("forumMessageStatus").style.color=error?"#a33":"var(--muted)";}
async function init(){
 const {data:sessionData}=await db.auth.getSession();user=sessionData.session?.user;
 if(!user){gateView("سجّل الدخول أولًا","المنتدى مخصص لأعضاء المدرسة المسجلين والمعتمدين فقط.",'<a class="auth-login-btn" href="portal.html?tab=login&next=forum.html">تسجيل الدخول</a><a class="auth-signup-btn" href="portal.html?tab=signup&next=forum.html">إنشاء حساب</a>');return;}
 // Load independent account checks together to avoid serial network waits.
 const [profileResult,settingsResult,memberResult]=await Promise.all([
  db.from("user_profiles").select("id,display_name,role,status").eq("id",user.id).maybeSingle(),
  db.from("school_forum_settings").select("*").eq("id",1).maybeSingle(),
  db.from("school_forum_members").select("*").eq("user_id",user.id).maybeSingle()
 ]);
 const p=profileResult.data;
 if(profileResult.error||!p){gateView("تعذر التحقق من الحساب","تأكد من اكتمال التسجيل أو تواصل مع إدارة المدرسة.");return;}
 profile=p;
 if(p.status!=="approved"){gateView("الحساب قيد المراجعة","لن تتمكن من دخول المنتدى إلا بعد اعتماد حسابك من إدارة المدرسة.",'<a class="auth-login-btn" href="portal.html">العودة إلى بوابة الحساب</a>');return;}
 const allowedForumRoles=["student","teacher","guardian"];if(!allowedForumRoles.includes(p.role)&&user.app_metadata?.role!=="admin"){gateView("هذه المساحة لأعضاء مجتمع المدرسة","يسمح بالدخول للطلاب والمعلمين وأولياء الأمور المعتمدين فقط.");return;}
 settings=settingsResult.data;
 if(settingsResult.error||!settings){gateView("تعذر تحميل إعدادات المنتدى","حاول تحديث الصفحة لاحقًا.");return;}
 const forumTitle=$("forumTitle");if(forumTitle)forumTitle.textContent="مجتمع مدرسة الحسينية الثانوية العسكرية";
 if(!settings.is_open&&user.app_metadata?.role!=="admin"){gateView("المنتدى مغلق حاليًا","أوقفت إدارة المدرسة المنتدى مؤقتًا. تابع الإعلانات لمعرفة موعد إعادة فتحه.");return;}
 if(user.app_metadata?.role!=="admin"){
  if(memberResult.error){gateView("تعذر التحقق من عضوية المنتدى","حدّث الصفحة وحاول مرة أخرى.");return;}
  member=memberResult.data;
  if(!member){renderTermsGate();return;}
  if(member.is_banned){gateView("تم إيقاف عضويتك","تواصل مع إدارة المدرسة لمراجعة قرار الإيقاف.");return;}
 }else{member=memberResult.data;}
 if(!notificationOnboardingComplete()){renderNotificationGate();return;}
 await enterForumWorkspace();
}
function notificationOnboardingComplete(){
 try{return localStorage.getItem("schoolForumNotifications:"+user.id)==="done"||("Notification"in window&&Notification.permission==="granted");}catch(e){return false;}
}
function renderTermsGate(){
 gate.hidden=false;workspace.hidden=true;gate.classList.add("forum-gate-welcome");gate.replaceChildren();
 const step=node("span","forum-gate-step","الخطوة ١ من ٢"),icon=node("div","forum-gate-icon","🤝"),title=node("h2","","أهلًا بك في مجتمع المدرسة");
 const intro=node("p","","مساحة واحدة تجمع الطلاب والمعلمين وأولياء الأمور للتواصل والتعاون وتبادل المعرفة باحترام.");
 const roles=node("div","forum-role-grid");
 [["🎓","الطلاب","للتعلم ومشاركة الأفكار"],["👩‍🏫","المعلمون","للتوجيه والإجابة عن الاستفسارات"],["👨‍👩‍👧","أولياء الأمور","لمتابعة المجتمع والتواصل"]].forEach(([ico,name,desc])=>{const item=node("div","forum-role-card");item.append(node("span","",ico),node("strong","",name),node("small","",desc));roles.append(item);});
 const rules=node("div","forum-rules-copy");rules.append(node("h3","","قواعد المشاركة"),node("p","",settings.rules||"احترم الجميع، والتزم بآداب الحوار، ولا تنشر بياناتك الشخصية أو محتوى مخالفًا."));
 const label=node("label","forum-rules-accept"),check=document.createElement("input");check.type="checkbox";check.id="acceptForumRules";label.append(check,node("span","","قرأت الشروط وأوافق عليها وأتعهد بالالتزام بها."));
 const btn=node("button","forum-primary-btn","موافق، متابعة إلى الإشعارات ←");btn.type="button";btn.disabled=true;check.addEventListener("change",()=>btn.disabled=!check.checked);
 btn.addEventListener("click",async()=>{btn.disabled=true;const {error}=await db.from("school_forum_members").insert({user_id:user.id});if(error){btn.disabled=false;gate.append(node("p","forum-gate-error","تعذر حفظ موافقتك. حدّث الصفحة وحاول مرة أخرى."));return;}await loadMember();});
 gate.append(step,icon,title,intro,roles,rules,label,btn);
}
function renderNotificationGate(){
 gate.hidden=false;workspace.hidden=true;gate.classList.add("forum-gate-welcome");gate.replaceChildren();
 const step=node("span","forum-gate-step","الخطوة ٢ من ٢"),icon=node("div","forum-gate-icon","🔔"),title=node("h2","","ابقَ على اطلاع دائم");
 const intro=node("p","","فعّل إشعارات المنتدى لتصلك تنبيهات عند وجود مشاركات وتفاعلات جديدة من مجتمع المدرسة. يمكنك المتابعة دون تفعيلها.");
 const note=node("div","forum-notice-note","لن نرسل إشعارات النظام إلا بعد موافقتك من المتصفح.");
 const enable=node("button","forum-primary-btn","🔔 تفعيل الإشعارات والدخول"),skip=node("button","forum-secondary-btn","المتابعة بدون إشعارات");
 const finish=()=>{try{localStorage.setItem("schoolForumNotifications:"+user.id,"done");}catch(e){}enterForumWorkspace();};
 enable.addEventListener("click",async()=>{enable.disabled=true;if(!("Notification"in window)){note.textContent="هذا المتصفح لا يدعم إشعارات النظام. يمكنك المتابعة إلى المنتدى.";finish();return;}try{const result=await Notification.requestPermission();if(result==="granted"){note.textContent="تم تفعيل الإشعارات بنجاح.";finish();}else{note.textContent="لم يتم منح إذن الإشعارات. يمكنك المتابعة دونها.";enable.disabled=false;}}catch(e){note.textContent="تعذر طلب الإذن من المتصفح. يمكنك المتابعة دون إشعارات.";enable.disabled=false;}});
 skip.addEventListener("click",finish);gate.append(step,icon,title,intro,note,enable,skip);
}
async function enterForumWorkspace(){
const isMainAdmin=user.app_metadata?.role==="admin";
 // Reveal the workspace as soon as the account and essential group data are verified.
 gate.hidden=true;workspace.hidden=false;
 await Promise.all([loadForumGroups(),loadForumClassGroups()]);
 // Non-essential counters and admin reports must never block entry.
 loadDmUnread().catch(error=>console.warn("DM counter unavailable",error));
 $("forumComposerWrap").hidden=!isMainAdmin&&(!settings.posting_enabled||!member?.can_post);
 const notifyButton=$("forumNotifyPermission");if(notifyButton)notifyButton.hidden=true;
 const setActiveNav=id=>["forumNavHome","forumNavMessages","forumNavSettings"].forEach(key=>$(key).classList.toggle("active",key===id));
 const showHome=()=>{$("forumHomeView").hidden=false;$("forumMessagesView").hidden=true;$("forumSettingsView").hidden=true;workspace.classList.remove("forum-settings-active");setActiveNav("forumNavHome");loadForumDashboard();window.scrollTo({top:0,behavior:"smooth"});};
 const showMessages=()=>{$("forumHomeView").hidden=true;$("forumMessagesView").hidden=false;$("forumSettingsView").hidden=true;workspace.classList.remove("forum-settings-active");setActiveNav("forumNavMessages");loadMessages();window.scrollTo({top:0,behavior:"smooth"});};
 const showSettings=()=>{$("forumHomeView").hidden=true;$("forumMessagesView").hidden=true;$("forumSettingsView").hidden=false;workspace.classList.add("forum-settings-active");setActiveNav("forumNavSettings");window.scrollTo({top:0,behavior:"smooth"});};
 $("forumNavHome").addEventListener("click",showHome);
 $("forumNavMessages").addEventListener("click",showMessages);
 $("forumNavSettings").addEventListener("click",showSettings);
 $("forumHomeRefresh").addEventListener("click",loadForumDashboard);
 $("forumHomeAllMessages").addEventListener("click",showMessages);
 $("forumHomeView").addEventListener("click",event=>{const button=event.target.closest("[data-home-category]");if(!button)return;activeCategory=button.dataset.homeCategory;$("forumCategoryTabs").querySelectorAll("button").forEach(item=>item.classList.toggle("active",item.dataset.category===activeCategory));showMessages();loadMessages();});
 $("forumSettingsProfile").addEventListener("click",()=>openMemberProfile({user_id:user.id,author_name:profile.display_name||"ملفي الشخصي"}));
 $("forumSettingsLogout").addEventListener("click",async()=>{const button=$("forumSettingsLogout");if(!confirm("هل تريد تسجيل الخروج من حساب المنتدى؟"))return;button.disabled=true;button.querySelector("strong").textContent="جارٍ تسجيل الخروج…";const {error}=await db.auth.signOut();if(error){button.disabled=false;button.querySelector("strong").textContent="تسجيل الخروج";alert("تعذر تسجيل الخروج. حاول مرة أخرى.");return;}location.href="portal.html?tab=login&next=forum.html";});
 $("forumInboxButton").addEventListener("click",()=>openDirectMessages());
 setInterval(loadDmUnread,30000);
 if(isMainAdmin){$("forumAdminReports").hidden=false;$("forumReportsRefresh").addEventListener("click",async()=>{await Promise.all([loadForumReports(),loadDirectMessageReports()]);});Promise.all([loadForumReports(),loadDirectMessageReports()]).catch(error=>console.warn("Admin reports unavailable",error));}
 $("forumRefresh").addEventListener("click",loadMessages);
 const feedTabs=$("forumFeedTabs");feedTabs.addEventListener("click",event=>{const button=event.target.closest("[data-feed]");if(!button)return;activeFeed=button.dataset.feed;feedTabs.querySelectorAll("button").forEach(item=>item.classList.toggle("active",item===button));$("forumFeedTitle").textContent=activeFeed==="saved"?"المشاركات المحفوظة":"آخر المشاركات";loadMessages();});
 $("forumSortSelect").addEventListener("change",event=>{sortOrder=event.target.value;loadMessages();});
 const searchInput=$("forumSearchInput");searchInput.addEventListener("input",()=>{clearTimeout(searchTimer);searchTimer=setTimeout(loadMessages,300);});
 $("forumSearchClear").addEventListener("click",()=>{searchInput.value="";loadMessages();searchInput.focus();});
 $("forumCategoryTabs").addEventListener("click",event=>{const button=event.target.closest("[data-category]");if(!button)return;activeCategory=button.dataset.category;$("forumCategoryTabs").querySelectorAll("button").forEach(item=>item.classList.toggle("active",item===button));loadMessages();});
 const classFilter=$("forumClassGroupFilter");if(classFilter)classFilter.addEventListener("change",()=>{const value=classFilter.value;const selected=forumClassGroups.find(g=>g.id===value);selectForumCommunity(value,selected?.display_name||(value==="public"?"الإعلانات العامة":"المجتمع العام"));});

 const fileInput=$("forumAttachmentInput"),chooseFile=$("forumChooseAttachment"),recordStart=$("forumRecordStart"),recordStop=$("forumRecordStop"),recordStatus=$("forumRecordStatus"),preview=$("forumAttachmentPreview");
 const showAttachment=()=>{if(!selectedAttachment){preview.hidden=true;preview.replaceChildren();return;}preview.hidden=false;preview.replaceChildren(node("span","", "📎 "+selectedAttachment.name+" • "+Math.ceil(selectedAttachment.size/1024)+" KB"));const remove=node("button","","إزالة");remove.type="button";remove.addEventListener("click",()=>{selectedAttachment=null;fileInput.value="";showAttachment();});preview.append(remove);};
 chooseFile.addEventListener("click",()=>fileInput.click());
 fileInput.addEventListener("change",()=>{const file=fileInput.files?.[0];if(!file)return;const allowed=["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/webm","audio/webm","audio/ogg","audio/mpeg","audio/wav","audio/mp4","application/pdf","text/plain"];if(!allowed.includes(file.type)){updateStatus("نوع الملف غير مسموح به.",true);fileInput.value="";return;}const max=file.type.startsWith("video/")?50*1024*1024:file.type.startsWith("audio/")?15*1024*1024:20*1024*1024;if(file.size>max){updateStatus("حجم الملف أكبر من الحد المسموح لهذا النوع.",true);fileInput.value="";return;}selectedAttachment=file;showAttachment();});
 recordStart.addEventListener("click",async()=>{try{if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error("المتصفح لا يدعم التسجيل الصوتي.");recordingStream=await navigator.mediaDevices.getUserMedia({audio:true});const mime=["audio/webm;codecs=opus","audio/webm","audio/mp4"].find(x=>MediaRecorder.isTypeSupported(x));mediaRecorder=mime?new MediaRecorder(recordingStream,{mimeType:mime}):new MediaRecorder(recordingStream);recordedChunks=[];mediaRecorder.ondataavailable=e=>{if(e.data.size)recordedChunks.push(e.data);};mediaRecorder.onstop=()=>{const blob=new Blob(recordedChunks,{type:mediaRecorder.mimeType||"audio/webm"});const ext=blob.type.includes("mp4")?"m4a":"webm";selectedAttachment=new File([blob],"رسالة-صوتية-"+Date.now()+"."+ext,{type:blob.type});showAttachment();recordStatus.textContent="تم تجهيز التسجيل الصوتي للإرسال.";recordingStream?.getTracks().forEach(t=>t.stop());recordingStream=null;};mediaRecorder.start();recordStart.disabled=true;recordStop.disabled=false;recordStatus.textContent="جارٍ التسجيل… اضغط إيقاف عند الانتهاء."; }catch(e){recordStatus.textContent=e.message||"تعذر بدء التسجيل. تحقق من إذن الميكروفون."; }});
 recordStop.addEventListener("click",()=>{if(mediaRecorder?.state==="recording"){mediaRecorder.stop();recordStart.disabled=false;recordStop.disabled=true;}});
 $("forumMessageForm").addEventListener("submit",async event=>{event.preventDefault();let body=$("forumMessageInput").value.trim();if(!body&&!selectedAttachment){updateStatus("اكتب رسالة أو أرفق ملفًا أولًا.",true);return;}const button=event.currentTarget.querySelector('button[type="submit"]');button.disabled=true;updateStatus("جارٍ تجهيز المشاركة…");let attachment=null;if(selectedAttachment){const file=selectedAttachment;const ext=(file.name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"");const path=user.id+"/"+crypto.randomUUID()+"."+ext;const {error:uploadError}=await db.storage.from("school-forum-media").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});if(uploadError){button.disabled=false;updateStatus("تعذر رفع المرفق: "+uploadError.message,true);return;}const type=file.type.startsWith("image/")?"image":file.type.startsWith("video/")?"video":file.type.startsWith("audio/")?"audio": "file";attachment={attachment_path:path,attachment_name:file.name,attachment_mime:file.type,attachment_size:file.size,message_type:type};if(type==="audio"&&file.name.startsWith("رسالة-صوتية"))attachment.message_type="voice";if(!body)body=type==="voice"?"رسالة صوتية":"مرفق: "+file.name;}
 const category=$("forumMessageCategory").value;const classGroupId=$("forumMessageClassGroup")?.value||null;const payload={user_id:user.id,body,parent_id:null,category,class_group_id:classGroupId,...(attachment||{})};const {data:savedMessage,error}=await db.from("school_forum_messages").insert(payload).select("id").single();button.disabled=false;if(error||!savedMessage?.id){if(attachment)await db.storage.from("school-forum-media").remove([attachment.attachment_path]);updateStatus("لم يتم حفظ المشاركة. "+(error?.message||"حاول مرة أخرى."),true);return;}event.currentTarget.reset();selectedAttachment=null;showAttachment();recordStatus.textContent="يمكنك إرفاق صورة أو فيديو أو صوت أو PDF.";updateStatus("تم نشر مشاركتك بنجاح.");await loadMessages();});

 showHome();
 Promise.all([loadMessages(),loadNotifications(),loadForumDashboard()]).catch(error=>console.warn("Forum initial content load failed",error));
 channel=db.channel("school-forum-live").on("postgres_changes",{event:"*",schema:"public",table:"school_forum_messages"},()=>loadMessages()).on("postgres_changes",{event:"*",schema:"public",table:"school_forum_reactions"},()=>loadMessages()).on("postgres_changes",{event:"UPDATE",schema:"public",table:"school_forum_settings",filter:"id=eq.1"},()=>location.reload()).on("postgres_changes",{event:"UPDATE",schema:"public",table:"school_forum_members",filter:"user_id=eq."+user.id},()=>location.reload()).subscribe();
 notificationChannel=db.channel("school-forum-notifications-"+user.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"school_forum_notifications",filter:"recipient_id=eq."+user.id},payload=>{loadNotifications();}).subscribe();
}
async function loadMember(){const {data}=await db.from("school_forum_members").select("*").eq("user_id",user.id).maybeSingle();member=data;await init();}
function notify(item){const title="رسالة جديدة في منتدى المدرسة";const text="تم نشر رسالة جديدة في المنتدى. افتح المنتدى لمشاهدتها.";if("Notification"in window&&Notification.permission==="granted"&&document.hidden)new Notification(title,{body:text,tag:"school-forum-"+item.id});}
async function loadForumDashboard(){
 const stats=$("forumHomeStats"),latest=$("forumHomeLatest");if(!stats||!latest||!user)return;
 latest.replaceChildren(node("p","forum-muted","جارٍ تحديث أحدث المشاركات…"));
 const [posts,unread,recent]=await Promise.all([
  db.from("school_forum_messages").select("id",{count:"exact",head:true}),
  db.from("school_forum_notifications").select("id",{count:"exact",head:true}).eq("recipient_id",user.id).eq("is_read",false),
  db.from("school_forum_messages").select("id,author_name,body,created_at,category").order("created_at",{ascending:false}).limit(4)
 ]);
 const values=[posts.error?"—":String(posts.count||0),String(forumClassGroups.length),unread.error?"—":String(unread.count||0)];
 stats.replaceChildren(...values.map((value,index)=>{const card=node("article","");card.append(node("strong","",value),node("span","",["مشاركات متاحة","مجموعات الفصول","إشعارات غير مقروءة"][index]));return card;}));
 if(recent.error){latest.replaceChildren(node("p","forum-muted","تعذر تحميل أحدث المشاركات. يمكنك فتح صفحة الرسائل للتحديث."));return;}
 const categories=Object.fromEntries(forumGroups.map(g=>[g.category,g.display_name]));
 if(!recent.data?.length){latest.replaceChildren(node("p","forum-muted","لا توجد مشاركات حتى الآن. كن أول من يشارك المجتمع."));return;}
 latest.replaceChildren(...recent.data.map(item=>{const card=node("button","forum-home-latest-item");card.type="button";card.append(node("strong","",item.author_name||"عضو المنتدى"),node("span","",categories[item.category]||"مشاركة"),node("p","",item.body||"مرفق"),node("small","",fmt(item.created_at)));card.addEventListener("click",()=>{showMessages();$("forumSearchInput").value="";loadMessages().then(()=>{const target=document.querySelector(`[data-message-id="${item.id}"]`);target?.scrollIntoView({behavior:"smooth",block:"center"});});});return card;}));
}

async function loadMessages(){
 const target=$("forumMessages"),pinnedTarget=$("forumPinnedMessages"),pinnedSection=$("forumPinnedSection");
 target.replaceChildren(node("p","forum-muted","جارٍ تحميل المشاركات…"));
 const term=$("forumSearchInput").value.trim().replace(/[%,()]/g," ").replace(/\s+/g," ").slice(0,80);
 let pinRows=[];
 const {data:savedRows,savedError}=await db.from("school_forum_saved_messages").select("message_id").eq("user_id",user.id);
 if(savedError){target.replaceChildren(node("p","forum-muted","تعذر تحميل قائمة المحفوظات. حاول تحديث الصفحة."));return;}
 savedMessageIds=new Set((savedRows||[]).map(row=>row.message_id));
 const {data:pins}=await db.from("school_forum_pins").select("message_id,pinned_at").order("pinned_at",{ascending:false}).limit(30);
 pinRows=(pins||[]).filter(row=>activeFeed!=="saved"||savedMessageIds.has(row.message_id));pinnedMessageIds=new Set(pinRows.map(x=>x.message_id));
 let query=db.from("school_forum_messages").select("id,user_id,parent_id,author_name,body,created_at,category,class_group_id,attachment_path,attachment_name,attachment_mime,message_type").order("created_at",{ascending:sortOrder==="oldest"}).limit(100);
 if(activeFeed==="saved"){const ids=[...savedMessageIds];if(!ids.length){target.replaceChildren(node("p","forum-muted","لم تحفظ أي مشاركة بعد. اضغط على زر «حفظ» أسفل أي مشاركة لتجدها هنا."));pinnedSection.hidden=true;return;}query=query.in("id",ids);}
 if(activeCategory!=="all")query=query.eq("category",activeCategory);
 if(activeClassGroup==="public")query=query.is("class_group_id",null);else if(activeClassGroup!=="all")query=query.eq("class_group_id",activeClassGroup);
 if(term)query=query.ilike("body","%"+term+"%");
 const {data:messages,error}=await query;
 if(error){target.replaceChildren(node("p","forum-muted","تعذر تحميل الرسائل. قد تكون صلاحية المنتدى غير مفعلة."));return;}
 let combined=[...(messages||[])];
 const pinIds=pinRows.map(x=>x.message_id);
 if(pinIds.length){
  let pinnedQuery=db.from("school_forum_messages").select("id,user_id,parent_id,author_name,body,created_at,category,class_group_id,attachment_path,attachment_name,attachment_mime,message_type").in("id",pinIds);
  if(activeCategory!=="all")pinnedQuery=pinnedQuery.eq("category",activeCategory);
  if(activeClassGroup==="public")pinnedQuery=pinnedQuery.is("class_group_id",null);else if(activeClassGroup!=="all")pinnedQuery=pinnedQuery.eq("class_group_id",activeClassGroup);
  if(term)pinnedQuery=pinnedQuery.ilike("body","%"+term+"%");
  const {data:pinnedMessages}=await pinnedQuery;
  (pinnedMessages||[]).forEach(m=>{if(!combined.some(x=>x.id===m.id))combined.push(m);});
  const pinnedRoots=(pinnedMessages||[]).filter(m=>!m.parent_id);
  const pinnedRootIds=pinnedRoots.map(m=>m.id);
  if(pinnedRootIds.length){
   const {data:pinnedReplies}=await db.from("school_forum_messages").select("id,user_id,parent_id,author_name,body,created_at,category,class_group_id,attachment_path,attachment_name,attachment_mime,message_type").in("parent_id",pinnedRootIds).order("created_at",{ascending:true});
   (pinnedReplies||[]).forEach(m=>{if(!combined.some(x=>x.id===m.id))combined.push(m);});
  }
 }
 if(!combined.length){target.replaceChildren(node("p","forum-muted",activeFeed==="saved"?"لا توجد مشاركات محفوظة تطابق عوامل التصفية.":term?"لا توجد نتائج مطابقة لعبارة البحث.":"لا توجد مشاركات بعد. كن أول من يبدأ الحوار."));pinnedSection.hidden=true;return;}
 const ids=combined.map(m=>m.id);
 const {data:reactions}=await db.from("school_forum_reactions").select("message_id,user_id,reaction").in("message_id",ids);
 const mediaPaths=combined.filter(m=>m.attachment_path).map(m=>m.attachment_path);const mediaUrls=new Map();if(mediaPaths.length){const {data:signed}=await db.storage.from("school-forum-media").createSignedUrls(mediaPaths,3600);(signed||[]).forEach(x=>{if(x.path&&x.signedUrl)mediaUrls.set(x.path,x.signedUrl);});}
 const byParent=new Map();combined.filter(m=>m.parent_id).forEach(r=>{if(!byParent.has(r.parent_id))byParent.set(r.parent_id,[]);byParent.get(r.parent_id).push(r);});
 const roots=combined.filter(m=>!m.parent_id);
 const pinnedRoots=roots.filter(m=>pinnedMessageIds.has(m.id));
 pinnedSection.hidden=!pinnedRoots.length;
 if(pinnedRoots.length)pinnedTarget.replaceChildren(...pinnedRoots.map(m=>renderMessage(m,byParent.get(m.id)||[],reactions||[],mediaUrls)));
 else pinnedTarget.replaceChildren();
 const normalRoots=roots.filter(m=>!pinnedMessageIds.has(m.id));
 if(!normalRoots.length)target.replaceChildren(node("p","forum-muted",term?"لا توجد مشاركات أخرى مطابقة.":"كل المشاركات المعروضة مثبتة بالأعلى."));
 else target.replaceChildren(...normalRoots.map(m=>renderMessage(m,byParent.get(m.id)||[],reactions||[],mediaUrls)));
 $("forumSearchHint").textContent=term?"نتائج البحث عن: "+term:"ابحث في المشاركات المتاحة لك.";
}
function renderMessage(m,replies,reactions,mediaUrls=new Map()){
 const card=node("article","forum-post");card.dataset.messageId=m.id;const categories=Object.fromEntries(forumGroups.map(g=>[g.category,g.display_name]));card.append(renderHead(m));const labelsWrap=node("div","forum-post-labels");labelsWrap.append(node("span","forum-post-category",categories[m.category]||"مجموعة المنتدى"));if(m.class_group_id){const group=forumClassGroups.find(g=>g.id===m.class_group_id);if(group)labelsWrap.append(node("span","forum-post-class-group","🔒 "+group.display_name));}card.append(labelsWrap);const body=node("p","forum-post-body",m.body);card.append(body);if(m.attachment_path)renderAttachment(card,m,mediaUrls.get(m.attachment_path));
 const actions=node("div","forum-post-actions");
 const counts={like:0,love:0,support:0,laugh:0};reactions.filter(r=>r.message_id===m.id).forEach(r=>counts[r.reaction]=(counts[r.reaction]||0)+1);
 const labels={like:"👍",love:"❤️",support:"👏",laugh:"😂"};
 Object.entries(labels).forEach(([key,icon])=>{const mine=reactions.some(r=>r.message_id===m.id&&r.user_id===user.id&&r.reaction===key);const b=node("button","forum-action"+(mine?" active":""),icon+" "+(counts[key]||""));b.type="button";b.disabled=user.app_metadata?.role==="admin"||!settings.reactions_enabled||!member?.can_react;b.addEventListener("click",async()=>{if(mine){const {error}=await db.from("school_forum_reactions").delete().eq("message_id",m.id).eq("user_id",user.id).eq("reaction",key);if(error){alert("تعذر إزالة التفاعل.");return;}}else{const {error}=await db.from("school_forum_reactions").insert({message_id:m.id,user_id:user.id,reaction:key});if(error){alert("تعذر تسجيل التفاعل. ربما سبق تسجيله.");return;}}await loadMessages();});actions.append(b);});
 if(settings.is_open&&settings.posting_enabled&&settings.replies_enabled&&user.app_metadata?.role!=="admin"&&member?.can_reply){
  const replyBtn=node("button","forum-action","↩ رد");replyBtn.type="button";replyBtn.addEventListener("click",()=>{const form=card.querySelector(".forum-reply-form");if(form){form.hidden=!form.hidden;return;}const f=node("form","forum-reply-form");const input=document.createElement("input");input.required=true;input.maxLength=3000;input.placeholder="اكتب ردك…";const send=node("button","forum-primary-btn","إرسال");send.type="submit";f.append(input,send);f.addEventListener("submit",async e=>{e.preventDefault();send.disabled=true;const {data:replySaved,error}=await db.from("school_forum_messages").insert({user_id:user.id,parent_id:m.id,body:input.value.trim(),category:m.category||"general",class_group_id:m.class_group_id||null}).select("id").single();if(error||!replySaved?.id){send.disabled=false;alert("لم يتم حفظ الرد. تحقق من صلاحياتك وحاول مرة أخرى.");return;}await loadMessages();});card.append(f);input.focus();});actions.append(replyBtn);
 }
 if(m.user_id!==user.id&&user.app_metadata?.role!=="admin"){const report=node("button","forum-action forum-report-btn","⚑ إبلاغ");report.type="button";report.addEventListener("click",()=>submitForumReport(m));actions.append(report);}
 if(m.user_id===user.id||user.app_metadata?.role==="admin"){const del=node("button","forum-action","🗑 حذف");del.type="button";del.addEventListener("click",async()=>{if(!confirm("سيتم حذف الرسالة وردودها من المنتدى لدى جميع الأعضاء. هل تريد المتابعة؟"))return;const {error}=await db.from("school_forum_messages").delete().eq("id",m.id);if(error)alert("تعذر حذف الرسالة.");else await loadMessages();});actions.append(del);}
 if(user.app_metadata?.role==="admin"){
  const pinned=pinnedMessageIds.has(m.id);const pinBtn=node("button","forum-action"+(pinned?" active":""),pinned?"📌 إلغاء التثبيت":"📌 تثبيت");pinBtn.type="button";pinBtn.addEventListener("click",async()=>{pinBtn.disabled=true;const result=pinned?await db.from("school_forum_pins").delete().eq("message_id",m.id):await db.from("school_forum_pins").insert({message_id:m.id,pinned_by:user.id});if(result.error){pinBtn.disabled=false;alert("تعذر تحديث التثبيت. تحقق من صلاحيات المدير.");return;}await loadMessages();});actions.append(pinBtn);
 }
 if(user.app_metadata?.role!=="admin"){
  const isSaved=savedMessageIds.has(m.id);const saveBtn=node("button","forum-action forum-save-action"+(isSaved?" active":""),isSaved?"🔖 محفوظة":"🔖 حفظ");saveBtn.type="button";saveBtn.setAttribute("aria-label",isSaved?"إزالة المشاركة من المحفوظات":"حفظ المشاركة");saveBtn.addEventListener("click",async()=>{saveBtn.disabled=true;const result=isSaved?await db.from("school_forum_saved_messages").delete().eq("user_id",user.id).eq("message_id",m.id):await db.from("school_forum_saved_messages").insert({user_id:user.id,message_id:m.id});if(result.error){saveBtn.disabled=false;alert("تعذر تحديث المحفوظات. حاول مرة أخرى.");return;}await loadMessages();});actions.append(saveBtn);
 }
 card.append(actions);
 if(replies.length){const wrap=node("div","forum-replies");const heading=node("div","forum-replies-heading");heading.append(node("strong","","💬 الردود"),node("span","",String(replies.length)));wrap.append(heading);replies.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)).forEach(r=>{const item=node("article","forum-reply");item.append(renderHead(r),node("p","forum-post-body",r.body));if(r.attachment_path)renderAttachment(item,r,mediaUrls.get(r.attachment_path));const tools=node("div","forum-reply-tools");if(r.user_id!==user.id&&user.app_metadata?.role!=="admin"){const report=node("button","forum-action forum-report-btn","⚑ إبلاغ");report.type="button";report.addEventListener("click",()=>submitForumReport(r));tools.append(report);}if(r.user_id===user.id||user.app_metadata?.role==="admin"){const del=node("button","forum-action","حذف الرد");del.type="button";del.addEventListener("click",async()=>{const {error}=await db.from("school_forum_messages").delete().eq("id",r.id);if(error){alert("تعذر حذف الرد.");return;}await loadMessages();});tools.append(del);}if(tools.childElementCount)item.append(tools);wrap.append(item);});card.append(wrap);}
 return card;
}
function renderAttachment(container,m,url){const box=node("div","forum-attachment");if(!url){box.append(node("span","forum-muted","المرفق غير متاح حاليًا."));container.append(box);return;}const mime=m.attachment_mime||"";if(mime.startsWith("image/")){const img=document.createElement("img");img.src=url;img.alt=m.attachment_name||"صورة مرفقة";img.loading="lazy";box.append(img);}else if(mime.startsWith("video/")){const video=document.createElement("video");video.src=url;video.controls=true;video.preload="metadata";box.append(video);}else if(mime.startsWith("audio/")){const audio=document.createElement("audio");audio.src=url;audio.controls=true;audio.preload="metadata";box.append(audio);}else{const link=node("a","","📄 "+(m.attachment_name||"تحميل المرفق"));link.href=url;link.target="_blank";link.rel="noopener noreferrer";box.append(link);}container.append(box);}
function renderHead(m){const head=node("div","forum-post-head");const avatar=node("span","forum-avatar",(m.author_name||"ط").trim().charAt(0));const info=node("div","forum-author-info");const author=node("button","forum-author forum-author-open",m.author_name||"طالب");author.type="button";author.setAttribute("aria-label","عرض الملف الشخصي لـ "+(m.author_name||"العضو"));author.addEventListener("click",()=>openMemberProfile(m));info.append(author,node("div","forum-date",fmt(m.created_at)));head.append(avatar,info);return head;}
async function openMemberProfile(message){
 const overlay=node("div","forum-profile-overlay");
 overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","الملف الشخصي للعضو");
 const panel=node("section","forum-profile-card");
 const close=node("button","forum-profile-close","×");close.type="button";close.setAttribute("aria-label","إغلاق الملف الشخصي");
 const avatar=node("div","forum-profile-avatar",(message.author_name||"ط").trim().charAt(0));
 const name=node("h2","",message.author_name||"عضو المنتدى");
 const badge=node("span","forum-profile-badge","عضو في مجتمع المدرسة");
 const stats=node("div","forum-profile-stats");
 const countBox=node("div","forum-profile-stat");countBox.append(node("strong","","—"),node("span","","المشاركات والردود"));
 const lastBox=node("div","forum-profile-stat");lastBox.append(node("strong","","—"),node("span","","آخر نشاط"));
 const note=node("p","forum-profile-note","لم يضف العضو نبذة تعريفية بعد.");
 const tools=node("div","forum-profile-tools");
 const dmStart=node("button","forum-profile-message-btn","✉️ إرسال رسالة خاصة");dmStart.type="button";dmStart.hidden=true;dmStart.addEventListener("click",()=>openDirectMessages(null,message.user_id,message.author_name||"عضو المنتدى"));
 const edit=node("button","forum-profile-edit","✎ تعديل ملفي الشخصي");edit.type="button";
 const form=node("form","forum-profile-form");form.hidden=true;
 const bioLabel=node("label","","نبذة تعريفية (حتى 280 حرفًا)");
 const bio=document.createElement("textarea");bio.maxLength=280;bio.rows=3;bio.placeholder="اكتب نبذة قصيرة عن اهتماماتك…";
 bioLabel.append(bio);
 const photoLabel=node("label","forum-profile-photo-label","الصورة الشخصية");
 const photo=document.createElement("input");photo.type="file";photo.accept="image/jpeg,image/png,image/webp,image/gif";
 photoLabel.append(photo);
 const dmSettingLabel=node("label","forum-profile-dm-setting");const dmSetting=document.createElement("input");dmSetting.type="checkbox";dmSetting.checked=false;dmSettingLabel.append(dmSetting,node("span","","السماح باستقبال الرسائل الخاصة من أعضاء المنتدى"));
 const save=node("button","forum-primary-btn","حفظ التعديلات");save.type="submit";
 const cancel=node("button","forum-secondary-btn","إلغاء");cancel.type="button";
 const status=node("p","forum-profile-status","");
 form.append(bioLabel,photoLabel,dmSettingLabel,node("div","forum-profile-form-actions"),status);
 form.querySelector(".forum-profile-form-actions").append(cancel,save);
 tools.append(dmStart,edit,form);
 panel.append(close,avatar,name,badge,stats);stats.append(countBox,lastBox);panel.append(note,tools);overlay.append(panel);
 const dismiss=()=>{overlay.remove();document.removeEventListener("keydown",onKey);};
 const onKey=e=>{if(e.key==="Escape")dismiss();};
 close.addEventListener("click",dismiss);overlay.addEventListener("click",e=>{if(e.target===overlay)dismiss();});document.addEventListener("keydown",onKey);document.body.append(overlay);close.focus();
 const own=message.user_id===user.id;
 edit.hidden=!own;
 edit.addEventListener("click",()=>{form.hidden=!form.hidden;edit.hidden=form.hidden;});
 cancel.addEventListener("click",()=>{form.hidden=true;edit.hidden=!own;status.textContent="";});
 const [{count,error},{data:last,error:lastError},{data:publicProfile,error:profileError}]=await Promise.all([
  db.from("school_forum_messages").select("id",{count:"exact",head:true}).eq("user_id",message.user_id),
  db.from("school_forum_messages").select("created_at").eq("user_id",message.user_id).order("created_at",{ascending:false}).limit(1),
  db.from("school_forum_public_profiles").select("bio,avatar_path,allow_direct_messages,updated_at").eq("user_id",message.user_id).maybeSingle()
 ]);
 if(!overlay.isConnected)return;
 dmStart.hidden=own||!!profileError||publicProfile?.allow_direct_messages!==true;
 countBox.querySelector("strong").textContent=error?"غير متاح":String(count??0);
 lastBox.querySelector("strong").textContent=lastError||!last?.length?"لا يوجد نشاط":fmt(last[0].created_at);
 if(!profileError&&publicProfile){
  bio.value=publicProfile.bio||"";dmSetting.checked=publicProfile.allow_direct_messages===true;
  note.textContent=publicProfile.bio?.trim()||"لم يضف العضو نبذة تعريفية بعد.";
  if(publicProfile.avatar_path){
   const {data:signed}=await db.storage.from("school-forum-media").createSignedUrl(publicProfile.avatar_path,3600);
   if(signed?.signedUrl){avatar.replaceChildren();const img=document.createElement("img");img.src=signed.signedUrl;img.alt="الصورة الشخصية";avatar.append(img);}
  }
 }else if(!profileError){note.textContent="لم يضف العضو نبذة تعريفية بعد.";}

 form.addEventListener("submit",async event=>{
  event.preventDefault();save.disabled=true;status.textContent="جارٍ حفظ الملف الشخصي…";
  let avatarPath=publicProfile?.avatar_path||null;let uploadedPath=null;
  const file=photo.files?.[0];
  if(file){
   const allowed=["image/jpeg","image/png","image/webp","image/gif"];
   if(!allowed.includes(file.type)||file.size>5*1024*1024){status.textContent="اختر صورة JPG أو PNG أو WEBP أو GIF بحجم لا يتجاوز 5 ميجابايت.";save.disabled=false;return;}
   const ext=({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[file.type];
   uploadedPath=user.id+"/profile/"+crypto.randomUUID()+"."+ext;
   const {error:uploadError}=await db.storage.from("school-forum-media").upload(uploadedPath,file,{cacheControl:"3600",upsert:false,contentType:file.type});
   if(uploadError){status.textContent="تعذر رفع الصورة. تحقق من اتصالك وحاول مرة أخرى.";save.disabled=false;return;}
   avatarPath=uploadedPath;
  }
  const {error:saveError}=await db.from("school_forum_public_profiles").upsert({user_id:user.id,bio:bio.value.trim(),avatar_path:avatarPath,allow_direct_messages:dmSetting.checked,updated_at:new Date().toISOString()},{onConflict:"user_id"});
  if(saveError){if(uploadedPath)await db.storage.from("school-forum-media").remove([uploadedPath]);status.textContent="تعذر حفظ الملف. تحقق من عضويتك في المنتدى.";save.disabled=false;return;}
  if(uploadedPath&&publicProfile?.avatar_path)await db.storage.from("school-forum-media").remove([publicProfile.avatar_path]);
  status.textContent="تم حفظ ملفك الشخصي بنجاح.";save.disabled=false;photo.value="";
  if(uploadedPath){const {data:signed}=await db.storage.from("school-forum-media").createSignedUrl(uploadedPath,3600);if(signed?.signedUrl){avatar.replaceChildren();const img=document.createElement("img");img.src=signed.signedUrl;img.alt="الصورة الشخصية";avatar.append(img);}}
 });
}

async function submitForumReport(message){
 if(message.user_id===user.id||user.app_metadata?.role==="admin")return;
 const reasons=["spam","abuse","bullying","inappropriate","privacy","other"];
 const labels=["رسائل مزعجة أو تكرار","إساءة أو ألفاظ غير لائقة","تنمر أو مضايقة","محتوى غير مناسب","كشف بيانات خاصة","سبب آخر"];
 const choice=prompt("اختر سبب البلاغ بكتابة الرقم:\n"+labels.map((x,i)=>(i+1)+". "+x).join("\n"));
 if(choice===null)return;const index=Number(choice)-1;if(!Number.isInteger(index)||index<0||index>=reasons.length){alert("اختيار غير صحيح.");return;}
 const details=(prompt("تفاصيل إضافية (اختياري، بحد أقصى 500 حرف):")||"").trim().slice(0,500);
 const {error}=await db.from("school_forum_reports").insert({message_id:message.id,reporter_id:user.id,reason:reasons[index],details});
 if(error){alert(error.code==="23505"?"سبق أن أرسلت بلاغًا عن هذه المشاركة.":"تعذر إرسال البلاغ. حاول مرة أخرى.");return;}
 alert("تم إرسال البلاغ إلى إدارة المنتدى للمراجعة.");
}
function selectForumCommunity(groupId,label){
 activeClassGroup=groupId;
 const filter=$("forumClassGroupFilter");
 if(filter)filter.value=groupId;
 document.querySelectorAll(".forum-community-item").forEach(button=>button.classList.toggle("active",button.dataset.groupId===String(groupId)));
 $("forumHomeView").hidden=true;
 $("forumMessagesView").hidden=false;
 $("forumSettingsView").hidden=true;
 $("forumWorkspace").classList.remove("forum-settings-active");
 $("forumNavMessages").classList.add("active");
 $("forumNavHome").classList.remove("active");
 $("forumNavSettings").classList.remove("active");
 $("forumFeedTitle").textContent=label;
 $("forumComposerWrap").dataset.communityName=label;
 loadMessages();
 window.scrollTo({top:0,behavior:"smooth"});
}
async function loadForumClassGroups(){
 const filter=$("forumClassGroupFilter"),composer=$("forumMessageClassGroup");
 if(!filter||!composer)return;
 const {data,error}=await db.from("school_forum_class_groups").select("id,academic_year,grade,class_name,display_name,is_active");
 if(error){console.warn("Class groups unavailable",error);filter.replaceChildren(new Option("كل المساحات","all"),new Option("المجتمع العام فقط","public"));composer.replaceChildren(new Option("المجتمع العام",""));return;}
 const gradeLabel=value=>{
  const raw=String(value??"").trim();
  const n=Number(raw);
  if(n===1||/أول|الاول|الأول|first/i.test(raw))return "الصف الأول الثانوي";
  if(n===2||/ثان|الثاني|second/i.test(raw))return "الصف الثاني بكالوريا";
  return raw||"فصول أخرى";
 };
 const digits=value=>String(value??"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d));
 const classNumber=value=>{
  const match=digits(value).match(/\d+/);
  return match?Number(match[0]):999;
 };
 const gradeRank=value=>{
  const label=gradeLabel(value);
  if(label.includes("الأول"))return 1;
  if(label.includes("الثاني"))return 2;
  return 9;
 };
 forumClassGroups=(data||[]).filter(g=>g.is_active!==false).sort((a,b)=>
  gradeRank(a.grade)-gradeRank(b.grade) ||
  classNumber(a.class_name)-classNumber(b.class_name) ||
  String(a.display_name||"").localeCompare(String(b.display_name||""),"ar")
 );
 forumClassGroups=(data||[]).filter(g=>g.is_active!==false).sort((a,b)=>
  gradeRank(a.grade)-gradeRank(b.grade) ||
  classNumber(a.class_name)-classNumber(b.class_name) ||
  String(a.display_name||"").localeCompare(String(b.display_name||""),"ar")
 );
 const communityList=$("forumCommunityList");
 if(communityList){
  const allButton=node("button","forum-community-item"+(activeClassGroup==="all"?" active":""));
  allButton.type="button";allButton.dataset.groupId="all";
  allButton.append(node("span","forum-community-avatar","🏫"),node("span","forum-community-copy", "المجتمع العام"),node("small","forum-community-preview","كل المساحات المتاحة"));
  allButton.addEventListener("click",()=>selectForumCommunity("all","المجتمع العام"));
  const publicButton=node("button","forum-community-item"+(activeClassGroup==="public"?" active":""));
  publicButton.type="button";publicButton.dataset.groupId="public";
  publicButton.append(node("span","forum-community-avatar","📢"),node("span","forum-community-copy","الإعلانات العامة"),node("small","forum-community-preview","المجتمع العام فقط"));
  publicButton.addEventListener("click",()=>selectForumCommunity("public","الإعلانات العامة"));
  const groupButtons=forumClassGroups.map(g=>{
   const b=node("button","forum-community-item"+(activeClassGroup===g.id?" active":""));
   b.type="button";b.dataset.groupId=g.id;
   const avatar=node("span","forum-community-avatar","🎓");
   const copy=node("span","forum-community-copy",g.display_name);
   const sub=node("small","forum-community-preview",gradeLabel(g.grade));
   b.append(avatar,copy,sub);
   b.addEventListener("click",()=>selectForumCommunity(g.id,g.display_name));
   return b;
  });
  communityList.replaceChildren(allButton,publicButton,...groupButtons);
 }
 const makeOption=(label,value)=>{const option=document.createElement("option");option.value=value;option.textContent=label;return option;};
 const fillGrouped=(select,firstOptions,prefix="")=>{
  select.replaceChildren(...firstOptions);
  const grades=[...new Set(forumClassGroups.map(g=>gradeLabel(g.grade)))];
  grades.forEach(label=>{
   const group=document.createElement("optgroup");group.label=label;
   forumClassGroups.filter(g=>gradeLabel(g.grade)===label).forEach(g=>group.append(makeOption(prefix+g.display_name,g.id)));
   select.append(group);
  });
 };
 fillGrouped(filter,[makeOption("كل المساحات المتاحة","all"),makeOption("المجتمع العام فقط","public")]);
 fillGrouped(composer,[makeOption("المجتمع العام","")],"🔒 ");
 if(activeClassGroup!=="all"&&activeClassGroup!=="public"&&!forumClassGroups.some(g=>g.id===activeClassGroup))activeClassGroup="all";
 filter.value=activeClassGroup;
}
async function loadForumGroups(){
 const {data,error}=await db.from("school_forum_groups").select("category,display_name,description,is_active,sort_order").order("sort_order",{ascending:true});
 if(error){console.warn("Forum groups unavailable",error);return;}
 forumGroups=data||[];
 if(activeCategory!=="all"&&!forumGroups.some(g=>g.category===activeCategory&&g.is_active))activeCategory="all";
 const tabs=$("forumCategoryTabs");const all=node("button",activeCategory==="all"?"active":"","الكل");all.type="button";all.dataset.category="all";
 const buttons=forumGroups.filter(g=>g.is_active||user.app_metadata?.role==="admin").map(g=>{const b=node("button",activeCategory===g.category?"active":"",g.display_name);b.type="button";b.dataset.category=g.category;b.title=g.description||g.display_name;return b;});
 tabs.replaceChildren(all,...buttons);
 const select=$("forumMessageCategory");const selected=select.value;
 select.replaceChildren(...forumGroups.filter(g=>g.is_active).map(g=>{const o=document.createElement("option");o.value=g.category;o.textContent=g.display_name;return o;}));
 if([...select.options].some(o=>o.value===selected))select.value=selected;
 const manager=$("forumAdminGroups");if(user.app_metadata?.role!=="admin"||!manager)return;
 manager.hidden=false;const list=$("forumGroupManagerList");
 list.replaceChildren(...forumGroups.map(group=>{
  const row=node("form","forum-group-edit-row");const name=document.createElement("input");name.value=group.display_name;name.maxLength=40;name.required=true;name.setAttribute("aria-label","اسم المجموعة");
  const desc=document.createElement("input");desc.value=group.description||"";desc.maxLength=180;desc.placeholder="وصف المجموعة";desc.setAttribute("aria-label","وصف المجموعة");
  const label=node("label","forum-group-active-label");const active=document.createElement("input");active.type="checkbox";active.checked=group.is_active;label.append(active,node("span","","نشطة"));
  const save=node("button","forum-action","حفظ");save.type="submit";
  row.append(node("strong","",group.category),name,desc,label,save);
  row.addEventListener("submit",async e=>{e.preventDefault();save.disabled=true;const {error:updateError}=await db.from("school_forum_groups").update({display_name:name.value.trim(),description:desc.value.trim(),is_active:active.checked,updated_at:new Date().toISOString()}).eq("category",group.category);save.disabled=false;if(updateError){alert("تعذر حفظ إعدادات المجموعة.");return;}await loadForumGroups();});
  return row;
 }));
}
async function loadForumReports(){
 const target=$("forumReportsList");if(!target||user.app_metadata?.role!=="admin")return;
 target.replaceChildren(node("p","forum-muted","جارٍ تحميل البلاغات…"));
 const {data:reports,error}=await db.from("school_forum_reports").select("id,message_id,reporter_id,reason,details,status,created_at").eq("status","open").order("created_at",{ascending:false}).limit(50);
 if(error){target.replaceChildren(node("p","forum-muted","تعذر تحميل البلاغات. تحقق من صلاحيات الإدارة."));return;}
 if(!reports?.length){target.replaceChildren(node("p","forum-muted","لا توجد بلاغات مفتوحة حاليًا."));return;}
 const ids=[...new Set(reports.map(x=>x.message_id))];
 const {data:messages}=await db.from("school_forum_messages").select("id,user_id,author_name,body").in("id",ids);
 const map=new Map((messages||[]).map(x=>[x.id,x]));
 const reasonLabels={spam:"رسائل مزعجة",abuse:"إساءة",bullying:"تنمر",inappropriate:"محتوى غير مناسب",privacy:"بيانات خاصة",other:"سبب آخر"};
 target.replaceChildren(...reports.map(report=>{
  const item=node("article","forum-report-card");
  const msg=map.get(report.message_id);
  item.append(node("strong","forum-report-reason",reasonLabels[report.reason]||"بلاغ"),node("small","forum-report-date",fmt(report.created_at)),node("p","forum-report-body",msg?((msg.author_name||"عضو")+": "+msg.body.slice(0,220)):"المشاركة لم تعد متاحة."));
  if(report.details)item.append(node("p","forum-report-details","التفاصيل: "+report.details));
  const controls=node("div","forum-report-actions");
  const finish=async status=>{
   const {error:updateError}=await db.from("school_forum_reports").update({status,reviewed_at:new Date().toISOString(),reviewed_by:user.id}).eq("id",report.id);
   if(updateError){alert("تعذر تحديث البلاغ.");return;}
   await db.from("school_forum_moderation_log").insert({report_id:report.id,message_id:report.message_id,action:status==="dismissed"?"dismiss_report":"resolve_report",reason:reasonLabels[report.reason]||"بلاغ",performed_by:user.id});
   await loadForumReports();
  };
  const resolve=node("button","forum-action","✓ تمت المراجعة");resolve.type="button";resolve.addEventListener("click",()=>finish("reviewed"));controls.append(resolve);
  const dismiss=node("button","forum-action","إغلاق البلاغ");dismiss.type="button";dismiss.addEventListener("click",()=>finish("dismissed"));controls.append(dismiss);
  if(msg?.user_id){
   const ban=node("button","forum-action forum-report-ban", "إيقاف العضو");ban.type="button";
   ban.addEventListener("click",async()=>{
    if(!confirm("سيتم إيقاف عضوية صاحب المشاركة ومنعه من دخول المنتدى. هل تريد المتابعة؟"))return;
    const {error:banError}=await db.from("school_forum_members").update({is_banned:true}).eq("user_id",msg.user_id);
    if(banError){alert("تعذر إيقاف العضو.");return;}
    await db.from("school_forum_moderation_log").insert({target_user_id:msg.user_id,message_id:msg.id,report_id:report.id,action:"ban",reason:reasonLabels[report.reason]||"مخالفة",performed_by:user.id});
    await finish("reviewed");
   });controls.append(ban);
  }
  item.append(controls);return item;
 }));
}


async function loadDmUnread(){
 const {count,error}=await db.from("school_forum_direct_messages").select("id",{count:"exact",head:true}).eq("recipient_id",user.id).is("read_at",null);
 if(!error)$("forumDmUnreadCount").textContent=String(count||0);
}
async function loadDirectMessageReports(){
 const target=$("forumDmReportsList");if(!target||user.app_metadata?.role!=="admin")return;
 const {data:reports,error}=await db.from("school_forum_dm_reports").select("id,message_id,reporter_id,reason,details,created_at").eq("status","open").order("created_at",{ascending:false}).limit(30);
 if(error){target.replaceChildren(node("p","forum-muted","تعذر تحميل بلاغات الرسائل الخاصة."));return;}
 if(!reports?.length){target.replaceChildren(node("p","forum-muted","لا توجد بلاغات مفتوحة."));return;}
 const ids=reports.map(x=>x.message_id);
 const {data:messages}=await db.from("school_forum_direct_messages").select("id,sender_id,sender_name,body,created_at").in("id",ids);
 const map=new Map((messages||[]).map(x=>[x.id,x]));
 const labels={harassment:"مضايقة",bullying:"تنمر",inappropriate:"محتوى غير مناسب",privacy:"بيانات خاصة",spam:"رسائل مزعجة",other:"سبب آخر"};
 target.replaceChildren(...reports.map(report=>{
  const card=node("article","forum-report-card");const msg=map.get(report.message_id);
  card.append(node("strong","forum-report-reason",labels[report.reason]||"بلاغ رسالة خاصة"),node("p","forum-report-body",msg?(msg.sender_name+": "+msg.body):"تعذر تحميل نص الرسالة المبلّغ عنها."),node("small","forum-report-date",fmt(report.created_at)));
  if(report.details)card.append(node("p","forum-report-details","التفاصيل: "+report.details));
  const actions=node("div","forum-report-actions");
  const update=async status=>{const {error:updateError}=await db.from("school_forum_dm_reports").update({status,reviewed_at:new Date().toISOString(),reviewed_by:user.id}).eq("id",report.id);if(updateError){alert("تعذر تحديث البلاغ.");return;}await db.from("school_forum_moderation_log").insert({target_user_id:msg?.sender_id||null,message_id:report.message_id,dm_report_id:report.id,action:status==="dismissed"?"dismiss_dm_report":"resolve_dm_report",reason:labels[report.reason]||"بلاغ رسالة خاصة",performed_by:user.id});await loadDirectMessageReports();};
  const review=node("button","forum-action","✓ تمت المراجعة");review.type="button";review.addEventListener("click",()=>update("reviewed"));
  const dismiss=node("button","forum-action","إغلاق البلاغ");dismiss.type="button";dismiss.addEventListener("click",()=>update("dismissed"));
  actions.append(review,dismiss);card.append(actions);return card;
 }));
}
async function openDirectMessages(initialConversationId=null,otherUserId=null,otherName="عضو المنتدى"){
 const overlay=node("div","forum-dm-overlay");overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","الرسائل الخاصة");
 const panel=node("section","forum-dm-panel");const header=node("header","forum-dm-header");
 const title=node("div","");title.append(node("strong","","الرسائل الخاصة"),node("small","","محادثات فردية آمنة بين أعضاء المنتدى"));
 const close=node("button","forum-profile-close","×");close.type="button";close.setAttribute("aria-label","إغلاق الرسائل");
 header.append(title,close);
 const layout=node("div","forum-dm-layout");const inbox=node("aside","forum-dm-inbox");const inboxTitle=node("h3","","المحادثات");const inboxList=node("div","forum-dm-inbox-list");inbox.append(inboxTitle,inboxList);
 const chat=node("section","forum-dm-chat");chat.append(node("p","forum-muted","اختر محادثة أو افتح ملف أحد الأعضاء لبدء محادثة."));
 layout.append(inbox,chat);panel.append(header,layout);overlay.append(panel);document.body.append(overlay);
 const dismiss=()=>{overlay.remove();document.removeEventListener("keydown",onKey);if(dmRefreshTimer){clearInterval(dmRefreshTimer);dmRefreshTimer=null;}};
 const onKey=e=>{if(e.key==="Escape")dismiss();};close.addEventListener("click",dismiss);overlay.addEventListener("click",e=>{if(e.target===overlay)dismiss();});document.addEventListener("keydown",onKey);
 const showChat=async(convo,recipientId,recipientName)=>{
  if(dmRefreshTimer){clearInterval(dmRefreshTimer);dmRefreshTimer=null;}
  chat.replaceChildren();const chatHead=node("div","forum-dm-chat-head");chatHead.append(node("strong","",recipientName),node("small","","رسائل نصية خاصة"));
  const blockBtn=node("button","forum-action forum-dm-block-btn","حظر العضو");blockBtn.type="button";
  const {data:existingBlock}=await db.from("school_forum_dm_blocks").select("blocker_id").eq("blocker_id",user.id).eq("blocked_user_id",recipientId).maybeSingle();
  let blocked=!!existingBlock;blockBtn.textContent=blocked?"إلغاء الحظر":"حظر العضو";
  blockBtn.addEventListener("click",async()=>{
   if(blocked){const {error}=await db.from("school_forum_dm_blocks").delete().eq("blocker_id",user.id).eq("blocked_user_id",recipientId);if(error){alert("تعذر إلغاء الحظر.");return;}blocked=false;blockBtn.textContent="حظر العضو";send.disabled=false;input.disabled=false;alert("تم إلغاء الحظر.");}
   else{if(!confirm("بعد الحظر لن يتمكن أي منكما من إرسال رسائل للآخر. هل تريد المتابعة؟"))return;const {error}=await db.from("school_forum_dm_blocks").insert({blocker_id:user.id,blocked_user_id:recipientId});if(error){alert("تعذر حظر العضو.");return;}blocked=true;blockBtn.textContent="إلغاء الحظر";send.disabled=true;input.disabled=true;alert("تم حظر العضو.");}
  });
  chatHead.append(blockBtn);const messagesBox=node("div","forum-dm-messages");const safety=node("p","forum-dm-safety","لا تشارك كلمات المرور أو أرقام الهواتف أو بياناتك الشخصية. يمكنك حظر العضو أو الإبلاغ عن رسالة غير مناسبة.");
  const form=node("form","forum-dm-compose");const input=document.createElement("textarea");input.rows=2;input.maxLength=2000;input.placeholder="اكتب رسالة نصية…";input.required=true;
  const send=node("button","forum-primary-btn","إرسال");send.type="submit";form.append(input,send);
  chat.append(chatHead,messagesBox,safety,form);
  const refresh=async()=>{
   const {data:messages,error}=await db.from("school_forum_direct_messages").select("id,sender_id,recipient_id,sender_name,body,created_at,read_at").eq("conversation_id",convo.id).order("created_at",{ascending:true}).limit(100);
   if(error){messagesBox.replaceChildren(node("p","forum-muted","تعذر تحميل المحادثة."));return;}
   messagesBox.replaceChildren(...(messages||[]).map(msg=>{
    const mine=msg.sender_id===user.id;const bubble=node("article","forum-dm-bubble"+(mine?" mine":""));
    bubble.append(node("strong","",mine?"أنت":msg.sender_name),node("p","",msg.body),node("small","",fmt(msg.created_at)));
    if(!mine){const report=node("button","forum-dm-report-btn","⚑ إبلاغ");report.type="button";report.addEventListener("click",async()=>{const reasons=["harassment","bullying","inappropriate","privacy","spam","other"];const labels=["مضايقة","تنمر","محتوى غير مناسب","كشف بيانات خاصة","رسائل مزعجة","سبب آخر"];const choice=prompt("اختر سبب البلاغ:\n"+labels.map((x,i)=>(i+1)+". "+x).join("\n"));if(choice===null)return;const idx=Number(choice)-1;if(!Number.isInteger(idx)||idx<0||idx>=reasons.length){alert("اختيار غير صحيح.");return;}const details=(prompt("تفاصيل إضافية (اختياري):")||"").slice(0,500);const {error:reportError}=await db.from("school_forum_dm_reports").insert({message_id:msg.id,reporter_id:user.id,reason:reasons[idx],details});alert(reportError?(reportError.code==="23505"?"سبق الإبلاغ عن هذه الرسالة.":"تعذر إرسال البلاغ."):"تم إرسال البلاغ لإدارة المدرسة.");});bubble.append(report);}
    return bubble;
   }));
   const unread=(messages||[]).filter(m=>m.recipient_id===user.id&&!m.read_at).map(m=>m.id);
   if(unread.length)await db.from("school_forum_direct_messages").update({read_at:new Date().toISOString()}).in("id",unread).eq("recipient_id",user.id);
   messagesBox.scrollTop=messagesBox.scrollHeight;await loadDmUnread();
  };
  send.disabled=blocked;input.disabled=blocked;
  form.addEventListener("submit",async e=>{e.preventDefault();const body=input.value.trim();if(!body)return;send.disabled=true;const {error}=await db.rpc("send_school_forum_direct_message",{p_conversation_id:convo.id,p_body:body});send.disabled=blocked;if(error){const msg=error.message||"";alert(msg.includes("messaging_blocked")?"لا يمكن إرسال الرسائل بسبب إعدادات الحظر لدى أحد الطرفين.":msg.includes("recipient_disabled_messages")?"هذا العضو لا يستقبل رسائل خاصة حاليًا.":msg.includes("rate_limited")?"أرسلت رسائل كثيرة في وقت قصير. انتظر دقيقة ثم حاول مرة أخرى.":msg.includes("forum_closed")?"المنتدى مغلق حاليًا.":"تعذر إرسال الرسالة. تحقق من عضوية الطرفين.");return;}input.value="";await refresh();await renderInbox();});
  await refresh();dmRefreshTimer=setInterval(()=>{refresh();renderInbox();},15000);
 };
 const renderInbox=async()=>{
  const [a,b]=await Promise.all([
   db.from("school_forum_conversations").select("id,participant_a,participant_b,participant_a_name,participant_b_name,last_message_at").eq("participant_a",user.id).order("last_message_at",{ascending:false}).limit(40),
   db.from("school_forum_conversations").select("id,participant_a,participant_b,participant_a_name,participant_b_name,last_message_at").eq("participant_b",user.id).order("last_message_at",{ascending:false}).limit(40)
  ]);
  if(a.error||b.error){inboxList.replaceChildren(node("p","forum-muted","تعذر تحميل المحادثات."));return;}
  const convos=[...(a.data||[]),...(b.data||[])].sort((x,y)=>new Date(y.last_message_at)-new Date(x.last_message_at));
  if(!convos.length){inboxList.replaceChildren(node("p","forum-muted","لا توجد محادثات بعد. افتح ملف عضو واختر إرسال رسالة خاصة."));return;}
  const rows=await Promise.all(convos.map(async convo=>{
   const otherId=convo.participant_a===user.id?convo.participant_b:convo.participant_a;
   const otherName=convo.participant_a===user.id?convo.participant_b_name:convo.participant_a_name;
   const {data:last}=await db.from("school_forum_direct_messages").select("body").eq("conversation_id",convo.id).order("created_at",{ascending:false}).limit(1).maybeSingle();
   return {convo,otherId,otherName,last:last?.body||"ابدأ المحادثة"};
  }));
  inboxList.replaceChildren(...rows.map(row=>{const button=node("button","forum-dm-inbox-item");button.type="button";button.append(node("strong","",row.otherName),node("small","",row.last.length>60?row.last.slice(0,60)+"…":row.last),node("time","",fmt(row.convo.last_message_at)));button.addEventListener("click",()=>showChat(row.convo,row.otherId,row.otherName));return button;}));
 };
 await renderInbox();
 if(otherUserId){
  const {data:conversationId,error}=await db.rpc("start_school_forum_conversation",{p_other_user_id:otherUserId});
  if(error){chat.replaceChildren(node("p","forum-dm-error",error.message?.includes("recipient_disabled_messages")?"هذا العضو لا يستقبل رسائل خاصة حاليًا.":error.message?.includes("messaging_blocked")?"لا يمكن بدء المحادثة بسبب إعدادات الحظر.":error.message?.includes("forum_closed")?"المنتدى مغلق حاليًا.":"تعذر بدء المحادثة. تأكد من أن الطرف الآخر عضو معتمد في المنتدى."));return;}
  const {data:convo}=await db.from("school_forum_conversations").select("id,participant_a,participant_b,participant_a_name,participant_b_name,last_message_at").eq("id",conversationId).single();
  if(convo){await showChat(convo,otherUserId,otherName);await renderInbox();}
 }else if(initialConversationId){
  const {data:convo}=await db.from("school_forum_conversations").select("id,participant_a,participant_b,participant_a_name,participant_b_name,last_message_at").eq("id",initialConversationId).single();
  if(convo){const otherId=convo.participant_a===user.id?convo.participant_b:convo.participant_a;const other=convo.participant_a===user.id?convo.participant_b_name:convo.participant_a_name;await showChat(convo,otherId,other);}
 }
}

async function loadNotifications(){
 const target=$("forumNotificationList");const {data,error}=await db.from("school_forum_notifications").select("id,message_id,actor_id,notification_type,is_read,created_at").eq("recipient_id",user.id).order("created_at",{ascending:false}).limit(30);
 if(error)return;const rows=data||[];const unread=rows.filter(x=>!x.is_read).length;$("forumUnreadCount").textContent=unread;
 const markAll=$("forumMarkAllRead");if(markAll){markAll.hidden=!unread;markAll.disabled=!unread;}
 if(!rows.length){target.replaceChildren(node("p","forum-muted","لا توجد إشعارات حتى الآن."));return;}
 const messageIds=[...new Set(rows.map(x=>x.message_id).filter(Boolean))];let messageMap=new Map();
 if(messageIds.length){const {data:messages}=await db.from("school_forum_messages").select("id,author_name,body,category").in("id",messageIds);messageMap=new Map((messages||[]).map(x=>[x.id,x]));}
 target.replaceChildren(...rows.map(item=>{
  const msg=messageMap.get(item.message_id);const actor=msg?.author_name||"أحد أعضاء المنتدى";
  const labels={new_message:"شارك "+actor+" في المنتدى",reply:"رد "+actor+" على مشاركة",reaction:"تفاعل "+actor+" مع مشاركة"};
  const row=node("button","forum-notification-item"+(!item.is_read?" unread":""),"");row.type="button";
  const top=node("span","forum-notification-title",labels[item.notification_type]||("إشعار من "+actor));
  const preview=node("span","forum-notification-preview",msg?.body?(msg.body.length>92?msg.body.slice(0,92)+"…":msg.body):"اضغط لعرض المشاركة في المنتدى.");
  const meta=node("small","",fmt(item.created_at));row.append(top,preview,meta);
  row.addEventListener("click",async()=>{
   if(!item.is_read){await db.from("school_forum_notifications").update({is_read:true}).eq("id",item.id).eq("recipient_id",user.id);}
   await loadNotifications();
   if(msg){activeCategory="all";document.querySelectorAll("#forumCategoryTabs [data-category]").forEach(b=>b.classList.toggle("active",b.dataset.category==="all"));await loadMessages();const card=document.querySelector('[data-message-id="'+item.message_id+'"]');if(card){card.scrollIntoView({behavior:"smooth",block:"center"});card.classList.add("forum-notification-target");setTimeout(()=>card.classList.remove("forum-notification-target"),2200);}}
   else $("forumMessages").scrollIntoView({behavior:"smooth"});
  });return row;
 }));
}

const markAll=$("forumMarkAllRead");if(markAll)markAll.addEventListener("click",async()=>{markAll.disabled=true;const {error}=await db.from("school_forum_notifications").update({is_read:true}).eq("recipient_id",user.id).eq("is_read",false);if(error){markAll.disabled=false;return;}await loadNotifications();});
init();
})();