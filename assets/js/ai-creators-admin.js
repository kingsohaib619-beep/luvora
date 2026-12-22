(()=>{
'use strict';
const cfg=window.LUVORA_CONFIG||{},sup=window.supabase;
const $=id=>document.getElementById(id);
if(!sup||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY)return;
const db=sup.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
const say=(m,bad=false)=>{const el=$('aiStatus');if(el){el.textContent=m;el.classList.toggle('is-error',bad)}};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function action(action,payload={}){const {data,error}=await db.functions.invoke('luvora-ai-creators',{body:{action,...payload}});if(error){let detail='';try{const body=await error.context?.json();detail=body?.error?(typeof body.error==='string'?body.error:JSON.stringify(body.error))+(body.details?' · '+(typeof body.details==='string'?body.details:JSON.stringify(body.details)):''):''}catch{}throw new Error(detail||error.message||'تعذر تنفيذ العملية.')}if(data?.error)throw new Error(typeof data.error==='string'?data.error:JSON.stringify(data.error));return data}
async function load(){
 const [bots,queue,activity,setting]=await Promise.all([
  db.from('ai_bots').select('id,user_id,bot_name,username,niche,is_active,auto_publish,approval_required,last_post_at').order('created_at',{ascending:true}),
  db.from('ai_bot_queue').select('id,content,media_url,media_type,status,created_at,bot_id,ai_bots(bot_name,username)').in('status',['pending','approved']).order('created_at',{ascending:false}).limit(30),
  db.from('ai_bot_activity').select('id,activity_type,details,created_at,ai_bots(bot_name)').order('created_at',{ascending:false}).limit(20),
  db.from('ai_bot_settings').select('value').eq('key','enabled').maybeSingle()
 ]);
 for(const r of [bots,queue,activity,setting])if(r.error)throw r.error;
 const enabled=setting.data?.value===true||setting.data?.value==='true';
 $('aiSystemState').textContent=enabled?'النظام مفعّل':'النظام متوقف';
 $('aiToggleBtn').textContent=enabled?'إيقاف النظام':'تفعيل النظام';
 $('aiBotsList').innerHTML=(bots.data||[]).length?(bots.data||[]).map(b=>'<article class="ai-item"><div><b>'+esc(b.bot_name)+'</b><small dir="ltr">@'+esc(b.username)+' · '+esc(b.niche)+'</small><small>'+(b.approval_required?'يتطلب موافقة الإدارة':'نشر تلقائي')+' · '+(b.is_active?'نشط':'متوقف')+'</small></div><span class="ai-pill">'+(b.is_active?'نشط':'متوقف')+'</span></article>').join(''):'<p class="ai-empty">لم يتم إنشاء أي بوت بعد.</p>';
 $('aiQueueList').innerHTML=(queue.data||[]).length?(queue.data||[]).map(q=>'<article class="ai-queue-item"><b>'+esc(q.ai_bots?.bot_name||'بوت')+'</b><p>'+esc(q.content)+'</p>'+(q.media_url?'<img class="ai-queue-image" src="'+esc(q.media_url)+'" alt="صورة المنشور" loading="lazy">':'')+'<div><button type="button" data-ai-review="approved" data-ai-id="'+esc(q.id)+'">'+(q.status==='approved'?'استكمال النشر':'موافقة ونشر')+'</button><button type="button" data-ai-review="rejected" data-ai-id="'+esc(q.id)+'">رفض</button></div></article>').join(''):'<p class="ai-empty">لا توجد منشورات تنتظر الموافقة.</p>';
 $('aiActivityList').innerHTML=(activity.data||[]).length?(activity.data||[]).map(a=>'<article class="ai-activity-item"><b>'+esc(a.ai_bots?.bot_name||'النظام')+'</b><span>'+esc(({generated:'إنشاء حساب',queued:'منشور بانتظار الموافقة',published:'تم النشر',commented:'تعليق',replied:'رد',reacted:'تفاعل',error:'خطأ',approved:'موافقة',rejected:'رفض'}[a.activity_type]||a.activity_type))+'</span><small>'+new Date(a.created_at).toLocaleString('ar-DZ')+'</small></article>').join(''):'<p class="ai-empty">لا يوجد نشاط مسجل.</p>';
}
$('aiSeedBtn')?.addEventListener('click',async()=>{const b=$('aiSeedBtn');b.disabled=true;say('جارٍ إنشاء الحسابات الآلية…');try{const r=await action('seed_defaults');say('تم تجهيز الحسابات: '+r.bots.map(x=>x.username+' ('+x.status+')').join('، '));await load()}catch(e){say('تعذر إنشاء الحسابات: '+e.message,true)}finally{b.disabled=false}});
$('aiToggleBtn')?.addEventListener('click',async()=>{const enabled=$('aiSystemState').textContent.includes('متوقف');try{await action('set_enabled',{enabled});say(enabled?'تم تفعيل النظام.':'تم إيقاف النظام.');await load()}catch(e){say('تعذر تغيير الحالة: '+e.message,true)}});
$('aiRunBtn')?.addEventListener('click',async()=>{const b=$('aiRunBtn');b.disabled=true;say('جارٍ توليد المحتوى…');try{const r=await action('run_cycle');say('انتهت العملية: '+r.results.map(x=>x.bot+': '+x.status).join('، '));await load()}catch(e){say('تعذر التوليد: '+e.message,true)}finally{b.disabled=false}});
$('aiReplyBtn')?.addEventListener('click',async()=>{const b=$('aiReplyBtn');b.disabled=true;say('جارٍ معالجة التعليقات…');try{const r=await action('reply_to_comments');say('تم نشر '+r.replies+' ردود.');await load()}catch(e){say('تعذر معالجة التعليقات: '+e.message,true)}finally{b.disabled=false}});
$('aiRefreshBtn')?.addEventListener('click',()=>load().then(()=>say('تم تحديث البيانات.')).catch(e=>say('تعذر التحديث: '+e.message,true)));
document.addEventListener('click',async e=>{const b=e.target.closest('[data-ai-review]');if(!b)return;b.disabled=true;try{await action('review',{id:b.dataset.aiId,status:b.dataset.aiReview});say(b.dataset.aiReview==='approved'?'تمت الموافقة والنشر.':'تم رفض المنشور.');await load()}catch(err){say('تعذر حفظ المراجعة: '+err.message,true);b.disabled=false}});
load().catch(e=>say('تعذر تحميل بيانات البوتات: '+e.message,true));
})();