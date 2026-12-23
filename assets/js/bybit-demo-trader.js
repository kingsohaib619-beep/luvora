(()=>{'use strict';
const cfg=window.LUVORA_CONFIG||{},sb=window.supabase;
if(!sb||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY)return;
const db=sb.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
const $=id=>document.getElementById(id);
const status=(msg,bad=false)=>{const e=$('bybitDemoStatus');if(e){e.textContent=msg;e.classList.toggle('is-error',bad)}};
const btn=$('bybitDemoTest');
if(!btn)return;
btn.addEventListener('click',async()=>{
 btn.disabled=true;btn.textContent='جارٍ اختبار الاتصال…';
 status('نتحقق من اتصال Bybit Demo وبيانات الحساب. لن يتم تنفيذ أي صفقة.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'connection_test'}});
  if(error){let msg=error.message||'تعذر الاتصال';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok||!data?.connected)throw new Error(data?.error||'لم ينجح الاتصال');
  status('تم الاتصال بنجاح ببيئة Bybit Demo. نوع الحساب: '+(data.accountType||'UNIFIED')+'. لم يتم تنفيذ أي صفقة.');
  $('bybitDemoState').textContent='متصل بالحساب التجريبي';
  $('bybitDemoState').classList.add('is-connected');
 }catch(e){status('فشل اختبار الاتصال: '+e.message,true);$('bybitDemoState').textContent='غير متصل';$('bybitDemoState').classList.remove('is-connected')}
 finally{btn.disabled=false;btn.textContent='اختبار اتصال Bybit Demo'}
});
})();