/* Luvora Stories — 24-hour image/video stories with private media and RLS. */
(()=>{
 'use strict';
 const cfg=window.LUVORA_CONFIG||{},$=s=>document.querySelector(s);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fallback='assets/avatar-default-male.svg';
 let db,user,profile,groups=[],activeGroup=0,activeStory=0,advanceTimer=null,dialog,composeDialog,selectedMusic=null,musicPreview=null,activeStoryAudio=null,storyRefreshTimer=null,storiesLoading=false,storiesReloadQueued=false;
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
    <section class="luv-story-music-picker" aria-label="إضافة موسيقى">
     <div class="luv-story-music-heading"><strong>🎵 أضف موسيقى</strong><button type="button" id="luvStoryMusicClear">إزالة الموسيقى</button></div>
     <div class="luv-story-music-tabs"><button type="button" class="active" data-music-tab="library">مكتبة الأغاني</button><button type="button" data-music-tab="upload">من الهاتف</button></div>
     <div id="luvStoryMusicLibrary" class="luv-story-music-panel"><div class="luv-story-music-search"><input id="luvStoryMusicSearch" type="search" placeholder="ابحث عن أغنية أو فنان..."><button type="button" id="luvStoryMusicSearchBtn">بحث</button></div><div id="luvStoryMusicResults" class="luv-story-music-results"><small>ابحث عن أغنيتك المفضلة.</small></div></div>
     <div id="luvStoryMusicUpload" class="luv-story-music-panel hidden"><label class="luv-story-audio-file">＋ اختر ملفاً صوتياً من هاتفك<input id="luvStoryAudioFile" type="file" accept="audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/ogg,audio/webm,.mp3,.m4a,.aac,.wav,.ogg"></label><small id="luvStoryAudioName">MP3 أو M4A أو AAC أو WAV أو OGG — حتى 20 ميغابايت.</small></div>
     <div id="luvStoryMusicSelected" class="luv-story-music-selected hidden"></div>
     <label class="luv-story-music-start">بداية المقطع: <strong id="luvStoryMusicStartLabel">0 ثانية</strong><input id="luvStoryMusicStart" type="range" min="0" max="15" value="0"></label>
     <small class="luv-story-music-note">سيتم تشغيل 15 ثانية من الأغنية داخل قصتك. معاينات المكتبة مقدمة عبر Apple Music.</small>
    </section>
    <p class="luv-story-compose-note">ستختفي قصتك تلقائياً بعد 24 ساعة.</p>
    <button class="luv-story-submit" id="luvStorySubmit" type="submit">مشاركة القصة</button>
    <p class="luv-story-compose-status" id="luvStoryComposeStatus" role="status"></p>
   </form>`;
  document.body.appendChild(composeDialog);
  $('#luvStoryComposeClose').onclick=()=>composeDialog.close();
  $('#luvStoryFile').onchange=()=>{$('#luvStoryFileName').textContent=$('#luvStoryFile').files[0]?.name||'لم يتم اختيار ملف بعد'};
  $('#luvStoryForm').onsubmit=uploadStory;
  $('#luvStoryMusicSearchBtn').onclick=searchMusic;
  $('#luvStoryMusicSearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();searchMusic()}};
  $('#luvStoryMusicClear').onclick=clearMusic;
  $('#luvStoryAudioFile').onchange=handleMusicUpload;
  $('#luvStoryMusicStart').oninput=e=>{$('#luvStoryMusicStartLabel').textContent=e.target.value+' ثانية'};
  composeDialog.querySelectorAll('[data-music-tab]').forEach(b=>b.onclick=()=>switchMusicTab(b.dataset.musicTab));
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
  dialog.addEventListener('close',()=>{clearTimer();stopStoryAudio();document.querySelector('.luv-story-playing-music')?.remove()});
  return dialog;
 }
 function clearTimer(){if(advanceTimer)clearTimeout(advanceTimer);advanceTimer=null}
 function stopStoryAudio(){if(activeStoryAudio){activeStoryAudio.pause();activeStoryAudio.src='';activeStoryAudio=null}}
 function closeViewer(){clearTimer();stopStoryAudio();if(dialog?.open)dialog.close()}
 function storyGroups(rows,profiles){
  const map=new Map(profiles.map(p=>[p.id,p]));
  const byUser=new Map();
  profiles.forEach(p=>{if(!byUser.has(p.id))byUser.set(p.id,{user:p,stories:[]})});
  rows.forEach(s=>{const p=map.get(s.user_id);if(!p)return;if(!byUser.has(s.user_id))byUser.set(s.user_id,{user:p,stories:[]});byUser.get(s.user_id).stories.push(s)});
  groups=[...byUser.values()].map(g=>({...g,stories:g.stories.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at))}));
  groups.sort((a,b)=>{if(a.user.id===user.id)return -1;if(b.user.id===user.id)return 1;if(!!a.stories.length!==!!b.stories.length)return a.stories.length?-1:1;if(!a.stories.length)return 0;return new Date(b.stories.at(-1).created_at)-new Date(a.stories.at(-1).created_at)});
  const own=groups.find(g=>g.user.id===user.id);
  if(!own)groups.unshift({user:profile||{id:user.id,username:'me'},stories:[]});
 }
 function renderBar(){
  const host=$('#luvStoriesList');if(!host)return;
  host.innerHTML=groups.map((g,i)=>{
   const own=g.user.id===user.id,has=g.stories.length>0;
   return `<button type="button" class="luv-story-chip ${own?'is-own':''} ${has?'has-stories':'no-stories'}" data-story-user-id="${esc(g.user.id)}" data-story-group="${i}" aria-label="${esc(own?'أضف أو شاهد قصتك':('قصة '+displayName(g.user)))}">
    <span class="luv-story-ring"><img src="${esc(avatar(g.user))}" alt="" loading="lazy" data-luvora-user-id="${esc(g.user.id)}">${own&&!has?'<i>＋</i>':''}</span>
    <span class="luv-story-chip-name">${own?'قصتك':(window.LuvoraBadges?window.LuvoraBadges.name(displayName(g.user),g.user):esc(displayName(g.user)))}</span>
   </button>`;
  }).join('');
  host.querySelectorAll('[data-story-group]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.storyGroup);if(groups[i]?.stories.length)openViewer(i,0);else openComposer()});
 }
 async function loadStories(){
  if(storiesLoading){storiesReloadQueued=true;return}
  storiesLoading=true;
  try{
   const host=$('#luvStoriesList');if(!host)return;
   if(!db){host.innerHTML='<p class="luv-story-empty">سجّل الدخول لمشاهدة القصص.</p>';return}
   const {data:{session},error:authError}=await db.auth.getSession();
   const u=session?.user;
   if(authError||!u){host.innerHTML='<button type="button" class="luv-story-login" id="luvStoryLogin">سجّل الدخول لمشاهدة القصص</button>';$('#luvStoryLogin')?.addEventListener('click',()=>$('#accountBtn')?.click());return}
   user=u;
   const {data:feed,error}=await db.rpc('get_story_feed');
   if(error){host.innerHTML='<p class="luv-story-empty">تعذر تحميل القصص حالياً.</p>';console.error('Luvora stories feed failed:',error);return}
   profile=feed?.profile||{id:user.id,username:'me'};
   const rows=Array.isArray(feed?.stories)?feed.stories:[];
   const people=Array.isArray(feed?.people)?feed.people:[];const peopleIds=[...new Set(people.map(p=>p.id).filter(Boolean))];if(peopleIds.length){const {data:verifiedPeople}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').in('id',peopleIds);const fresh=new Map((verifiedPeople||[]).map(p=>[p.id,p]));people.forEach(p=>Object.assign(p,fresh.get(p.id)||{verified:false,is_admin:false}));}
   if(!people.some(p=>p.id===user.id))people.push({...profile,is_admin:false});
   storyGroups(rows,people);renderBar();
  }finally{
   storiesLoading=false;
   if(storiesReloadQueued){storiesReloadQueued=false;scheduleStoriesRefresh()}
  }
 }
 function scheduleStoriesRefresh(){
  clearTimeout(storyRefreshTimer);
  storyRefreshTimer=setTimeout(()=>loadStories().catch(e=>console.error('Luvora stories refresh failed:',e)),500);
 }
 function openComposer(){if(!user){$('#accountBtn')?.click();return}const d=ensureCompose();$('#luvStoryForm').reset();clearMusic();switchMusicTab('library');$('#luvStoryMusicSearch').value='';$('#luvStoryMusicResults').innerHTML='<small>ابحث عن أغنيتك المفضلة.</small>';$('#luvStoryFileName').textContent='لم يتم اختيار ملف بعد';$('#luvStoryComposeStatus').textContent='';d.showModal()}

 function switchMusicTab(tab){
  composeDialog.querySelectorAll('[data-music-tab]').forEach(b=>b.classList.toggle('active',b.dataset.musicTab===tab));
  $('#luvStoryMusicLibrary').classList.toggle('hidden',tab!=='library');$('#luvStoryMusicUpload').classList.toggle('hidden',tab!=='upload');
 }
 function stopMusicPreview(){if(musicPreview){musicPreview.pause();musicPreview.src='';musicPreview=null}}
 function clearMusic(){stopMusicPreview();selectedMusic=null;$('#luvStoryMusicSelected').classList.add('hidden');$('#luvStoryMusicSelected').innerHTML='';$('#luvStoryAudioFile').value='';$('#luvStoryAudioName').textContent='MP3 أو M4A أو AAC أو WAV أو OGG — حتى 20 ميغابايت.';$('#luvStoryMusicStart').value=0;$('#luvStoryMusicStart').max=15;$('#luvStoryMusicStartLabel').textContent='0 ثانية'}
 function selectMusic(track){
  stopMusicPreview();selectedMusic=track;$('#luvStoryMusicSelected').classList.remove('hidden');
  $('#luvStoryMusicSelected').innerHTML=(track.artworkUrl?'<img src="'+esc(track.artworkUrl)+'" alt="">':'<span>♫</span>')+'<span><b>'+esc(track.title)+'</b><small>'+esc(track.artist)+'</small></span><button type="button" aria-label="معاينة">▶</button>';
  const start=$('#luvStoryMusicStart');start.max=track.file?Math.max(0,Math.floor((track.duration||15)-15)):15;start.value=0;$('#luvStoryMusicStartLabel').textContent='0 ثانية';
  $('#luvStoryMusicSelected button').onclick=()=>{stopMusicPreview();const url=track.file?URL.createObjectURL(track.file):track.previewUrl;musicPreview=new Audio(url);musicPreview.play().catch(()=>toast('تعذر تشغيل المعاينة الآن.'));setTimeout(()=>musicPreview?.pause(),15000)};
 }
 async function searchMusic(){
  const q=$('#luvStoryMusicSearch').value.trim(),host=$('#luvStoryMusicResults'),btn=$('#luvStoryMusicSearchBtn');if(!q){host.innerHTML='<small>اكتب اسم الأغنية أو الفنان أولاً.</small>';return}
  btn.disabled=true;host.innerHTML='<small>جارٍ البحث في مكتبة الأغاني...</small>';
  try{
   const {data,error}=await db.functions.invoke('story-music-search',{body:{term:q}});
   if(error)throw error;
   const tracks=(data?.results||[]).filter(t=>t.previewUrl);
   if(!tracks.length){host.innerHTML='<small>لم نعثر على معاينات متاحة لهذا البحث. جرّب اسم فنان أو أغنية آخر.</small>';return}
   host.innerHTML=tracks.map((t,i)=>'<button type="button" class="luv-story-track" data-track-index="'+i+'"><img src="'+esc((t.artworkUrl100||'').replace('100x100','120x120'))+'" alt=""><span><b>'+esc(t.trackName)+'</b><small>'+esc(t.artistName)+'</small></span><i>＋</i></button>').join('');
   host.querySelectorAll('[data-track-index]').forEach(b=>b.onclick=()=>{const t=tracks[Number(b.dataset.trackIndex)];selectMusic({source:'apple',title:t.trackName,artist:t.artistName,artworkUrl:t.artworkUrl100,previewUrl:t.previewUrl,start:0});toast('تم اختيار الأغنية 🎵')});
  }catch(err){console.error('Music search failed:',err);host.innerHTML='<small>تعذر الاتصال بمكتبة الموسيقى. تحقق من اتصالك بالإنترنت وحاول مجدداً.</small>'}finally{btn.disabled=false}
 }
 function handleMusicUpload(){
  const file=$('#luvStoryAudioFile').files[0];if(!file)return;if(file.size>20*1024*1024){$('#luvStoryAudioName').textContent='حجم الملف أكبر من 20 ميغابايت.';return}
  const url=URL.createObjectURL(file),audio=new Audio(url);audio.onloadedmetadata=()=>{const duration=Number.isFinite(audio.duration)?audio.duration:15;selectMusic({source:'upload',file,title:file.name.replace(/\.[^.]+$/,''),artist:'من هاتفك',duration});$('#luvStoryAudioName').textContent=file.name+' · '+Math.floor(duration)+' ثانية';URL.revokeObjectURL(url)};audio.onerror=()=>{$('#luvStoryAudioName').textContent='تعذر قراءة هذا الملف الصوتي.';URL.revokeObjectURL(url)}
 }
 async function uploadStory(e){
  e.preventDefault();const file=$('#luvStoryFile').files[0],caption=$('#luvStoryCaption').value.trim(),button=$('#luvStorySubmit'),status=$('#luvStoryComposeStatus');
  if(!file)return;
  const mime=detectedMime(file),isImage=mime.startsWith('image/'),isVideo=mime.startsWith('video/');
  if(!isImage&&!isVideo){status.textContent='اختر صورة أو فيديو بصيغة مدعومة.';return}
  if(file.size>50*1024*1024){status.textContent='حجم الملف يجب ألا يتجاوز 50 ميغابايت.';return}
  if(selectedMusic?.file&&selectedMusic.file.size>20*1024*1024){status.textContent='حجم الأغنية يجب ألا يتجاوز 20 ميغابايت.';return}
  button.disabled=true;status.textContent='جارٍ رفع القصة...';let path=null,musicPath=null;
  try{
   const uploadFile=isImage?await window.LuvoraImageOptimizer.compress(file,{maxBytes:2*1024*1024,maxDimension:2560}):file;
   const id=crypto.randomUUID();path=user.id+'/'+id+'.'+extOf(uploadFile);
   const {error:uploadError}=await db.storage.from('luvora-stories').upload(path,uploadFile,{contentType:uploadFile.type||mime,upsert:false});
   if(uploadError)throw uploadError;
   let musicData={};
   if(selectedMusic?.file){
    const audio=selectedMusic.file;musicPath=user.id+'/'+crypto.randomUUID()+'.'+extOf(audio);
    const {error:audioError}=await db.storage.from('luvora-stories').upload(musicPath,audio,{contentType:audio.type||'audio/mp4',upsert:false});
    if(audioError)throw audioError;
    musicData={music_source:'upload',music_path:musicPath,music_title:selectedMusic.title||audio.name.replace(/\.[^.]+$/,''),music_artist:selectedMusic.artist||'موسيقى مرفوعة',music_start_seconds:Number($('#luvStoryMusicStart').value)||0};
   }else if(selectedMusic?.previewUrl){
    musicData={music_source:'apple',music_preview_url:selectedMusic.previewUrl,music_title:selectedMusic.title,music_artist:selectedMusic.artist,music_artwork_url:selectedMusic.artworkUrl||null,music_start_seconds:Number($('#luvStoryMusicStart').value)||0};
   }
   const {error:insertError}=await db.from('stories').insert({id,user_id:user.id,media_path:path,media_type:isVideo?'video':'image',caption,...musicData,expires_at:new Date(Date.now()+24*60*60*1000).toISOString()});
   if(insertError)throw insertError;
   composeDialog.close();clearMusic();toast('تمت مشاركة قصتك بنجاح ✦');await loadStories();
  }catch(err){console.error('Story upload failed:',err);if(path)await db.storage.from('luvora-stories').remove([path]);if(musicPath)await db.storage.from('luvora-stories').remove([musicPath]);status.textContent='تعذر نشر القصة: '+(err.message||'حاول مجدداً')}
  finally{button.disabled=false}
 }
 async function openViewer(groupIndex,storyIndex){
  activeGroup=groupIndex;activeStory=storyIndex;ensureViewer().showModal();await showCurrentStory();
 }
 async function showCurrentStory(){
  clearTimer();const group=groups[activeGroup];if(!group)return closeViewer();
  if(activeStory>=group.stories.length){if(activeGroup<groups.length-1){activeGroup++;activeStory=0;return showCurrentStory()}return closeViewer()}
  if(activeStory<0){if(activeGroup>0){activeGroup--;activeStory=groups[activeGroup].stories.length-1;return showCurrentStory()}activeStory=0}
  stopStoryAudio();document.querySelector('.luv-story-playing-music')?.remove();const s=group.stories[activeStory],p=group.user,media=$('#luvStoryMedia'),isOwn=p.id===user.id;
  $('#luvStoryViewerUser').innerHTML=(window.LuvoraUserAvatar?.markup(p,'<img src="'+esc(avatar(p))+'" alt="">','story-viewer-avatar')||'<img src="'+esc(avatar(p))+'" alt="">')+'<span><b>'+(window.LuvoraBadges?window.LuvoraBadges.name(displayName(p),p):esc(displayName(p)))+'</b><small>@'+esc(p.username||'member')+'</small></span>';
  $('#luvStoryViewerCaption').textContent=s.caption||'';
  $('#luvStoryProgress').innerHTML=group.stories.map((_,i)=>'<span class="'+(i<activeStory?'done':i===activeStory?'current':'')+'"><i></i></span>').join('');
  $('#luvStoryOwnerMeta').textContent=isOwn?'قصتك · 24 ساعة':new Date(s.created_at).toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'});
  $('#luvStoryHeart').hidden=isOwn;
  media.innerHTML='<div class="luv-story-loading">جارٍ تحميل القصة...</div>';
  const {data,error}=await db.storage.from('luvora-stories').createSignedUrl(s.media_path,3600);
  if(error||!data?.signedUrl){media.innerHTML='<div class="luv-story-loading">تعذر عرض هذه القصة.</div>';console.warn('Story media access failed:',error);return}
  media.innerHTML=s.media_type==='video'?'<video src="'+esc(data.signedUrl)+'" autoplay playsinline controls '+(s.music_source?'muted':'')+'></video>':'<img src="'+esc(data.signedUrl)+'" alt="قصة">';
  if(s.music_source){
   let audioUrl=s.music_preview_url||'';
   if(s.music_source==='upload'&&s.music_path){const signed=await db.storage.from('luvora-stories').createSignedUrl(s.music_path,3600);audioUrl=signed.data?.signedUrl||''}
   if(audioUrl){
    const music=document.createElement('div');music.className='luv-story-playing-music';
    music.innerHTML=(s.music_artwork_url?'<img src="'+esc(s.music_artwork_url)+'" alt="">':'<span class="luv-story-music-disc">♫</span>')+'<span><b>'+esc(s.music_title||'موسيقى القصة')+'</b><small>'+esc(s.music_artist||'')+'</small></span><button type="button" aria-label="تشغيل الموسيقى">▶</button>';
    $('#luvStoryStage').appendChild(music);
    const audio=new Audio(audioUrl);activeStoryAudio=audio;audio.preload='auto';
    const start=Math.max(0,Number(s.music_start_seconds)||0);
    const playMusic=()=>{audio.currentTime=start;audio.play().then(()=>{music.querySelector('button').textContent='Ⅱ'}).catch(()=>{music.querySelector('button').textContent='▶'})};
    music.querySelector('button').onclick=()=>{if(audio.paused)playMusic();else{audio.pause();music.querySelector('button').textContent='▶'}};
    audio.addEventListener('timeupdate',()=>{if(audio.currentTime>=start+15){audio.pause();music.querySelector('button').textContent='▶'}});
    audio.addEventListener('loadedmetadata',playMusic,{once:true});
    audio.addEventListener('error',()=>{music.querySelector('small').textContent='تعذر تحميل الموسيقى'});
   }
  }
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
 function move(delta){clearTimer();stopStoryAudio();activeStory+=delta;showCurrentStory()}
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
  const channel=db.channel('luvora-stories-feed').on('postgres_changes',{event:'*',schema:'public',table:'stories'},scheduleStoriesRefresh).subscribe();
 }
 init().catch(e=>{console.error('Luvora stories initialization failed:',e);const host=$('#luvStoriesList');if(host)host.innerHTML='<p class="luv-story-empty">حدث خطأ أثناء تحميل القصص.</p>'});
})();
