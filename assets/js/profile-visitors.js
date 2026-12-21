(()=>{'use strict';
 const cfg=window.LUVORA_CONFIG||{};
 let db=null;
 const getDb=()=>{if(!db&&window.supabase&&cfg.SUPABASE_URL&&cfg.SUPABASE_ANON_KEY)db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);return db;};
 const $=s=>document.querySelector(s);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const english=()=>{try{return localStorage.getItem('luvora-language')==='en'}catch{return false}};
 const ago=value=>{
  const ms=Date.now()-new Date(value).getTime(),mins=Math.max(0,Math.floor(ms/60000));
  if(english()){if(mins<1)return 'Just now';if(mins<60)return mins+'m ago';const h=Math.floor(mins/60);if(h<24)return h+'h ago';return Math.floor(h/24)+'d ago'}
  if(mins<1)return 'الآن';if(mins<60)return 'منذ '+mins+' دقيقة';const h=Math.floor(mins/60);if(h<24)return 'منذ '+h+' ساعة';return 'منذ '+Math.floor(h/24)+' يوم';
 };
 const initials=p=>(p.display_name||p.username||'L').trim().slice(0,1).toUpperCase();
 function addPanel(anchor){
  if($('#profileVisitorsPanel'))return $('#profileVisitorsPanel');
  const panel=document.createElement('section');panel.id='profileVisitorsPanel';panel.className='profile-visitors-panel profile-card';
  panel.innerHTML='<div class="profile-visitors-head"><div><span class="eyebrow">YOUR PROFILE ACTIVITY</span><h2 data-visitors-title>زوار ملفي الشخصي</h2><p data-visitors-subtitle>الأشخاص الذين زاروا ملفك مؤخراً</p></div><span class="profile-visitors-eye" aria-hidden="true">◉</span></div><div class="profile-visitors-stats"><div><strong id="profileVisitorsTotal">0</strong><span data-visitors-total>إجمالي الزوار</span></div><div><strong id="profileVisitorsNew">0</strong><span data-visitors-new>آخر 7 أيام</span></div></div><div id="profileVisitorsList" class="profile-visitors-list"><p class="profile-visitors-empty">جارٍ تحميل الزوار...</p></div><p id="profileVisitorsStatus" class="profile-visitors-status" role="status"></p>';
  (anchor||$('#profileCard'))?.after(panel);return panel;
 }
 function translate(panel){
  if(!english())return;
  panel.querySelector('[data-visitors-title]').textContent='Profile visitors';
  panel.querySelector('[data-visitors-subtitle]').textContent='People who recently visited your profile';
  panel.querySelector('[data-visitors-total]').textContent='Total visitors';
  panel.querySelector('[data-visitors-new]').textContent='Last 7 days';
 }
 async function init(){
  getDb();
  // Bind immediately: do not wait for Supabase auth before making the Settings row responsive.
  if(location.pathname.endsWith('/profile.html')||location.pathname==='profile.html'){
   if(!getDb())return;
   const {data:{user},error:authError}=await db.auth.getUser();
   if(authError||!user)return;
   const username=new URLSearchParams(location.search).get('username');
   if(!username)return;
   const {data:target,error}=await db.from('public_profiles').select('id').ilike('username',username).maybeSingle();
   if(error||!target?.id||target.id===user.id)return;
   const {error:visitError}=await db.rpc('record_profile_visit',{p_profile_id:target.id});
   if(visitError)console.warn('Profile visit could not be recorded:',visitError.message);
   return;
  }
  const settings=$('#luvMenuVisitorsLink');
  if(!settings)return;
  let panel=null,loaded=false,opening=false;
  settings.setAttribute('aria-expanded','false');
  settings.addEventListener('click',async e=>{
   e.preventDefault();e.stopPropagation();
   if(!panel){
    panel=addPanel(settings);
    panel.classList.add('settings-visitors-panel');
    panel.hidden=false;
    panel.style.display='none';
    panel.style.marginTop='8px';
    translate(panel);
   }
   const show=panel.style.display==='none';
   panel.style.display=show?'block':'none';
   settings.setAttribute('aria-expanded',show?'true':'false');
   if(show&&!loaded&&!opening){
    opening=true;
    panel.querySelector('#profileVisitorsList').innerHTML='<p class="profile-visitors-empty">جارٍ تحميل الزوار...</p>';
    if(!getDb()){panel.querySelector('#profileVisitorsList').innerHTML='<p class="profile-visitors-empty">تعذر الاتصال بالخدمة. أعد تحميل الصفحة.</p>';opening=false;return;}
    const {data:{user},error:authError}=await db.auth.getUser();
    if(authError||!user){
     panel.querySelector('#profileVisitorsList').innerHTML='<p class="profile-visitors-empty">يرجى تسجيل الدخول لعرض زوارك.</p>';
    }else{
     loaded=true;
     await loadVisitors(panel);
    }
    opening=false;
   }
  });
 }
 async function loadVisitors(panel){
  const list=panel.querySelector('#profileVisitorsList'),status=panel.querySelector('#profileVisitorsStatus');
  const {data,error}=await getDb().rpc('get_profile_visitors',{p_limit:100});
  if(error){list.innerHTML='<p class="profile-visitors-empty">'+(english()?'Could not load visitors.':'تعذر تحميل الزوار حالياً.')+'</p>';status.textContent=error.message;return}
  const visitors=Array.isArray(data)?data:[];
  const recent=visitors.filter(v=>Date.now()-new Date(v.visited_at).getTime()<=7*86400000).length;
  panel.querySelector('#profileVisitorsTotal').textContent=String(visitors.length);
  panel.querySelector('#profileVisitorsNew').textContent=String(recent);
  if(!visitors.length){list.innerHTML='<p class="profile-visitors-empty">'+(english()?'No profile visitors yet. When someone visits your profile, they will appear here.':'لا يوجد زوار حتى الآن. عندما يزورك أحد ستظهر معلوماته هنا.')+'</p>';return}
  const visitorIds=visitors.map(v=>v.id).filter(Boolean);if(visitorIds.length){const {data:verifiedVisitors}=await getDb().from('public_profiles').select('id,username,display_name,verified,is_admin').in('id',visitorIds);const fresh=new Map((verifiedVisitors||[]).map(p=>[p.id,p]));visitors=visitors.map(v=>({...v,...(fresh.get(v.id)||{verified:false,is_admin:false})}));}
  list.innerHTML=visitors.map(v=>{
   const name=v.display_name||v.username||'Luvora member',handle=esc(v.username||'');
   const avatar=window.LuvoraUserAvatar?.markup(v,v.avatar_url?'<img src="'+esc(v.avatar_url)+'" alt="" loading="lazy">':'<span>'+esc(initials(v))+'</span>','profile-visitor-avatar-button')||(v.avatar_url?'<img src="'+esc(v.avatar_url)+'" alt="" loading="lazy">':'<span>'+esc(initials(v))+'</span>');
   const badge=window.LuvoraBadges?.badge(v)||'';
   return '<a class="profile-visitor-row" href="profile.html?username='+encodeURIComponent(v.username||'')+'"><span class="profile-visitor-avatar">'+avatar+'</span><span class="profile-visitor-info"><strong>'+(window.LuvoraBadges?window.LuvoraBadges.name(name,v):esc(name))+'</strong><small>@'+handle+'</small></span><time>'+esc(ago(v.visited_at))+'</time><span class="profile-visitor-arrow">‹</span></a>';
  }).join('');
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>init().catch(e=>console.warn('Profile visitors unavailable:',e)));
 else init().catch(e=>console.warn('Profile visitors unavailable:',e));
})();