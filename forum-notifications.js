(()=>{
if(!window.supabase?.createClient||!window.SCHOOL_SUPABASE_URL||!window.SCHOOL_SUPABASE_ANON_KEY)return;
const client=window.supabase.createClient(window.SCHOOL_SUPABASE_URL,window.SCHOOL_SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let liveChannel=null;
client.auth.getSession().then(({data})=>{
 const user=data.session?.user;if(!user)return;
 liveChannel=client.channel("school-forum-alerts-"+user.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"school_forum_notifications",filter:"recipient_id=eq."+user.id},payload=>{
  const row=payload.new||{};
  const toast=document.createElement("div");toast.className="school-forum-toast";
  toast.textContent="🔔 تحديث جديد في مجتمع المدرسة";
  Object.assign(toast.style,{position:"fixed",zIndex:"99999",bottom:"22px",left:"18px",maxWidth:"min(360px,90vw)",padding:"13px 18px",borderRadius:"13px",background:"#102b46",color:"#f0cf82",font:"700 12px Cairo, sans-serif",boxShadow:"0 12px 35px #07182745",cursor:"pointer"});
  toast.addEventListener("click",()=>location.href="forum.html");document.body.append(toast);
  setTimeout(()=>toast.remove(),7000);
  if(document.hidden&&"Notification"in window&&Notification.permission==="granted"){
   const options={body:"هناك تحديث جديد في مجتمع المدرسة. اضغط للعرض.",tag:"school-forum-"+row.id,icon:"school-icon.svg",data:{url:"forum.html"}};
   if("serviceWorker"in navigator)navigator.serviceWorker.ready.then(reg=>reg.showNotification("مجتمع مدرسة الحسينية الثانوية العسكرية",options)).catch(()=>new Notification("منتدى طلاب مدرسة الحسينية",options));
   else new Notification("منتدى طلاب مدرسة الحسينية",options);
  }
 }).subscribe();
});
window.addEventListener("pagehide",()=>{if(liveChannel)client.removeChannel(liveChannel);});
})();