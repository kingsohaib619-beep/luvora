(()=>{
const cfg=window.LUVORA_CONFIG||{},client=window.supabase;
const status=document.getElementById('statusMessage');
let currentAdminId=null,allUsersCache=[];
const say=m=>{status.textContent=m;status.classList.add('show');setTimeout(()=>status.classList.remove('show'),3200)};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v).toLocaleDateString('ar-DZ',{year:'numeric',month:'short',day:'numeric'}):'—';
if(!client||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY){document.body.innerHTML='<main class="main"><h2>تعذر الاتصال بقاعدة البيانات</h2><p>تحقق من إعدادات Supabase.</p></main>';return}
const db=client.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
async function guard(){
 const {data:{user},error}=await db.auth.getUser();
 if(error||!user){location.replace('index.html');return false}
 currentAdminId=user.id;
 const {data:profile,error:profileError}=await db.from('profiles').select('role,display_name').eq('id',user.id).maybeSingle();
 if(profileError||profile?.role!=='admin'){document.body.innerHTML='<main class="main"><h1>غير مصرح بالدخول</h1><p>هذه الصفحة مخصصة لحساب المدير فقط.</p><a href="index.html">العودة إلى Luvora</a></main>';return false}
 document.getElementById('welcomeText').textContent='مرحباً '+(profile.display_name||user.email)+' — إليك ملخص نشاط الموقع.';
 return true;
}
async function allProfiles(){
 let rows=[],start=0;
 while(true){
  const {data,error}=await db.from('profiles').select('id,username,display_name,role,verified,created_at').order('created_at',{ascending:false}).range(start,start+999);
  if(error)throw error;
  rows.push(...(data||[]));
  if(!data||data.length<1000)break;
  start+=1000;
 }
 return {data:rows,error:null};
}
async function count(table,extra){
 let q=db.from(table).select('id',{count:'exact',head:true});
 if(extra)q=extra(q);
 const {count,error}=await q;if(error)throw error;return count??0;
}

function renderUsers(){
 const q=(document.getElementById('usersSearch')?.value||'').trim().toLocaleLowerCase();
 const filtered=allUsersCache.filter(x=>[x.username,x.display_name,x.role].some(v=>String(v||'').toLocaleLowerCase().includes(q)));
 const countEl=document.getElementById('usersSearchCount');
 if(countEl)countEl.textContent=q?'نتائج البحث: '+filtered.length.toLocaleString('ar-DZ'):'جميع المستخدمين: '+allUsersCache.length.toLocaleString('ar-DZ');
 allUsersCache=u.data||[];renderUsers();
 document.querySelectorAll('[data-verify-user]').forEach(b=>b.addEventListener('click',async()=>{
  const next=b.dataset.verified!=='true';if(!confirm(next?'منح علامة التوثيق لهذا الحساب؟':'إزالة علامة التوثيق من هذا الحساب؟'))return;b.disabled=true;
  const {error}=await db.rpc('admin_set_user_verified',{target_user_id:b.dataset.verifyUser,verified_value:next});
  if(error){say('تعذر تغيير التوثيق: '+error.message);b.disabled=false}else{say(next?'تم توثيق الحساب بنجاح.':'تمت إزالة التوثيق.');await load()}
 }));
}

async function load(){
 const [users,gifts,templates,pending]=await Promise.all([
 count('profiles'),count('gifts'),count('templates'),count('template_uploads',q=>q.eq('status','pending'))
 ]);
 document.getElementById('usersCount').textContent=users.toLocaleString('ar-DZ');
 document.getElementById('giftsCount').textContent=gifts.toLocaleString('ar-DZ');
 document.getElementById('templatesCount').textContent=templates.toLocaleString('ar-DZ');
 document.getElementById('pendingCount').textContent=pending.toLocaleString('ar-DZ');
 const [u,g,t,p]=await Promise.all([
 allProfiles(),
 db.from('gifts').select('id,title,recipient,created_at').order('created_at',{ascending:false}).limit(10),
 db.from('templates').select('id,name,category,is_active,created_at').order('created_at',{ascending:false}).limit(30),
 db.from('template_uploads').select('id,name,status,created_at').eq('status','pending').order('created_at',{ascending:false}).limit(20)
 ]);
 if(u.error||g.error||t.error||p.error)throw (u.error||g.error||t.error||p.error);
 document.getElementById('usersTable').innerHTML=u.data?.length?u.data.map(x=>'<tr><td><strong dir="ltr">@'+esc(x.username||'—')+'</strong></td><td>'+esc(x.display_name||'—')+'</td><td><span class="role-pill '+(x.role==='admin'?'admin':'')+'">'+(x.role==='admin'?'مدير':'مستخدم')+'</span></td><td><span class="verify-pill '+(x.verified?'verified':'')+'">'+(x.verified?'موثّق':'غير موثّق')+'</span></td><td>'+'<button class="item-action '+(x.verified?'danger':'')+'" data-verify-user="'+esc(x.id)+'" data-verified="'+String(!!x.verified)+'">'+(x.verified?'إزالة التوثيق':'منح التوثيق')+'</button>'+'</td><td>'+date(x.created_at)+'</td></tr>').join(''):'<tr><td colspan="6">لا يوجد مستخدمون.</td></tr>';
 document.getElementById('giftsTable').innerHTML=g.data?.length?g.data.map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+esc(x.recipient)+'</td><td>'+date(x.created_at)+'</td></tr>').join(''):'<tr><td colspan="3">لا توجد هدايا بعد.</td></tr>';
 document.getElementById('templatesList').innerHTML=t.data?.length?t.data.map(x=>'<div class="item-row"><div><b>'+esc(x.name)+'</b><small>'+esc(x.category)+' · '+(x.is_active?'منشور':'مخفي')+'</small></div><div class="item-actions"><button class="item-action" data-template="'+esc(x.id)+'" data-active="'+x.is_active+'">'+(x.is_active?'إخفاء القالب':'نشر القالب')+'</button></div></div>').join(''):'<div class="empty">لا توجد قوالب إضافية.</div>';
 document.getElementById('uploadsList').innerHTML=p.data?.length?p.data.map(x=>'<div class="item-row"><div><b>'+esc(x.name)+'</b><small>أُرسل في '+date(x.created_at)+'</small></div><div class="item-actions"><button class="item-action" data-upload="'+esc(x.id)+'" data-status="approved">قبول</button><button class="item-action danger" data-upload="'+esc(x.id)+'" data-status="rejected">رفض</button></div></div>').join(''):'<div class="empty">لا توجد طلبات قيد المراجعة.</div>';
 document.querySelectorAll('[data-verify-user]').forEach(b=>b.addEventListener('click',async()=>{
  const next=b.dataset.verified!=='true';if(!confirm(next?'منح علامة التوثيق لهذا الحساب؟':'إزالة علامة التوثيق من هذا الحساب؟'))return;b.disabled=true;
  const {error}=await db.rpc('admin_set_user_verified',{target_user_id:b.dataset.verifyUser,verified_value:next});
  if(error){say('تعذر تغيير التوثيق: '+error.message);b.disabled=false}else{say(next?'تم توثيق الحساب بنجاح.':'تمت إزالة التوثيق.');await load()}
 }));
 document.querySelectorAll('[data-template]').forEach(b=>b.addEventListener('click',async()=>{
  b.disabled=true;const {error}=await db.from('templates').update({is_active:b.dataset.active!=='true'}).eq('id',b.dataset.template);
  if(error)say('تعذر تحديث القالب: '+error.message);else{say('تم تحديث حالة القالب.');await load()}
 }));
 document.querySelectorAll('[data-upload]').forEach(b=>b.addEventListener('click',async()=>{
  b.disabled=true;const {error}=await db.from('template_uploads').update({status:b.dataset.status}).eq('id',b.dataset.upload);
  if(error)say('تعذر تحديث الطلب: '+error.message);else{say('تم تحديث الطلب.');await load()}
 }));
}
document.getElementById('usersSearch')?.addEventListener('input',renderUsers);
document.getElementById('refreshBtn').addEventListener('click',()=>load().catch(e=>say('تعذر تحميل البيانات: '+e.message)));
document.getElementById('signOutBtn').addEventListener('click',async()=>{await db.auth.signOut();location.replace('index.html')});
guard().then(ok=>{if(ok)load().catch(e=>say('تعذر تحميل البيانات: '+e.message))});
})();