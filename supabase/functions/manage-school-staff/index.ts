import { createClient } from "npm:@supabase/supabase-js@2";
const origin="https://ahned-515.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.headers.get("origin")!==origin)return reply({error:"طلب غير مسموح."},403);
  if(req.method!=="POST")return reply({error:"طريقة الطلب غير مدعومة."},405);
  const auth=req.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer "))return reply({error:"سجّل الدخول أولًا."},401);
  let body:{username?:string;display_name?:string;action?:string;permission_profile?:string;permissions?:string[];attendance_classes?:string[]};
  try{body=await req.json()}catch{return reply({error:"بيانات الطلب غير صحيحة."},400)}
  const username=String(body.username||"").trim().toLowerCase();
  const displayName=String(body.display_name||"").trim();
  const action=String(body.action||"");
  const allowedActions=["list","create","disable","enable","permissions"];
  if(!allowedActions.includes(action))return reply({error:"الإجراء غير مدعوم."},400);
  if(action!=="list"&&!/^[a-z0-9_]{3,30}$/.test(username))return reply({error:"راجع اسم المستخدم."},400);
  if(action==="create"&&(displayName.length<3||displayName.length>100))return reply({error:"راجع الاسم الظاهر."},400);
  const standardPermissions=["news","gallery","union","stats","content","timetable","events","library","notifications"];
  const managerPermissions=[...standardPermissions,"teachers","messages"];
  const allPermissions=[...standardPermissions,"teachers","messages","attendance"];
  const profile=body.permission_profile==="school_manager"?"school_manager":"standard";
  const createPermissions=profile==="school_manager"?managerPermissions:standardPermissions;
  let selectedPermissions:string[]=[];
  if(action==="permissions"){
    if(!Array.isArray(body.permissions))return reply({error:"قائمة الصلاحيات غير صحيحة."},400);
    selectedPermissions=[...new Set(body.permissions)];
    if(selectedPermissions.length===0||selectedPermissions.length!==body.permissions.length||selectedPermissions.length>allPermissions.length||selectedPermissions.some(key=>!allPermissions.includes(key)))return reply({error:"اختر صلاحية واحدة على الأقل من القائمة المسموحة دون تكرار."},400);
  }
  const url=Deno.env.get("SUPABASE_URL")||"";
  const pubMap=Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}";
  const secretMap=Deno.env.get("SUPABASE_SECRET_KEYS")||"{}";
  let pub="",secret="";
  try{pub=JSON.parse(pubMap).default||"";secret=JSON.parse(secretMap).default||""}catch{}
  if(!url||!pub||!secret)return reply({error:"خدمة إدارة الحسابات غير متاحة."},503);
  const actorClient=createClient(url,pub,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:actor,error:actorError}=await actorClient.auth.getUser();
  if(actorError||!actor.user)return reply({error:"انتهت جلسة الدخول."},401);
  if(actor.user.app_metadata?.role!=="admin")return reply({error:"إدارة المسؤولين متاحة للمسؤول الرئيسي فقط."},403);
  const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  if(action==="permissions"){
    const rawClasses=Array.isArray(body.attendance_classes)?body.attendance_classes:[];
    const requestedClasses=[...new Set(rawClasses.map(value=>String(value)))];
    if(requestedClasses.length!==rawClasses.length||requestedClasses.length>100)return reply({error:"قائمة الفصول المحددة غير صحيحة."},400);
    if(selectedPermissions.includes("attendance")){
      if(!requestedClasses.length)return reply({error:"اختر فصلًا واحدًا على الأقل لصلاحية الحضور."},400);
      const {data:profileClasses,error:classError}=await admin.from("user_profiles")
        .select("grade,class_name").eq("role","student").eq("status","approved").limit(5000);
      if(classError)return reply({error:"تعذر التحقق من الفصول الدراسية."},503);
      const validClasses=new Set((profileClasses||[]).map(row=>String(row.grade||"").trim()+"||"+String(row.class_name||"").trim()));
      if(requestedClasses.some(value=>!validClasses.has(value)))return reply({error:"تحتوي القائمة على فصل غير موجود أو لا يضم طلابًا معتمدين."},400);
      body.attendance_classes=requestedClasses;
    }else if(requestedClasses.length){
      return reply({error:"لا يمكن تعيين فصول دون تفعيل صلاحية الحضور."},400);
    }else{
      body.attendance_classes=[];
    }
  }
  if(action==="list"){
    const {data:accounts,error:listError}=await admin.from("school_admin_accounts")
      .select("user_id,username,display_name,permissions,is_active,created_at")
      .order("created_at",{ascending:false}).limit(200);
    if(listError)return reply({error:"تعذر تحميل حسابات المسؤولين."},503);
    const {data:userPage,error:usersError}=await admin.auth.admin.listUsers({page:1,perPage:1000});
    if(usersError)return reply({error:"تعذر قراءة حالة تسجيل الدخول للمسؤولين."},503);
    const authUsers=userPage?.users||[];
    const userMap=new Map(authUsers.map(user=>[user.id,user]));
    const accountMap=new Map((accounts||[]).map(account=>[account.user_id,account]));
    const monitoredUsers=authUsers.filter(user=>["admin","school_staff"].includes(user.app_metadata?.role));
    const ids=[...new Set([...accountMap.keys(),...monitoredUsers.map(user=>user.id)])];
    const {data:activityRows,error:activityError}=ids.length
      ? await admin.from("school_admin_activity")
          .select("actor_id,action,section,created_at,target_table,target_id,description")
          .in("actor_id",ids).order("created_at",{ascending:false}).limit(5000)
      : {data:[],error:null};
    const now=Date.now();
    const sevenDaysAgo=now-7*24*60*60*1000;
    const thirtyDaysAgo=now-30*24*60*60*1000;
    const activityMap=new Map<string,{last_activity:unknown;recent_activities:{action:string;section:string;created_at:string}[];count_7d:number;count_30d:number}>();
    const seenActivity=new Set<string>();
    for(const row of activityRows||[]){
      if(!row.actor_id)continue;
      const fingerprint=[row.actor_id,row.action,row.section,row.created_at,row.target_table||"",row.target_id||"",row.description||""].join("|");
      if(seenActivity.has(fingerprint))continue;
      seenActivity.add(fingerprint);
      const bucket=activityMap.get(row.actor_id)||{last_activity:null,recent_activities:[],count_7d:0,count_30d:0};
      if(!bucket.last_activity)bucket.last_activity={action:row.action,section:row.section,created_at:row.created_at};
      const timestamp=new Date(row.created_at).getTime();
      if(timestamp>=thirtyDaysAgo)bucket.count_30d++;
      if(timestamp>=sevenDaysAgo)bucket.count_7d++;
      if(bucket.recent_activities.length<10)bucket.recent_activities.push({action:row.action,section:row.section,created_at:row.created_at});
      activityMap.set(row.actor_id,bucket);
    }
    const monitoredIds=new Set(monitoredUsers.map(user=>user.id));
    for(const userId of accountMap.keys())monitoredIds.add(userId);
    const monitored=[...monitoredIds].map(userId=>{
      const user=userMap.get(userId);
      const account=accountMap.get(userId);
      const isMainAdmin=user?.app_metadata?.role==="admin";
      const isActive=isMainAdmin ? true : (!!user && (account ? account.is_active===true : user?.app_metadata?.school_staff_active===true) && user?.app_metadata?.school_staff_active!==false);
      const activity=activityMap.get(userId)||{last_activity:null,recent_activities:[],count_7d:0,count_30d:0};
      return {
        user_id:userId,
        username:account?.username||user?.user_metadata?.username||null,
        display_name:account?.display_name||user?.user_metadata?.display_name||(isMainAdmin?"المسؤول الرئيسي":"مسؤول مساعد"),
        is_active:isActive,
        permissions:account?.permissions||{},
        is_main_admin:isMainAdmin,
        role:isMainAdmin?"admin":"school_staff",
        created_at:account?.created_at||user?.created_at||null,
        last_sign_in_at:user?.last_sign_in_at||null,
        last_activity:activity.last_activity,
        activity_count_7d:activity.count_7d,
        activity_count_30d:activity.count_30d,
        recent_activities:activity.recent_activities
      };
    }).sort((a,b)=>{
      if(a.is_main_admin!==b.is_main_admin)return a.is_main_admin?-1:1;
      return new Date(b.created_at||0).getTime()-new Date(a.created_at||0).getTime();
    });
    return reply({accounts:monitored,activity_warning:activityError?"تعذر تحميل سجل الأعمال لبعض المسؤولين.":((activityRows||[]).length===5000?"تم بلوغ حد قراءة سجل الأعمال؛ قد لا تشمل الأعداد كل العمليات.":null)});
  }
  const {data:existing,error:lookupError}=await admin.from("school_admin_accounts").select("user_id,username,display_name,permissions,is_active").eq("username",username).maybeSingle();
  if(lookupError)return reply({error:"تعذر التحقق من اسم المستخدم."},503);
  if(action==="create"){
    if(existing)return reply({error:"اسم المستخدم مستخدم بالفعل."},409);
    const internalEmail=username+"@staff.husseiniya.invalid";
    const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
    const random=new Uint8Array(24);crypto.getRandomValues(random);
    const tempPassword=Array.from(random,b=>alphabet[b%alphabet.length]).join("");
    const permissionMap=Object.fromEntries(createPermissions.map(key=>[key,true]));
    const {data:created,error:createError}=await admin.auth.admin.createUser({
      email:internalEmail,password:tempPassword,email_confirm:true,
      app_metadata:{role:"school_staff",school_staff_active:true,school_permissions:createPermissions,school_permission_profile:profile},
      user_metadata:{display_name:displayName,username,must_change_password:true}
    });
    if(createError||!created.user)return reply({error:"تعذر إنشاء حساب المسؤول."},503);
    const {error:insertError}=await admin.from("school_admin_accounts").insert({user_id:created.user.id,username,display_name:displayName,permissions:permissionMap,is_active:true});
    if(insertError){await admin.auth.admin.deleteUser(created.user.id);return reply({error:"تعذر حفظ بيانات الصلاحيات."},503);}
    const {error:auditError}=await admin.from("school_admin_activity").insert({actor_id:actor.user.id,actor_name:actor.user.user_metadata?.display_name||actor.user.email||"المسؤول الرئيسي",action:"إنشاء حساب",section:"إدارة المسؤولين",target_id:created.user.id,description:"إنشاء حساب مسؤول باسم "+displayName+" ("+profile+")"});
    if(auditError){await admin.from("school_admin_accounts").delete().eq("user_id",created.user.id);await admin.auth.admin.deleteUser(created.user.id);return reply({error:"تعذر تسجيل العملية؛ تم التراجع عن إنشاء الحساب."},503);}
    return reply({message:"تم إنشاء الحساب بالصلاحيات المحددة. احتفظ بكلمة المرور المؤقتة وسلّمها لصاحب الحساب.",username,display_name:displayName,permission_profile:profile,permissions:createPermissions,temporary_password:tempPassword});
  }
  if(!existing)return reply({error:"لم يتم العثور على اسم المستخدم."},404);
  const {data:targetResult,error:targetError}=await admin.auth.admin.getUserById(existing.user_id);
  const target=targetResult?.user;
  if(targetError||!target)return reply({error:"تعذر قراءة حساب المسؤول المستهدف."},503);
  const previousMetadata=target.app_metadata||{};
  const previousActive=existing.is_active===true;
  const previousBan=previousActive?"none":"876000h";
  const actorName=actor.user.user_metadata?.display_name||actor.user.email||"المسؤول الرئيسي";
  if(action==="permissions"){
    const previousPermissions=existing.permissions||{};
    const nextMap={...Object.fromEntries(selectedPermissions.map(key=>[key,true])),attendance_classes:selectedPermissions.includes("attendance")?(body.attendance_classes||[]):[]};
    const nextMetadata={...previousMetadata,school_permissions:selectedPermissions,school_permission_profile:"custom",school_staff_active:previousActive};
    const {error:authUpdateError}=await admin.auth.admin.updateUserById(existing.user_id,{app_metadata:nextMetadata});
    if(authUpdateError)return reply({error:"تعذر تحديث صلاحيات الحساب."},503);
    const {error:dbUpdateError}=await admin.from("school_admin_accounts").update({permissions:nextMap,updated_at:new Date().toISOString()}).eq("user_id",existing.user_id);
    if(dbUpdateError){
      const rollback=await admin.auth.admin.updateUserById(existing.user_id,{app_metadata:previousMetadata});
      return reply({error:rollback.error?"تعذر حفظ الصلاحيات وفشل التراجع؛ يلزم فحص الحساب يدويًا.":"تعذر حفظ الصلاحيات؛ تمت إعادة الإعدادات السابقة."},503);
    }
    const {error:auditError}=await admin.from("school_admin_activity").insert({actor_id:actor.user.id,actor_name:actorName,action:"تعديل صلاحيات",section:"إدارة المسؤولين",target_id:existing.user_id,description:"تحديث الصلاحيات الفردية للحساب "+username});
    if(auditError){
      const dbRollback=await admin.from("school_admin_accounts").update({permissions:previousPermissions,updated_at:new Date().toISOString()}).eq("user_id",existing.user_id);
      const authRollback=await admin.auth.admin.updateUserById(existing.user_id,{app_metadata:previousMetadata});
      return reply({error:dbRollback.error||authRollback.error?"تعذر تسجيل العملية وفشل التراجع الكامل؛ يلزم فحص الحساب يدويًا.":"تعذر تسجيل العملية؛ تمت إعادة الصلاحيات السابقة."},503);
    }
    return reply({message:"تم حفظ الصلاحيات الفردية بنجاح.",permissions:selectedPermissions});
  }
  const active=action==="enable";
  const nextMetadata={...previousMetadata,school_staff_active:active};
  const {error:authUpdateError}=await admin.auth.admin.updateUserById(existing.user_id,{app_metadata:nextMetadata,ban_duration:active?"none":"876000h"});
  if(authUpdateError)return reply({error:"تعذر تحديث حالة الدخول؛ لم يتم تغيير سجل الحساب."},503);
  const {error:dbUpdateError}=await admin.from("school_admin_accounts").update({is_active:active,updated_at:new Date().toISOString()}).eq("user_id",existing.user_id);
  if(dbUpdateError){
    const rollback=await admin.auth.admin.updateUserById(existing.user_id,{app_metadata:previousMetadata,ban_duration:previousBan});
    return reply({error:rollback.error?"تعذر تحديث الحالة وفشل التراجع؛ يلزم فحص الحساب يدويًا.":"تعذر تحديث الحالة؛ تمت إعادة الحالة السابقة."},503);
  }
  const {error:auditError}=await admin.from("school_admin_activity").insert({actor_id:actor.user.id,actor_name:actorName,action:active?"تفعيل حساب":"إيقاف حساب",section:"إدارة المسؤولين",target_id:existing.user_id,description:(active?"تفعيل ":"إيقاف ")+"حساب "+username});
  if(auditError){
    const dbRollback=await admin.from("school_admin_accounts").update({is_active:previousActive,updated_at:new Date().toISOString()}).eq("user_id",existing.user_id);
    const authRollback=await admin.auth.admin.updateUserById(existing.user_id,{app_metadata:previousMetadata,ban_duration:previousBan});
    return reply({error:dbRollback.error||authRollback.error?"تعذر تسجيل العملية وفشل التراجع الكامل؛ يلزم فحص الحساب يدويًا.":"تعذر تسجيل العملية؛ تمت إعادة الحالة السابقة."},503);
  }
  return reply({message:active?"تم تفعيل الحساب.":"تم إيقاف الحساب."});
});