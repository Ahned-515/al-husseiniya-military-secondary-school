import { createClient } from "npm:@supabase/supabase-js@2";
const origin="https://ahned-515.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8"}});
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.headers.get("origin")!==origin)return reply({error:"طلب غير مسموح."},403);
  if(req.method!=="POST")return reply({error:"طريقة الطلب غير مدعومة."},405);
  const authorization=req.headers.get("Authorization")||"";
  if(!authorization.startsWith("Bearer "))return reply({error:"سجّل الدخول أولًا."},401);
  let body:{user_id?:string;action?:string};
  try{body=await req.json()}catch{return reply({error:"بيانات الطلب غير صحيحة."},400)}
  if(!body.user_id||!/^[0-9a-f-]{36}$/i.test(body.user_id)||!["grant","revoke"].includes(body.action||""))return reply({error:"بيانات الصلاحية غير صحيحة."},400);
  const url=Deno.env.get("SUPABASE_URL")||"";
  const pubMap=Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}";
  const secretMap=Deno.env.get("SUPABASE_SECRET_KEYS")||"{}";
  let pub="",secret="";
  try{pub=JSON.parse(pubMap).default||"";secret=JSON.parse(secretMap).default||""}catch{}
  if(!url||!pub||!secret)return reply({error:"خدمة الصلاحيات غير متاحة."},503);
  const userClient=createClient(url,pub,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:actor,error:actorError}=await userClient.auth.getUser();
  if(actorError||!actor.user)return reply({error:"انتهت جلسة الدخول."},401);
  if(actor.user.app_metadata?.role!=="admin")return reply({error:"هذه العملية متاحة لمسؤول الموقع فقط."},403);
  if(actor.user.id===body.user_id&&body.action==="revoke")return reply({error:"لا يمكنك إلغاء صلاحية حسابك الحالي."},400);
  const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:target,error:targetError}=await admin.auth.admin.getUserById(body.user_id);
  if(targetError||!target.user)return reply({error:"لم يتم العثور على الحساب المطلوب."},404);
  const metadata={...(target.user.app_metadata||{})};
  if(body.action==="grant")metadata.role="admin";else delete metadata.role;
  const {error:updateError}=await admin.auth.admin.updateUserById(body.user_id,{app_metadata:metadata});
  if(updateError)return reply({error:"تعذر تحديث صلاحية الحساب."},503);
  const profileUpdate=body.action==="grant"?{is_site_admin:true,status:"approved"}:{is_site_admin:false};
  const {error:profileError}=await admin.from("user_profiles").update(profileUpdate).eq("id",body.user_id);
  if(profileError)return reply({error:"تم تحديث صلاحية الدخول لكن تعذر تحديث بطاقة الحساب."},503);
  return reply({message:body.action==="grant"?"تم منح الحساب صلاحية مسؤول الموقع.":"تم إلغاء صلاحية مسؤول الموقع."});
});