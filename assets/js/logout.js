(()=>{'use strict';
const status=document.getElementById('logoutStatus');
const show=(message)=>{if(status)status.textContent=message};
(async()=>{
 try{
  const cfg=window.LUVORA_CONFIG;
  if(!window.supabase||!cfg?.SUPABASE_URL||!cfg?.SUPABASE_ANON_KEY)throw new Error('تعذر الاتصال بخدمة الحساب.');
  const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
  const {error}=await db.auth.signOut();
  if(error)throw error;
  show('تم تسجيل الخروج بنجاح. جارٍ تحويلك إلى صفحة الدخول…');
  location.replace('/login.html?loggedout=1');
 }catch(error){
  console.error('Luvora logout error:',error);
  show('تعذر إغلاق الجلسة تلقائياً. يمكنك المتابعة إلى صفحة تسجيل الدخول.');
  const link=document.getElementById('loginFallback');
  if(link)link.hidden=false;
 }
})();
})();