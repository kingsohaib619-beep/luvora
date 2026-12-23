(()=>{
const cfg=window.LUVORA_CONFIG||{},$=s=>document.querySelector(s);
if(!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||!window.supabase){location.href='index.html';return}
const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
let me=null,profiles=new Map(),conversations=[],searchTimer=null,loadTimer=null,loading=false,loadAgain=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const avatar=p=>p?.avatar_url||'assets/avatar-default-male.svg';
const name=p=>p?.display_name||p?.username||'عضو Luvora';
const stamp=v=>{if(!v)return'';const d=new Date(v),now=new Date(),same=d.toDateString()===now.toDateString();return same?d.toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString('ar',{day:'numeric',month:'short'})};
const preview=m=>{if(m.deleted_at)return'تم حذف الرسالة';if(m.body)return m.body;if((m.media_type||'').startsWith('audio/'))return'🎙 رسالة صوتية';if((m.media_type||'').startsWith('image/'))return'📷 صورة';if((m.media_type||'').startsWith('video/'))return'🎬 فيديو';return m.media_path?'📎 ملف':'ابدأ المحادثة الآن'};
function openChat(id){location.href='chat.html?userId='+encodeURIComponent(id)}
async function getProfiles(ids){const missing=[...new Set(ids)].filter(id=>!profiles.has(id));if(!missing.length)return;const {data}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin,gender').in('id',missing);(data||[]).forEach(p=>profiles.set(p.id,p))}
function renderList(){const root=$('#inboxList');root.innerHTML='';$('#conversationCount').textContent=conversations.length;if(!conversations.length){root.innerHTML='<p class="inbox-muted">لا توجد محادثات بعد. ابحث عن شخص وابدأ أول رسالة 💜</p>';return}
 for(const c of conversations){const p=c.profile;if(!p)continue;const b=document.createElement('button');b.type='button';b.className='inbox-item'+(c.unread?' unread':'');b.innerHTML=(window.LuvoraUserAvatar?.markup(p,'<img class="inbox-avatar" src="'+esc(avatar(p))+'" alt="">','inbox-avatar-button')||'<img class="inbox-avatar" src="'+esc(avatar(p))+'" alt="">')+'<span class="inbox-person"><span class="inbox-person-top"><strong>'+(window.LuvoraBadges?window.LuvoraBadges.name(name(p),p):esc(name(p)))+'</strong><time>'+esc(stamp(c.message.created_at))+'</time></span><span class="inbox-preview">'+(c.message.sender_id===me.id?'أنت: ':'')+esc(preview(c.message))+'</span></span>'+(c.unread?'<span class="inbox-badge" aria-label="رسالة غير مقروءة"></span>':'');b.querySelector('[data-luvora-user-id]')?.addEventListener('click',e=>e.stopPropagation());b.onclick=()=>openChat(c.id);root.append(b)}
}
function renderActive(){const root=$('#activeUsers');const active=conversations.filter(c=>c.online).slice(0,12);root.innerHTML='';if(!active.length){root.innerHTML='<p class="inbox-muted">لا يوجد أصدقاء متصلون حالياً</p>';return}for(const c of active){const p=c.profile,b=document.createElement('button');b.className='active-user';b.type='button';b.innerHTML=(window.LuvoraUserAvatar?.markup(p,'<span class="active-avatar"><img src="'+esc(avatar(p))+'" alt=""></span>','active-avatar-button')||'<span class="active-avatar"><img src="'+esc(avatar(p))+'" alt=""></span>')+'<small>'+esc(name(p).split(' ')[0])+'</small>';b.onclick=()=>openChat(c.id);root.append(b)}}
async function load(){if(loading){loadAgain=true;return}loading=true;try{const {data,error}=await db.rpc('get_my_conversations');if(error){$('#inboxList').innerHTML='<p class="inbox-muted">تعذر تحميل المحادثات: '+esc(error.message)+'</p>';return}
 const rows=Array.isArray(data)?data:[],ids=rows.map(x=>x.user_id);
 let online=new Set();
 const [profilesResult,presenceResult]=await Promise.all([
  (async()=>{const missing=[...new Set(ids)].filter(id=>!profiles.has(id));if(!missing.length)return {data:[]};return db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin,gender').in('id',missing)})(),
  ids.length?db.from('luvora_user_presence').select('user_id,last_seen_at').in('user_id',ids):Promise.resolve({data:[]})
 ]);
 (profilesResult.data||[]).forEach(p=>profiles.set(p.id,p));
 const cutoff=Date.now()-5*60*1000;(presenceResult.data||[]).forEach(x=>{if(new Date(x.last_seen_at).getTime()>cutoff)online.add(x.user_id)});
 conversations=rows.map(x=>({id:x.user_id,message:x.message,profile:profiles.get(x.user_id),unread:Number(x.unread_count)||0,online:online.has(x.user_id)})).filter(x=>x.profile&&x.message);renderList();renderActive()
 }finally{loading=false;if(loadAgain){loadAgain=false;load()}}}
function scheduleLoad(){clearTimeout(loadTimer);loadTimer=setTimeout(load,350)}
async function search(q){const box=$('#searchResults');if(q.trim().length<2){box.classList.add('hidden');box.innerHTML='';return}const term=q.trim().replace(/[(),'"]/g,' ').replace(/\\/g,'\\\\').replace(/%/g,'\\%').replace(/_/g,'\\_');const {data,error}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin,gender').or('username.ilike.%'+term+'%,display_name.ilike.%'+term+'%').neq('id',me.id).limit(15);box.innerHTML='';if(error){box.innerHTML='<p class="inbox-muted">تعذر البحث حالياً.</p>'}else if(!data?.length){box.innerHTML='<p class="inbox-muted">لم نعثر على مستخدم بهذا الاسم.</p>'}else{for(const p of data){profiles.set(p.id,p);const b=document.createElement('button');b.className='inbox-item';b.type='button';b.innerHTML=(window.LuvoraUserAvatar?.markup(p,'<img class="inbox-avatar" src="'+esc(avatar(p))+'" alt="">','inbox-search-avatar')||'<img class="inbox-avatar" src="'+esc(avatar(p))+'" alt="">')+'<span class="inbox-person"><span class="inbox-person-top"><strong>'+(window.LuvoraBadges?window.LuvoraBadges.name(name(p),p):esc(name(p)))+'</strong></span><span class="inbox-preview">@'+esc(p.username||'')+' · بدء محادثة</span></span>';b.onclick=()=>openChat(p.id);box.append(b)}}box.classList.remove('hidden')}

let aiBots=[];
async function loadAiGroups(){
 const section=$('#aiGroupsSection'),root=$('#aiGroupsList');if(!section||!root)return;
 const {data:profile}=await db.from('public_profiles').select('is_admin').eq('id',me.id).maybeSingle();
 if(!profile?.is_admin)return;
 $('#createAiGroupButton').classList.remove('hidden');section.classList.remove('hidden');
 const {data,error}=await db.from('luvora_ai_groups').select('id,name,updated_at').eq('owner_id',me.id).order('updated_at',{ascending:false});
 if(error){root.innerHTML='<p class="inbox-muted">تعذر تحميل مجموعات AI.</p>';return}
 root.innerHTML='';
 if(!data?.length){root.innerHTML='<p class="inbox-muted">لم تنشئ أي مجموعة بعد. أنشئ أول غرفة نقاش خاصة بك.</p>';return}
 for(const g of data){const b=document.createElement('button');b.type='button';b.className='ai-group-list-item';b.innerHTML='<span class="ai-group-icon">✦</span><span class="ai-group-list-meta"><strong>'+esc(g.name)+'</strong><small>غرفة خاصة · افتح المحادثة</small></span><span class="ai-group-arrow">‹</span>';b.onclick=()=>location.href='ai-group.html?groupId='+encodeURIComponent(g.id);root.append(b)}
}
async function openAiGroupCreator(){
 const modal=$('#aiGroupModal');modal.classList.remove('hidden');$('#aiGroupCreateStatus').textContent='';$('#aiBotChoices').innerHTML='<p class="inbox-muted">جارٍ تحميل حسابات AI...</p>';
 const {data,error}=await db.from('ai_bots').select('id,user_id,bot_name,username,niche,avatar_url,is_active').eq('is_active',true).order('created_at');
 if(error){$('#aiBotChoices').innerHTML='<p class="inbox-muted">تعذر تحميل الحسابات الذكية: '+esc(error.message)+'</p>';return}
 aiBots=data||[];$('#aiBotChoices').innerHTML='';
 if(!aiBots.length){$('#aiBotChoices').innerHTML='<p class="inbox-muted">لا توجد حسابات AI نشطة حالياً.</p>';return}
 for(const bot of aiBots){const row=document.createElement('label');row.className='ai-bot-choice';row.innerHTML='<input type="checkbox" value="'+esc(bot.user_id)+'"><img src="'+esc(bot.avatar_url||'assets/avatar-default-male.svg')+'" alt=""><span><strong>'+esc(bot.bot_name)+'</strong><small>@'+esc(bot.username)+' · '+esc(bot.niche)+'</small></span>';$('#aiBotChoices').append(row)}
}
async function ensureTradeMaster(){
 const button=$('#ensureTradeMasterButton'),status=$('#aiGroupCreateStatus');button.disabled=true;status.textContent='جارٍ إنشاء حساب Trade Master AI...';
 try{const {data,error}=await db.functions.invoke('luvora-ai-group',{body:{action:'ensure_trade_master'}});if(error)throw error;if(data?.error)throw new Error(data.error);
  status.textContent=data.created?'تم إنشاء Trade Master AI بنجاح. أعد اختيار الحسابات لإضافته إلى المجموعة.':'حساب Trade Master AI موجود بالفعل. أعد تحميل القائمة.';
  await openAiGroupCreator();
 }catch(e){status.textContent='تعذر إنشاء الحساب: '+(e.message||'خطأ غير معروف');button.disabled=false}
}
async function createAiGroup(){
 const name=$('#aiGroupName').value.trim(),ids=[...$('#aiBotChoices').querySelectorAll('input:checked')].map(x=>x.value),button=$('#confirmCreateAiGroup'),status=$('#aiGroupCreateStatus');
 if(!name){status.textContent='اكتب اسم المجموعة أولاً.';return}
 if(!ids.length){status.textContent='اختر حساب AI واحداً على الأقل.';return}
 button.disabled=true;status.textContent='جارٍ إنشاء المجموعة...';
 try{const {data,error}=await db.rpc('luvora_create_ai_group',{p_name:name,p_bot_user_ids:ids});if(error)throw error;
  if(!data)throw new Error('لم يتم إنشاء المجموعة.');
  location.href='ai-group.html?groupId='+encodeURIComponent(data);
 }catch(error){status.textContent='تعذر إنشاء المجموعة: '+(error.message||'خطأ غير معروف');button.disabled=false}
}

async function init(){const {data,error}=await db.auth.getSession();if(error||!data.session?.user){location.href='index.html';return}me=data.session.user;await Promise.all([load(),loadAiGroups()]);$('#inboxSearch').addEventListener('input',e=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>search(e.target.value),220)});$('#newChatButton').onclick=()=>{$('#inboxSearch').focus();$('#inboxSearch').scrollIntoView({behavior:'smooth',block:'center'})};$('#createAiGroupButton').onclick=openAiGroupCreator;$('#closeAiGroupModal').onclick=()=>$('#aiGroupModal').classList.add('hidden');$('#aiGroupModal').addEventListener('click',e=>{if(e.target.id==='aiGroupModal')e.currentTarget.classList.add('hidden')});$('#confirmCreateAiGroup').onclick=createAiGroup;$('#ensureTradeMasterButton').onclick=ensureTradeMaster;db.channel('luvora-inbox-'+me.id).on('postgres_changes',{event:'*',schema:'public',table:'direct_messages'},scheduleLoad).on('postgres_changes',{event:'*',schema:'public',table:'luvora_ai_groups'},loadAiGroups).subscribe()}
init();
})();