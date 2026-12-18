(()=>{
'use strict';
const cfg=window.LUVORA_CONFIG||{},client=window.supabase;
const status=document.getElementById('statusMessage');
const $=id=>document.getElementById(id);
let page=0,pageSize=30,totalUsers=0,searchTimer=null;
const say=m=>{status.textContent=m;status.classList.add('show');setTimeout(()=>status.classList.remove('show'),4000)};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v).toLocaleDateString('ar-DZ',{year:'numeric',month:'short',day:'numeric'}):'—';
const activeBan=v=>!!v&&new Date(v).getTime()>Date.now();
if(!client||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY){document.body.innerHTML='<main class="main"><h2>تعذر الاتصال بقاعدة البيانات</h2><p>تحقق من إعدادات Supabase.</p></main>';return}
const db=client.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
async function guard(){
 const {data:{user},error}=await db.auth.getUser();
 if(error||!user){location.replace('index.html');return false}
 const {data:profile,error:profileError}=await db.from('profiles').select('role,display_name').eq('id',user.id).maybeSingle();
 if(profileError||profile?.role!=='admin'){document.body.innerHTML='<main class="main"><h1>غير مصرح بالدخول</h1><p>هذه الصفحة مخصصة لحساب المدير فقط.</p><a href="index.html">العودة إلى Luvora</a></main>';return false}
 $('welcomeText').textContent='مرحباً '+(profile.display_name||user.email)+' — إليك ملخص نشاط الموقع.';
 return true;
}
function renderPagination(){
 const box=$('usersPagination');if(!box)return;
 const pages=Math.max(1,Math.ceil(totalUsers/pageSize));
 box.innerHTML='<button type="button" data-user-page="'+Math.max(0,page-1)+'" '+(page===0?'disabled':'')+'>السابق</button><span>صفحة '+(page+1)+' من '+pages+' · '+totalUsers.toLocaleString('ar-DZ')+' مستخدم</span><button type="button" data-user-page="'+Math.min(pages-1,page+1)+'" '+(page>=pages-1?'disabled':'')+'>التالي</button>';
}
function renderUserRows(rows){
 $('usersTable').innerHTML=rows.length?rows.map(x=>{
  const banned=activeBan(x.banned_until);
  return '<tr><td><strong dir="ltr">@'+esc(x.username||'—')+'</strong></td><td>'+esc(x.display_name||'—')+'</td><td><span class="role-pill '+(x.role==='admin'?'admin':'')+'">'+(x.role==='admin'?'مدير':'مستخدم')+'</span></td><td><span class="verify-pill '+(x.verified?'verified':'')+'">'+(x.verified?'موثّق':'غير موثّق')+'</span></td><td><button class="item-action '+(x.verified?'danger':'')+'" data-verify-user="'+esc(x.id)+'" data-verified="'+String(!!x.verified)+'">'+(x.verified?'إزالة التوثيق':'منح التوثيق')+'</button></td><td>'+date(x.created_at)+'</td><td><button class="item-action '+(banned?'':'danger')+'" data-ban-user="'+esc(x.id)+'" data-ban="'+(banned?'0':'24')+'">'+(banned?'إلغاء الحظر':'حظر 24 ساعة')+'</button></td></tr>';
 }).join(''):'<tr><td colspan="7">لا توجد نتائج مطابقة.</td></tr>';
 renderPagination();
}
async function loadUsers(){
 const q=($('usersSearch')?.value||'').trim();
 let query=db.from('profiles').select('id,username,display_name,role,verified,banned_until,created_at',{count:'exact'})
  .order('created_at',{ascending:false}).range(page*pageSize,(page+1)*pageSize-1);
 if(q){
  const safe=q.replace(/[(),'"]/g,' ').replace(/\\/g,'\\\\').replace(/%/g,'\\%').replace(/_/g,'\\_').trim();
  if(safe)query=query.or('username.ilike.%'+safe+'%,display_name.ilike.%'+safe+'%');
 }
 const {data,error,count}=await query;
 if(error)throw error;
 totalUsers=count||0;
 $('usersSearchCount').textContent=q?'نتائج البحث: '+totalUsers.toLocaleString('ar-DZ'):'إجمالي المستخدمين: '+totalUsers.toLocaleString('ar-DZ');
 $('usersSearchResults').innerHTML='';
 renderUserRows(data||[]);
}
async function count(table,extra){
 let q=db.from(table).select('id',{count:'exact',head:true});if(extra)q=extra(q);
 const {count,error}=await q;if(error)throw error;return count??0;
}
async function setBan(id,hours){
 if(!confirm(hours?'حظر هذا المستخدم لمدة 24 ساعة؟':'إلغاء الحظر عن هذا المستخدم؟'))return;
 const {error}=await db.rpc('admin_set_user_ban',{target_user_id:id,ban_hours:hours});
 if(error){say('تعذر تنفيذ الإجراء: '+error.message);return}
 say(hours?'تم حظر المستخدم لمدة 24 ساعة.':'تم إلغاء الحظر.');
 await loadUsers();
}
async function loadReports(){
 const [posts,profiles]=await Promise.all([
  db.from('post_reports').select('id,post_id,reporter_id,reason,details,status,created_at').order('created_at',{ascending:false}).limit(50),
  db.from('profile_reports').select('id,reported_id,reporter_id,reason,details,status,created_at').order('created_at',{ascending:false}).limit(50)
 ]);
 if(posts.error||profiles.error)throw(posts.error||profiles.error);
 const render=(rows,type)=>rows.length?rows.map(x=>{
  const target=type==='post'?'منشور: '+x.post_id:'حساب مُبلّغ عنه: '+x.reported_id;
  const statuses=type==='post'?['pending','reviewed','dismissed','actioned']:['pending','reviewing','resolved','dismissed'];
  return '<article class="admin-report-card"><div class="admin-report-head"><b>'+esc(type==='post'?'بلاغ منشور':'بلاغ حساب')+'</b><small>'+date(x.created_at)+'</small></div><p><strong>السبب:</strong> '+esc(x.reason)+'</p><p><strong>المعرّف:</strong> <code>'+esc(target)+'</code></p><p><strong>المبلّغ:</strong> <code>'+esc(x.reporter_id)+'</code></p><p class="admin-report-details">'+esc(x.details||'لا توجد تفاصيل إضافية.')+'</p><div class="admin-report-actions"><label>حالة البلاغ <select data-report-status data-report-table="'+type+'" data-report-id="'+esc(x.id)+'">'+statuses.map(s=>'<option value="'+s+'" '+(x.status===s?'selected':'')+'>'+({pending:'قيد الانتظار',reviewed:'تمت المراجعة',reviewing:'قيد المراجعة',dismissed:'مرفوض',actioned:'تم اتخاذ إجراء',resolved:'تم الحل'}[s])+'</option>').join('')+'</select></label><button type="button" class="item-action" data-save-report="'+esc(x.id)+'" data-report-table="'+type+'">حفظ الحالة</button></div></article>';
 }).join(''):'<div class="empty">لا توجد بلاغات.</div>';
 $('postReportsList').innerHTML=render(posts.data||[],'post');
 $('profileReportsList').innerHTML=render(profiles.data||[],'profile');
}
async function load(){
 const [users,gifts,templates,pending]=await Promise.all([count('profiles'),count('gifts'),count('templates'),count('template_uploads',q=>q.eq('status','pending'))]);
 $('usersCount').textContent=users.toLocaleString('ar-DZ');
 $('giftsCount').textContent=gifts.toLocaleString('ar-DZ');
 $('templatesCount').textContent=templates.toLocaleString('ar-DZ');
 $('pendingCount').textContent=pending.toLocaleString('ar-DZ');
 const [g,t,p]=await Promise.all([
  db.from('gifts').select('id,title,recipient,created_at').order('created_at',{ascending:false}).limit(10),
  db.from('templates').select('id,name,category,is_active,created_at').order('created_at',{ascending:false}).limit(30),
  db.from('template_uploads').select('id,name,status,created_at').eq('status','pending').order('created_at',{ascending:false}).limit(20)
 ]);
 if(g.error||t.error||p.error)throw(g.error||t.error||p.error);
 $('giftsTable').innerHTML=g.data?.length?g.data.map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+esc(x.recipient)+'</td><td>'+date(x.created_at)+'</td></tr>').join(''):'<tr><td colspan="3">لا توجد هدايا بعد.</td></tr>';
 $('templatesList').innerHTML=t.data?.length?t.data.map(x=>'<div class="item-row"><div><b>'+esc(x.name)+'</b><small>'+esc(x.category)+' · '+(x.is_active?'منشور':'مخفي')+'</small></div><div class="item-actions"><button class="item-action" data-template="'+esc(x.id)+'" data-active="'+x.is_active+'">'+(x.is_active?'إخفاء القالب':'نشر القالب')+'</button></div></div>').join(''):'<div class="empty">لا توجد قوالب إضافية.</div>';
 $('uploadsList').innerHTML=p.data?.length?p.data.map(x=>'<div class="item-row"><div><b>'+esc(x.name)+'</b><small>أُرسل في '+date(x.created_at)+'</small></div><div class="item-actions"><button class="item-action" data-upload="'+esc(x.id)+'" data-status="approved">قبول</button><button class="item-action danger" data-upload="'+esc(x.id)+'" data-status="rejected">رفض</button></div></div>').join(''):'<div class="empty">لا توجد طلبات قيد المراجعة.</div>';
 await Promise.all([loadUsers(),loadReports()]);
}
document.addEventListener('click',async e=>{
 const pageBtn=e.target.closest('[data-user-page]');if(pageBtn){page=Number(pageBtn.dataset.userPage);loadUsers().catch(x=>say('تعذر تحميل المستخدمين: '+x.message));return}
 const verify=e.target.closest('[data-verify-user]');if(verify){const next=verify.dataset.verified!=='true';if(!confirm(next?'منح علامة التوثيق لهذا الحساب؟':'إزالة علامة التوثيق من هذا الحساب؟'))return;verify.disabled=true;const {error}=await db.rpc('admin_set_user_verified',{target_user_id:verify.dataset.verifyUser,verified_value:next});if(error){say('تعذر تغيير التوثيق: '+error.message);verify.disabled=false}else{say(next?'تم توثيق الحساب بنجاح.':'تمت إزالة التوثيق.');await loadUsers()}return}
 const ban=e.target.closest('[data-ban-user]');if(ban){await setBan(ban.dataset.banUser,Number(ban.dataset.ban));return}
 const template=e.target.closest('[data-template]');if(template){template.disabled=true;const {error}=await db.from('templates').update({is_active:template.dataset.active!=='true'}).eq('id',template.dataset.template);if(error){say('تعذر تحديث القالب: '+error.message);template.disabled=false}else{say('تم تحديث القالب.');await load()}return}
 const upload=e.target.closest('[data-upload]');if(upload){upload.disabled=true;const {error}=await db.from('template_uploads').update({status:upload.dataset.status}).eq('id',upload.dataset.upload);if(error){say('تعذر تحديث الطلب: '+error.message);upload.disabled=false}else{say('تم تحديث الطلب.');await load()}return}
 const report=e.target.closest('[data-save-report]');if(report){const type=report.dataset.reportTable,table=type==='post'?'post_reports':'profile_reports',select=document.querySelector('[data-report-status][data-report-table="'+type+'"][data-report-id="'+report.dataset.saveReport+'"]');if(!select)return;report.disabled=true;const {error}=await db.from(table).update({status:select.value}).eq('id',report.dataset.saveReport);if(error){say('تعذر تحديث البلاغ: '+error.message);report.disabled=false}else say('تم تحديث حالة البلاغ.');return}
});
$('usersSearch')?.addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{page=0;loadUsers().catch(e=>say('تعذر البحث: '+e.message))},280)});
$('refreshBtn').addEventListener('click',()=>load().catch(e=>say('تعذر تحميل البيانات: '+e.message)));
$('signOutBtn').addEventListener('click',async()=>{await db.auth.signOut();location.replace('index.html')});
guard().then(ok=>{if(ok)load().catch(e=>say('تعذر تحميل البيانات: '+e.message))});
})();