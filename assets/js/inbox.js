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
 for(const c of conversations){const p=c.profile;if(!p)continue;const b=document.createElement('button');b.type='button';b.className='inbox-item'+(c.unread?' unread':'');b.innerHTML='<img class="inbox-avatar" src="'+esc(avatar(p))+'" alt=""><span class="inbox-person"><span class="inbox-person-top"><strong>'+(window.LuvoraBadges?window.LuvoraBadges.name(name(p),p):esc(name(p)))+'</strong><time>'+esc(stamp(c.message.created_at))+'</time></span><span class="inbox-preview">'+(c.message.sender_id===me.id?'أنت: ':'')+esc(preview(c.message))+'</span></span>'+(c.unread?'<span class="inbox-badge" aria-label="رسالة غير مقروءة"></span>':'');b.onclick=()=>openChat(c.id);root.append(b)}
}
function renderActive(){const root=$('#activeUsers');const active=conversations.filter(c=>c.online).slice(0,12);root.innerHTML='';if(!active.length){root.innerHTML='<p class="inbox-muted">لا يوجد أصدقاء متصلون حالياً</p>';return}for(const c of active){const p=c.profile,b=document.createElement('button');b.className='active-user';b.type='button';b.innerHTML='<span class="active-avatar"><img src="'+esc(avatar(p))+'" alt=""></span><small>'+esc(name(p).split(' ')[0])+'</small>';b.onclick=()=>openChat(c.id);root.append(b)}}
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
async function search(q){const box=$('#searchResults');if(q.trim().length<2){box.classList.add('hidden');box.innerHTML='';return}const term=q.trim().replace(/[(),'"]/g,' ').replace(/\\/g,'\\\\').replace(/%/g,'\\%').replace(/_/g,'\\_');const {data,error}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin,gender').or('username.ilike.%'+term+'%,display_name.ilike.%'+term+'%').neq('id',me.id).limit(15);box.innerHTML='';if(error){box.innerHTML='<p class="inbox-muted">تعذر البحث حالياً.</p>'}else if(!data?.length){box.innerHTML='<p class="inbox-muted">لم نعثر على مستخدم بهذا الاسم.</p>'}else{for(const p of data){profiles.set(p.id,p);const b=document.createElement('button');b.className='inbox-item';b.type='button';b.innerHTML='<img class="inbox-avatar" src="'+esc(avatar(p))+'" alt=""><span class="inbox-person"><span class="inbox-person-top"><strong>'+(window.LuvoraBadges?window.LuvoraBadges.name(name(p),p):esc(name(p)))+'</strong></span><span class="inbox-preview">@'+esc(p.username||'')+' · بدء محادثة</span></span>';b.onclick=()=>openChat(p.id);box.append(b)}}box.classList.remove('hidden')}
async function init(){const {data,error}=await db.auth.getSession();if(error||!data.session?.user){location.href='index.html';return}me=data.session.user;await load();$('#inboxSearch').addEventListener('input',e=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>search(e.target.value),220)});$('#newChatButton').onclick=()=>{$('#inboxSearch').focus();$('#inboxSearch').scrollIntoView({behavior:'smooth',block:'center'})};db.channel('luvora-inbox-'+me.id).on('postgres_changes',{event:'*',schema:'public',table:'direct_messages'},scheduleLoad).subscribe()}
init();
})();