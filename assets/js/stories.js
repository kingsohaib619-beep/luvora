/* Luvora Stories — 24-hour image/video stories with private media and RLS. */
(()=>{
 'use strict';
 const cfg=window.LUVORA_CONFIG||{},$=s=>document.querySelector(s);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fallback='assets/avatar-default-male.svg';
 let db,user,profile,groups=[],activeGroup=0,activeStory=0,advanceTimer=null,dialog,composeDialog;
 const toast=m=>{const n=$('#toast');if(n){n.textContent=m;n.classList.add('show');clearTimeout(n._luvStoryTimer);n._luvStoryTimer=setTimeout(()=>n.classList.remove('show'),2800)}};
 const avatar=p=>p?.avatar_url||fallback;
 const displayName=p=>p?.display_name||p?.username||'عضو Luvora';
 const extOf=f=>(f.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
 const detectedMime=f=>f.type||({mov:'video/quicktime',qt:'video/quicktime',mp4:'video/mp4',m4v:'video/x-m4v',webm:'video/webm'}[extOf(f)]||'');
 function ensureCompose(){
  if(composeDialog)return composeDialog;
  composeDialog=document.createElement('dialog');composeDialog.className='luv-story-compose';composeDialog.innerHTML=`
   <form id="luvStoryForm">
    <div class="luv-story-compose-head"><div><span class="eyebrow">YOUR MOMENT</span><h3>أضف قصة جديدة</h3></div><button type="button" class="ghost" id="luvStoryComposeClose" aria-label="إغلاق">×</button></div>
    <label class="luv-story-file-label"><span>＋ اختر صورة أو فيديو</span><input id="luvStoryFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,video/x-m4v" required></label>
    <p class="luv-story-file-name" id="luvStoryFileName">لم يتم اختيار ملف بعد</p>
    <label class="luv-story-caption-label">أضف تعليقاً (اختياري)<textarea id="luvStoryCaption" maxlength="240" rows="3" placeholder="اكتب شيئاً عن لحظتك..."></textarea></label>
    <p class="luv-story-compose-note">ستختفي قصتك تلقائياً بعد 24 ساعة.</p>
    <button class="luv-story-submit" id="luvStorySubmit" type="submit">مشاركة القصة</button>
    <p class="luv-story-compose-status" id="luvStoryComposeStatus" role="status"></p>
   </form>`;
  document.body.appendChild(composeDialog);
  $('#luvStoryComposeClose').onclick=()=>composeDialog.close();
  $('#luvStoryFile').onchange=()=>{$('#luvStoryFileName').textContent=$('#luvStoryFile').files[0]?.name||'لم يتم اختيار ملف بعد'};
  $('#luvStoryForm').onsubmit=uploadStory;
  return composeDialog;
 }
 function ensureViewer(){
  if(dialog)return dialog;
  dialog=document.createElement('dialog');dialog.className='luv-story-viewer';dialog.innerHTML=`
   <div class="luv-story-viewer-shell">
    <div class="luv-story-progress" id="luvStoryProgress"></div>
    <header class="luv-story-viewer-head"><div class="luv-story-viewer-user" id="luvStoryViewerUser"></div><button type="button" class="luv-story-close" id="luvStoryClose" aria-label="إغلاق">×</button></header>
    <div class="luv-story-stage" id="luvStoryStage"><button class="luv-story-prev" id="luvStoryPrev" aria-label="القصة السابقة"></button><button class="luv-story-next" id="luvStoryNext" aria-label="القصة التالية"></button><div class="luv-story-media" id="luvStoryMedia"></div><div class="luv-story-caption" id="luvStoryViewerCaption"></div></div>
    <footer class="luv-story-viewer-foot"><div id="luvStoryOwnerMeta"></div><button type="button" id="luvStoryHeart" class="luv-story-heart" aria-label="تفاعل بالقلب">♡</button></footer>
   </div>`;
  document.body.appendChild(dialog);
  $('#luvStoryClose').onclick=closeViewer;
  $('#luvStoryPrev').onclick=()=>move(-1);
  $('#luvStoryNext').onclick=()=>move(1);
  $('#luvStoryHeart').onclick=react;
  dialog.addEventListener('click',e=>{if(e.target===dialog)closeViewer()});
  dialog.addEventListener('close',clearTimer);
  return dialog;
 }
 function clearTimer(){if(advanceTimer)clearTimeout(advanceTimer);advanceTimer=null}
 function closeViewer(){clearTimer();if(dialog?.open)dialog.close()}
 function storyGroups(rows,profiles){
  const map=new Map(profiles.map(p=>[p.id,p]));
  const byUser=new Map();
  rows.forEach(s=>{const p=map.get(s.user_id);if(!p)return;if(!byUser.has(s.user_id))byUser.set(s.user_id,{user:p,stories:[]});byUser.get(s.user_id).stories.push(s)});
  groups=[...byUser.values()].map(g=>({...g,stories:g.stories.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at))}));
  groups.sort((a,b)=>{if(a.user.id===user.id)return -1;if(b.user.id===user.id)return 1;return new Date(b.stories.at(-1).created_at)-new Date(a.stories.at(-1).created_at)});
  const own=groups.find(g=>g.user.id===user.id);
  if(!own)groups.unshift({user:profile||{id:user.id,username:'me'},stories:[]});
 }
 function renderBar(){
  const host=$('#luvStoriesList');if(!host)return;
  host.innerHTML=groups.map((g,i)=>{
   const own=g.user.id===user.id,has=g.stories.length>0;
   return `<button type="button" class="luv-story-chip ${own?'is-own':''} ${has?'has-stories':'no-stories'}" data-story-group="${i}" aria-label="${esc(own?'أضف أو شاهد قصتك':('قصة '+displayName(g.user)))}">
    <span class="luv-story-ring"><img src="${esc(avatar(g.user))}" alt="" loading="lazy">${own&&!has?'<i>＋</i>':''}</span>
    <span class="luv-story-chip-name">${own?'قصتك':esc(displayName(g.user))}</span>
   </button>`;
  }).join('');
  host.querySelectorAll('[data-story-group]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.storyGroup);if(groups[i]?.stories.length)openViewer(i,0);else openComposer()});
 }
 async function loadStories(){
  const host=$('#luvStoriesList');if(!host)return;
  if(!db){host.innerHTML='<p class="luv-story-empty">سجّل الدخول لمشاهدة القصص.</p>';return}
  const {data:{user:u},error:authError}=await db.auth.getUser();
  if(authError||!u){host.innerHTML='<button type="button" class="luv-story-login" id="luvStoryLogin">سجّل الدخول لمشاهدة القصص</button>';$('#luvStoryLogin')?.addEventListener('click',()=>$('#accountBtn')?.click());return}
  user=u;
  const [{data:own},{data:stories,error}] = await Promise.all([
   db.from('profiles').select('id,username,display_name,avatar_url,gender,verified,is_private').eq('id',user.id).maybeSingle(),
   db.from('stories').select('id,user_id,media_path,media_type,caption,created_at,expires_at').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:true})
  ]);
  profile=own||{id:user.id,username:'me'};
  if(error){host.innerHTML='<p class="luv-story-empty">تعذر تحميل القصص حالياً.</p>';console.error('Luvora stories load failed:',error);return}
  const rows=Array.isArray(stories)?stories:[];
  const ids=[...new Set([user.id,...rows.map(s=>s.user_id)])];
  let people=[];
  if(ids.length){const {data,error:profileError}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin,is_private').in('id',ids);if(!profileError)people=Array.isArray(data)?data:[]}
  if(!people.some(p=>p.id===user.id))people.push({...profile,...{is_admin:false}});
  storyGroups(rows,people);renderBar();
 }
 function openComposer(){if(!user){$('#accountBtn')?.click();return}const d=ensureCompose();$('#luvStoryForm').reset();$('#luvStoryFileName').textContent='لم يتم اختيار ملف بعد';$('#luvStoryComposeStatus').textContent='';d.showModal()}
 async function uploadStory(e){
  e.preventDefault();const file=$('#luvStoryFile').files[0],caption=$('#luvStoryCaption').value.trim(),button=$('#luvStorySubmit'),status=$('#luvStoryComposeStatus');
  if(!file)return;
  const mime=detectedMime(file),isImage=mime.startsWith('image/'),isVideo=mime.startsWith('video/');
  if(!isImage&&!isVideo){status.textContent='اختر صورة أو فيديو بصيغة مدعومة.';return}
  if(file.size>50*1024*1024){status.textContent='حجم الملف يجب ألا يتجاوز 50 ميغابايت.';return}
  button.disabled=true;status.textContent='جارٍ رفع القصة...';
  try{
   const uploadFile=isImage?await window.LuvoraImageOptimizer.compress(file,{maxBytes:2*1024*1024,maxDimension:2560}):file;
   const id=crypto.randomUUID(),path=user.id+'/'+id+'.'+extOf(uploadFile);
   const {error:uploadError}=await db.storage.from('luvora-stories').upload(path,uploadFile,{contentType:uploadFile.type||mime,upsert:false});
   if(uploadError)throw uploadError;
   const {error:insertError}=await db.from('stories').insert({id,user_id:user.id,media_path:path,media_type:isVideo?'video':'image',caption,expires_at:new Date(Date.now()+24*60*60*1000).toISOString()});
   if(insertError){await db.storage.from('luvora-stories').remove([path]);throw insertError}
   composeDialog.close();toast('تمت مشاركة قصتك بنجاح ✦');await loadStories();
  }catch(err){console.error('Story upload failed:',err);status.textContent='تعذر نشر القصة: '+(err.message||'حاول مجدداً')}
  finally{button.disabled=false}
 }
 async function openViewer(groupIndex,storyIndex){
  activeGroup=groupIndex;activeStory=storyIndex;ensureViewer().showModal();await showCurrentStory();
 }
 async function showCurrentStory(){
  clearTimer();const group=groups[activeGroup];if(!group)return closeViewer();
  if(activeStory>=group.stories.length){if(activeGroup<groups.length-1){activeGroup++;activeStory=0;return showCurrentStory()}return closeViewer()}
  if(activeStory<0){if(activeGroup>0){activeGroup--;activeStory=groups[activeGroup].stories.length-1;return showCurrentStory()}activeStory=0}
  const s=group.stories[activeStory],p=group.user,media=$('#luvStoryMedia'),isOwn=p.id===user.id;
  $('#luvStoryViewerUser').innerHTML='<img src="'+esc(avatar(p))+'" alt=""><span><b>'+esc(displayName(p))+'</b><small>@'+esc(p.username||'member')+'</small></span>'+(p.is_admin?'<i class="luv-story-verified is-admin" title="المدير">✓</i>':(p.verified?'<i class="luv-story-verified">✓</i>':''));
  $('#luvStoryViewerCaption').textContent=s.caption||'';
  $('#luvStoryProgress').innerHTML=group.stories.map((_,i)=>'<span class="'+(i<activeStory?'done':i===activeStory?'current':'')+'"><i></i></span>').join('');
  $('#luvStoryOwnerMeta').textContent=isOwn?'قصتك · 24 ساعة':new Date(s.created_at).toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'});
  $('#luvStoryHeart').hidden=isOwn;
  media.innerHTML='<div class="luv-story-loading">جارٍ تحميل القصة...</div>';
  const {data,error}=await db.storage.from('luvora-stories').createSignedUrl(s.media_path,3600);
  if(error||!data?.signedUrl){media.innerHTML='<div class="luv-story-loading">تعذر عرض هذه القصة.</div>';console.warn('Story media access failed:',error);return}
  media.innerHTML=s.media_type==='video'?'<video src="'+esc(data.signedUrl)+'" autoplay playsinline controls></video>':'<img src="'+esc(data.signedUrl)+'" alt="قصة">';
  if(!isOwn){
   await db.from('story_views').upsert({story_id:s.id,viewer_id:user.id},{onConflict:'story_id,viewer_id',ignoreDuplicates:true});
  }else{
   const {count}=await db.from('story_views').select('*',{count:'exact',head:true}).eq('story_id',s.id);
   $('#luvStoryOwnerMeta').textContent='مشاهدات القصة: '+(count||0);
  }
  const duration=s.media_type==='video'?12000:7000;
  const current=$('#luvStoryProgress span.current i');if(current){current.style.animationDuration=duration+'ms';requestAnimationFrame(()=>current.classList.add('run'))}
  const video=media.querySelector('video');
  if(video){video.onended=()=>move(1);advanceTimer=setTimeout(()=>move(1),Math.max(duration,video.duration*1000||duration))}
  else advanceTimer=setTimeout(()=>move(1),duration);
 }
 function move(delta){clearTimer();activeStory+=delta;showCurrentStory()}
 async function react(){
  const s=groups[activeGroup]?.stories[activeStory];if(!s)return;
  const b=$('#luvStoryHeart');b.disabled=true;
  const {error}=await db.from('story_reactions').insert({story_id:s.id,user_id:user.id,emoji:'❤️'});
  if(error&&error.code!=='23505')toast('تعذر إرسال التفاعل.');
  else{b.classList.add('sent');b.textContent='♥';toast('أرسلت قلباً لصاحب القصة ❤️')}
  b.disabled=false;
 }
 async function init(){
  const root=$('#luvStories');if(!root)return;
  if(!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||!window.supabase){root.classList.add('is-unavailable');return}
  db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
  $('#luvStoryAdd').onclick=openComposer;
  await loadStories();
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimer()});
  const channel=db.channel('luvora-stories-feed').on('postgres_changes',{event:'*',schema:'public',table:'stories'},()=>loadStories()).subscribe();
 }
 init().catch(e=>{console.error('Luvora stories initialization failed:',e);const host=$('#luvStoriesList');if(host)host.innerHTML='<p class="luv-story-empty">حدث خطأ أثناء تحميل القصص.</p>'});
})();
