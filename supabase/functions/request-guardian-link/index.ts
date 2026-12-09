import { createClient } from "npm:@supabase/supabase-js@2";
const origin="https://ahned-515.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8"}});
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.headers.get("origin")!==origin)return reply({error:"طلب غير مسموح."},403);
  if(req.method!=="POST")return reply({error:"طريقة الطلب غير مدعومة."},405);
  const auth=req.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer "))return reply({error:"سجّل الدخول أولًا."},401);
  let body:{student_name?:string;seat_number?:string;relationship?:string};
  try{body=await req.json()}catch{return reply({error:"بيانات الطلب غير صحيحة."},400)}
  const name=typeof body.student_name==="string"?body.student_name.normalize("NFC").trim().replace(/\s+/g," "):"";
  const seat=typeof body.seat_number==="string"?body.seat_number.trim():"";
  if(name.length<4||name.length>160||!/^[\p{L}\p{N}٠-٩-]{2,20}$/u.test(seat))return reply({error:"أدخل اسم الطالب ورقم جلوس صحيحين."},400);
  const url=Deno.env.get("SUPABASE_URL")||"";
  const pubMap=Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}";
  const secretMap=Deno.env.get("SUPABASE_SECRET_KEYS")||"{}";
  let pub="",secret="";
  try{pub=JSON.parse(pubMap).default||"";secret=JSON.parse(secretMap).default||""}catch{}
  if(!pub||!secret||!url)return reply({error:"الخدمة غير متاحة مؤقتًا."},503);
  const userClient=createClient(url,pub,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:userData,error:userError}=await userClient.auth.getUser();
  if(userError||!userData.user)return reply({error:"انتهت جلسة الدخول. سجّل الدخول مرة أخرى."},401);
  const {data:guardian,error:guardianError}=await userClient.from("user_profiles").select("id,role,status").eq("id",userData.user.id).single();
  if(guardianError||guardian?.role!=="guardian"||guardian?.status!=="approved")return reply({error:"هذه الخدمة متاحة لحساب ولي أمر معتمد فقط."},403);
  const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const escaped=name.replace(/[\\%_]/g,"\\$&");
  const {data:students,error:studentError}=await admin.from("user_profiles").select("id,display_name,seat_number")
    .eq("role","student").eq("status","approved").ilike("display_name",escaped).eq("seat_number",seat).limit(2);
  if(studentError)return reply({error:"تعذر التحقق من بيانات الطالب."},503);
  if(!students||students.length!==1)return reply({error:"لم يتم العثور على طالب مطابق للاسم ورقم الجلوس."},404);
  const {count}=await admin.from("guardian_student_links").select("id",{count:"exact",head:true}).eq("guardian_id",userData.user.id).in("status",["pending","approved"]);
  if((count||0)>=5)return reply({error:"يمكن ربط خمسة طلاب كحد أقصى بالحساب."},400);
  const {error:insertError}=await admin.from("guardian_student_links").insert({
    guardian_id:userData.user.id,student_id:students[0].id,status:"pending",
    relationship:typeof body.relationship==="string"?body.relationship.slice(0,40):""
  });
  if(insertError){
    if(insertError.code==="23505")return reply({error:"سبق إرسال طلب ربط لهذا الطالب."},409);
    return reply({error:"تعذر إرسال طلب الربط."},503);
  }
  return reply({message:"تم إرسال طلب الربط إلى إدارة المدرسة للمراجعة."});
});