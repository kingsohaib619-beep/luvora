(()=>{
const $=s=>document.querySelector(s);

function setProfileNameDirection(nameElement,groupElement){
 if(!nameElement||!groupElement)return;
 const name=(nameElement.textContent||'').trim();
 const hasArabic=/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(name);
 const hasLatin=/[A-Za-z]/.test(name);
 const direction=hasArabic?'rtl':hasLatin?'ltr':'auto';
 groupElement.setAttribute('dir',direction);
 nameElement.setAttribute('dir',direction);
}

function renderProfileVerifiedBadge(element,profile){
 if(!element)return;
 const isAdmin=profile?.role==='admin'||profile?.isAdmin===true||profile?.is_admin===true;
 const isVerified=profile?.isVerified===true||profile?.verified===true;
 const visible=isAdmin||isVerified;
 element.hidden=!visible;
 element.classList.toggle('is-admin',isAdmin);
 if(!visible){element.replaceChildren();element.removeAttribute('title');element.removeAttribute('aria-label');return}
 const label=isAdmin?'مدير Luvora':'حساب موثّق';
 element.title=label;element.setAttribute('aria-label',label);
 element.innerHTML=isAdmin
  ?'<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="9" fill="#d4a017"/><path d="m5.6 10.2 2.8 2.7 6-6" fill="none" stroke="#382300" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  :'<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="9" fill="#3b82f6"/><path d="m5.6 10.2 2.8 2.7 6-6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}


function profileShareUrl(username){return location.origin+location.pathname+'?username='+encodeURIComponent(username)}
async function shareProfile(username){
 const url=profileShareUrl(username),title='Luvora · @'+username;
 try{
  if(navigator.share){await navigator.share({title,text:'تابع ملفي الشخصي على Luvora',url});return}
  if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);window.luvoraToast('تم نسخ رابط الملف الشخصي.')}
  else{const input=document.createElement('textarea');input.value=url;input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();const ok=document.execCommand('copy');input.remove();if(!ok)throw Error('تعذر نسخ الرابط.');window.luvoraToast('تم نسخ رابط الملف الشخصي.')}
 }catch(e){if(e?.name!=='AbortError')window.luvoraToast(e?.message||'تعذرت مشاركة الملف الشخصي.')}
}
function reportProfile(db,username){
 let dlg=document.querySelector('#luvProfileReportDialog');
 if(!dlg){
  dlg=document.createElement('dialog');dlg.id='luvProfileReportDialog';dlg.className='luv-profile-dialog';
  dlg.innerHTML='<form id="luvProfileReportForm"><button type="button" class="luv-profile-dialog-close" aria-label="إغلاق">×</button><h3>الإبلاغ عن الحساب</h3><p>اختر سبب الإبلاغ. ستتم مراجعة البلاغ بسرية.</p><label>سبب الإبلاغ<select name="reason" required><option value="">اختر السبب</option><option value="spam">محتوى مزعج أو رسائل غير مرغوبة</option><option value="harassment">مضايقة أو تنمّر</option><option value="inappropriate">محتوى غير لائق</option><option value="fake">انتحال شخصية أو حساب مزيف</option><option value="other">سبب آخر</option></select></label><label>تفاصيل إضافية (اختياري)<textarea name="details" rows="3" maxlength="1000" placeholder="أخبرنا بالمزيد إن رغبت..."></textarea></label><p class="luv-report-status" role="status"></p><button class="luv-profile-primary" type="submit">إرسال البلاغ</button></form>';
  document.body.append(dlg);dlg.querySelector('.luv-profile-dialog-close').onclick=()=>dlg.close();
  dlg.querySelector('form').onsubmit=async e=>{
   e.preventDefault();const form=e.currentTarget,submit=form.querySelector('[type=submit]'),status=form.querySelector('.luv-report-status');submit.disabled=true;status.textContent='جارٍ إرسال البلاغ...';
   const {error}=await db.rpc('report_profile',{target_username:dlg.dataset.username,report_reason:form.elements.reason.value,report_details:form.elements.details.value.trim()});
   if(error){status.textContent='تعذر إرسال البلاغ: '+error.message;submit.disabled=false;return}
   dlg.close();form.reset();window.luvoraToast('شكراً لك. تم استلام بلاغك وسنراجعه.');submit.disabled=false;
  };
 }
 dlg.dataset.username=username;dlg.querySelector('.luv-report-status').textContent='';dlg.showModal();
}
function addProfileCoverChangeButton(isOwn){
 const cover=document.querySelector(isOwn?'#profileCover':'#publicCover');
 const coverField=document.querySelector('#profileCoverFile')?.closest('label');
 cover?.querySelector('.profile-cover-change')?.remove();
 coverField?.querySelector('.profile-cover-change')?.remove();
 if(!isOwn||!coverField)return;
 const button=document.createElement('button');button.type='button';button.className='profile-cover-change profile-cover-change-in-form';button.setAttribute('aria-label','تغيير صورة الغلاف');
 button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h-4L8 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/></svg><span>تغيير الغلاف</span>';
 button.addEventListener('click',()=>document.querySelector('#profileCoverFile')?.click());
 coverField.append(button);
}
function makeProfileAction(label,className,onClick){
 const b=document.createElement('button');b.type='button';b.className='luv-profile-action '+(className||'');b.textContent=label;b.addEventListener('click',onClick);return b;
}
function makeProfileMoreMenu(username,{isSelf=false,onShare,onCustomize,onReport,onBlock,onUnblock}={}){
 const wrap=document.createElement('div');wrap.className='luv-profile-more';
 const trigger=document.createElement('button');trigger.type='button';trigger.className='luv-profile-more-trigger';trigger.setAttribute('aria-label','المزيد');trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');trigger.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="19" r="1.7" fill="currentColor"/></svg>';
 const menu=document.createElement('div');menu.className='luv-profile-more-menu';menu.setAttribute('role','menu');menu.hidden=true;
 const item=(label,icon,cls,action)=>{const b=document.createElement('button');b.type='button';b.className='luv-profile-more-item '+(cls||'');b.setAttribute('role','menuitem');b.innerHTML=icon+'<span></span>';b.querySelector('span').textContent=label;b.addEventListener('click',()=>{close();action?.()});menu.append(b)};
 const icons={
 share:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.6 6.6-4.2M8.7 13.4l6.6 4.2"/></svg>',
 report:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4m0 1c6-4 8 4 14 0v11c-6 4-8-4-14 0"/></svg>',
 block:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></svg>'
 };
 const close=()=>{menu.hidden=true;trigger.setAttribute('aria-expanded','false');wrap.classList.remove('is-open')};
 const open=()=>{
  menu.hidden=false;
  trigger.setAttribute('aria-expanded','true');
  wrap.classList.add('is-open');
  // Render the menu in the document layer so profile-card overflow cannot clip it.
  const rect=trigger.getBoundingClientRect(),gap=8,pad=12;
  const width=Math.min(230,window.innerWidth-pad*2);
  menu.style.setProperty('position','fixed','important');
  menu.style.setProperty('width',width+'px','important');
  // Keep the More menu centered horizontally in the viewport.
  menu.style.setProperty('left','50%','important');
  menu.style.setProperty('right','auto','important');
  menu.style.setProperty('transform','translateX(-50%)','important');
  menu.style.setProperty('bottom','auto','important');
  menu.style.setProperty('top','0px','important');
  menu.style.setProperty('z-index','99999','important');
  // Measure after removing the hidden state and attaching the menu to body.
  const menuHeight=menu.getBoundingClientRect().height;
  const below=window.innerHeight-rect.bottom-gap-pad;
  const top=below>=menuHeight?rect.bottom+gap:Math.max(pad,rect.top-gap-menuHeight);
  menu.style.setProperty('top',top+'px','important');
 };
 trigger.addEventListener('click',e=>{e.stopPropagation();menu.hidden?open():close()});
 item('مشاركة الملف الشخصي',icons.share,'',onShare);
 if(isSelf){item('تخصيص الملف الشخصي','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>','',onCustomize)}
 if(!isSelf){item('إبلاغ',icons.report,'',onReport);item(onUnblock?'إلغاء الحظر':'حظر',icons.block,'is-danger',onUnblock||onBlock)}
 wrap.append(trigger);
 document.body.append(menu);
 document.addEventListener('click',e=>{if(!wrap.contains(e.target)&&!menu.contains(e.target))close()});
 window.addEventListener('resize',()=>{if(!menu.hidden)close()});
 window.addEventListener('scroll',()=>{if(!menu.hidden)close()},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){close();trigger.focus()}});
 return wrap;
}

const username=new URLSearchParams(location.search).get('username')?.trim().replace(/^@/,'').toLowerCase();
if(username){
$('#publicProfileStatus').classList.remove('hidden');
const cfg=window.LUVORA_CONFIG||{};
const ready=cfg.SUPABASE_URL?.startsWith('https://')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.startsWith('YOUR_');
const db=ready?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
const status=m=>{$('#publicProfileStatus').textContent=m;$('#publicProfileStatus').classList.remove('hidden')};
const getCachedUser=async()=>{const {data,error}=await db.auth.getSession();if(error)throw error;return data.session?.user||null};
async function init(){
 if(!db){status('تعذر الاتصال بالخدمة.');return}
 const authUser=await getCachedUser();
 if(!authUser){status('يجب تسجيل الدخول إلى Luvora لعرض ملفات المستخدمين.');return}
 let safety=null;
 const username=new URLSearchParams(location.search).get('username')?.trim().replace(/^@/,'').toLowerCase();
 if(!username||!/^[a-z0-9_]{3,20}$/.test(username)){status('اسم المستخدم غير صحيح.');return}
 // Read from the restricted view so public profile pages never expose email or role.
 const {data:p,error}=await db.from('public_profiles').select('id,username,display_name,bio,avatar_url,gender,cover_url,verified,is_admin,profile_music_url,profile_music_title,is_private').eq('username',String(username).toLowerCase()).maybeSingle();
 if(error||!p){status(error?'تعذر تحميل الملف الشخصي. تأكد من تشغيل تحديث قاعدة البيانات.':'لم نعثر على مستخدم بهذا الاسم. تأكد من كتابة Username بصورة صحيحة.');return}
 // Render the profile first. Safety metadata is optional and must never block profile loading.
 $('#publicProfileStatus').classList.add('hidden');$('#publicProfileCard').classList.remove('hidden');addProfileCoverChangeButton(false);
 try{
  const safetyResult=await Promise.race([
   db.rpc('get_profile_safety_status',{target_username:username}),
   new Promise(resolve=>setTimeout(()=>resolve({data:null,error:new Error('safety check timeout')}),5000))
  ]);
  if(!safetyResult.error)safety=safetyResult.data;
  if(safety?.blocked_me){$('#publicProfileCard').classList.add('hidden');status('لا يمكنك عرض هذا الملف الشخصي.');return}
 }catch(safetyCheckError){console.warn('Profile safety check unavailable; continuing profile display:',safetyCheckError)}
 $('#publicName').innerHTML=window.LuvoraBadges?window.LuvoraBadges.name(p.display_name||'عضو Luvora',p):p.display_name||'عضو Luvora';
 setProfileNameDirection($('#publicName'),$('#publicName').closest('.profile-name-group'));
 renderProfileVerifiedBadge($('#publicVerifiedBadge'),p);
 $('#publicUsername').textContent='@'+p.username;
 const messageButton=$('#publicMessageButton');if(messageButton){const {data:messageTarget}=await db.from('public_profiles').select('id').eq('username',p.username).maybeSingle();messageButton.href=messageTarget?.id?'chat.html?userId='+encodeURIComponent(messageTarget.id):'chat.html?username='+encodeURIComponent(p.username);}
 $('#publicBio').textContent=p.bio||'';
 if(window.LuvoraFollow){
  try{await Promise.race([window.LuvoraFollow.initPublic(db,p.username),new Promise(resolve=>setTimeout(resolve,5000))])}
  catch(followError){console.warn('Public follow widgets failed to load:',followError)}
 }
 const publicActionsHost=$('#publicProfileCard .follow-profile-actions');
 if(publicActionsHost){
  const menu=makeProfileMoreMenu(p.username,{
   isSelf:!!safety?.is_self,
   onShare:()=>shareProfile(p.username),
   onReport:()=>reportProfile(db,p.username),
   onBlock:async()=>{if(!confirm('هل تريد حظر هذا المستخدم؟ لن تتمكن من التفاعل معه من ملفه الشخصي.'))return;const {error}=await db.rpc('block_profile',{target_username:p.username});if(error){window.luvoraToast('تعذر حظر المستخدم: '+error.message);return}location.reload()},
   onUnblock:safety?.blocked_by_me?async()=>{const {error}=await db.rpc('unblock_profile',{target_username:p.username});if(error){window.luvoraToast('تعذر إلغاء الحظر: '+error.message);return}location.reload()}:null
  });
  publicActionsHost.querySelector('.luv-profile-safety-actions')?.remove();
  const actionLine=publicActionsHost.querySelector('.follow-action-line');
  const messageButton=$('#publicMessageButton');
  const followButton=$('#publicFollowButton');
  if(actionLine&&messageButton){
   let messageActions=actionLine.querySelector('.public-message-actions');
   if(!messageActions){messageActions=document.createElement('div');messageActions.className='public-message-actions';}
   // Keep all three primary profile actions together; node moves preserve existing listeners.
   messageActions.append(menu,messageButton);
   if(followButton)messageActions.append(followButton);
   actionLine.append(messageActions);
  }else{publicActionsHost.append(menu)}
  if(safety?.blocked_by_me){$('#publicFollowButton')?.classList.add('hidden');$('#publicMessageButton')?.classList.add('hidden')}
 }
 if(p.cover_url){$('#publicCoverImage').src=p.cover_url;$('#publicCoverImage').classList.remove('hidden');$('#publicCover').classList.add('has-cover')}
 if(p.profile_music_url){
  const audio=$('#publicMusicAudio'),player=$('#publicMusicPlayer'),toggle=$('#publicMusicToggle');
  audio.src=p.profile_music_url;audio.loop=true;audio.preload='none';audio.autoplay=false;
  $('#publicMusicTitle').textContent=p.profile_music_title||'♫';
  player.classList.remove('hidden');
  const english=(()=>{try{return localStorage.getItem('luvora-language')==='en'}catch{return false}})();
  const setPlaying=playing=>{
   toggle.textContent=playing?'Ⅱ':'▶';
   const label=playing?(english?'Pause music':'إيقاف الموسيقى'):(english?'Play music':'تشغيل الموسيقى');
   toggle.setAttribute('aria-label',label);toggle.title=label;
  };
  audio.addEventListener('play',()=>setPlaying(true));
  audio.addEventListener('pause',()=>setPlaying(false));
  toggle.onclick=async()=>{
   if(audio.paused){try{await audio.play()}catch{setPlaying(false);toggle.title=english?'Tap to play the song':'اضغط لتشغيل الأغنية'}}
   else audio.pause();
  };
  // Playback starts only after the visitor presses the play control.
 }
 if(p.avatar_url){$('#publicAvatar').src=p.avatar_url;$('#publicAvatar').classList.remove('hidden')}
 else if(p.gender){$('#publicAvatarDefault').src=p.gender==='female'?'assets/avatar-default-female.svg':'assets/avatar-default-male.svg';$('#publicAvatarDefault').classList.remove('hidden')}
 else $('#publicAvatarFallback').classList.remove('hidden');
}
$('#profileCard').classList.add('hidden');document.querySelector('.section-head')?.classList.add('hidden');$('#profileSignOutPage')?.classList.add('hidden');$('#myProfileLink')?.classList.remove('hidden');
init().catch(err=>{
 console.error('Luvora public profile initialization failed:',err);
 status('تعذر تحميل الملف الشخصي: '+(err?.message||'حدث خطأ غير متوقع. حاول تحديث الصفحة.'));
});
}else{
const loadStatus=$('#publicProfileStatus');
if(loadStatus){loadStatus.textContent='جارٍ تحميل بروفايلك...';loadStatus.classList.add('hidden')}
$('#publicProfileCard')?.classList.add('hidden');
$('#profileCard')?.classList.add('hidden');
const cfg=window.LUVORA_CONFIG||{};
const configured=cfg.SUPABASE_URL?.startsWith('https://')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.startsWith('YOUR_');
const db=configured?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
let user=null,currentProfile=null,avatarFile=null,coverFile=null,musicFile=null,removeAvatar=false,removeCover=false,removeMusic=false;
const status=m=>$('#profileStatus').textContent=m;
const imageTypes=['image/jpeg','image/png','image/webp','image/gif'];
async function optimizeProfileImage(file,maxDimension){
 if(!file||file.type==='image/gif'||!['image/jpeg','image/png','image/webp'].includes(file.type))return file;
 if(typeof createImageBitmap!=='function')return file;
 let bitmap;
 try{
  bitmap=await createImageBitmap(file);
  const scale=Math.min(1,maxDimension/Math.max(bitmap.width,bitmap.height));
  if(scale===1&&file.size<700*1024)return file;
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');
  if(!ctx)return file;
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.84));
  if(!blob||blob.size>=file.size)return file;
  const base=file.name.replace(/\\.[^.]+$/,'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,60)||'image';
  return new File([blob],base+'.webp',{type:'image/webp',lastModified:Date.now()});
 }catch(error){console.warn('Image optimization skipped:',error);return file}
 finally{bitmap?.close?.()}
}
function renderAvatar(url,gender){
 const img=$('#profileAvatar'),fallback=$('#profileAvatarDefault'),symbol=$('#profileAvatarFallback');
 if(url){img.src=url;img.classList.remove('hidden');fallback.classList.add('hidden');symbol.classList.add('hidden')}
 else{img.removeAttribute('src');img.classList.add('hidden');fallback.src=gender==='female'?'assets/avatar-default-female.svg':'assets/avatar-default-male.svg';fallback.classList.toggle('hidden',!gender);symbol.classList.toggle('hidden',!!gender)}
}
function render(){
 const p=currentProfile||{},isAdmin=p.role==='admin',cover=$('#profileCover'),coverImage=$('#profileCoverImage');
 if(p.cover_url){coverImage.src=p.cover_url;coverImage.classList.remove('hidden')}else{coverImage.removeAttribute('src');coverImage.classList.add('hidden')}
 cover.classList.toggle('has-cover',!!p.cover_url);
 $('#profileDisplayName').innerHTML=window.LuvoraBadges?window.LuvoraBadges.name(p.display_name||p.username||'عضو Luvora',p):p.display_name||p.username||'عضو Luvora';
 setProfileNameDirection($('#profileDisplayName'),$('#profileDisplayName').closest('.profile-name-group'));
 renderProfileVerifiedBadge($('#profileVerifiedBadge'),{...p,is_admin:isAdmin});
 $('#profileEmail').textContent=user?.email||'';
 $('#profileUsername').textContent='@'+(p.username||'');
 $('#profileBio').textContent=p.bio||'أضف نبذة قصيرة تعرّف بك.';
 renderAvatar(p.avatar_url,p.gender);
 const f=$('#profileForm');
 f.elements.display_name.value=p.display_name||'';
 f.elements.username.value=p.username||'';
 f.elements.bio.value=p.bio||'';
 f.elements.gender.value=p.gender||'';
 f.elements.is_private.checked=!!p.is_private;
 f.elements.hide_presence.checked=!!p.hide_presence;
 f.elements.avatar_file.value='';
 f.elements.cover_file.value='';
 f.elements.music_file.value='';
 $('#removeAvatarBtn').disabled=!p.avatar_url;
 $('#removeCoverBtn').disabled=!p.cover_url;
 $('#removeMusicBtn').disabled=!p.profile_music_url;
 const player=$('#profileMusicPlayer'),audio=$('#profileMusicAudio');
 if(p.profile_music_url){audio.src=p.profile_music_url;$('#profileMusicTitle').textContent=p.profile_music_title||'♫';player.classList.remove('hidden');$('#profileMusicToggle').textContent='▶';audio.pause()}else{audio.pause();audio.removeAttribute('src');audio.load();player.classList.add('hidden')}
}
async function init(){
 if(!db){status('تعذر الاتصال بالخدمة. تحقق من إعداد Supabase.');return}
 // Restore the persisted session locally; Supabase refreshes expired tokens when the data request runs.
 const {data:sessionData,error:sessionError}=await db.auth.getSession();
 if(sessionError)throw sessionError;
 user=sessionData.session?.user||null;
 if(!user){location.replace('index.html');return}
 const {data:p,error:pe}=await db.from('profiles').select('id,display_name,bio,avatar_url,gender,cover_url,username,verified,is_admin,profile_music_url,profile_music_title,is_private,hide_presence').eq('id',user.id).maybeSingle();
 if(pe){status('تعذر تحميل الملف الشخصي: '+pe.message);return}
 currentProfile=p||{};
 if(!currentProfile.username){const base=(user.email?.split('@')[0]||'member').toLowerCase().replace(/[^a-z0-9_]/g,'').slice(0,12)||'member';currentProfile.username=base+'_'+user.id.replace(/-/g,'').slice(0,6);db.from('profiles').update({username:currentProfile.username}).eq('id',user.id).then(({error:ue})=>{if(ue)console.warn('Could not initialize profile username:',ue.message)}).catch(e=>console.warn('Could not initialize profile username:',e))}
 render();
 addProfileCoverChangeButton(true);
 $('#profileCard')?.classList.remove('hidden');
 // Reveal the profile as soon as its own data is ready; follow widgets load independently.
 const loadStatus=$('#publicProfileStatus');if(loadStatus)loadStatus.classList.add('hidden');
 if(window.LuvoraFollow&&currentProfile.username)window.LuvoraFollow.initOwn(db,currentProfile.username).catch(e=>console.warn('Follow widgets failed to load:',e));
 const editTrigger=$('#profilePage .profile-edit-trigger');
 if(editTrigger&&!editTrigger.querySelector('.luv-profile-share-actions')){
  const shareRow=document.createElement('div');shareRow.className='luv-profile-share-actions';
  shareRow.append(makeProfileMoreMenu(currentProfile.username,{isSelf:true,onShare:()=>shareProfile(currentProfile.username),onCustomize:()=>$('#toggleProfileEdit')?.click()}));
  editTrigger.after(shareRow);
 }
}
$('#toggleProfileEdit').onclick=()=>{
 const form=$('#profileForm'),button=$('#toggleProfileEdit'),opening=form.classList.contains('hidden');
 form.classList.toggle('hidden',!opening);button.setAttribute('aria-expanded',String(opening));
 button.textContent=opening?'إخفاء التخصيص':'✎ تخصيص الملف الشخصي';
 if(opening)form.scrollIntoView({behavior:'smooth',block:'start'});
};
$('#profileAvatarFile').onchange=e=>{
 avatarFile=e.target.files?.[0]||null;removeAvatar=false;
 if(avatarFile){const url=URL.createObjectURL(avatarFile);renderAvatar(url,currentProfile?.gender)}
 $('#removeAvatarBtn').disabled=!(avatarFile||currentProfile?.avatar_url);
};
$('#profileCoverFile').onchange=e=>{
 coverFile=e.target.files?.[0]||null;removeCover=false;
 if(coverFile){const url=URL.createObjectURL(coverFile);$('#profileCoverImage').src=url;$('#profileCoverImage').classList.remove('hidden');$('#profileCover').classList.add('has-cover')}
 $('#removeCoverBtn').disabled=!(coverFile||currentProfile?.cover_url);
};
$('#profileMusicFile').onchange=e=>{
 musicFile=e.target.files?.[0]||null;removeMusic=false;
 if(musicFile){const allowed=['audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav','audio/x-wav'];const ext=/\.(mp3|m4a|aac|ogg|wav)$/i.test(musicFile.name);if((!allowed.includes(musicFile.type)&&!ext)||musicFile.size>15*1024*1024){status('اختر أغنية MP3 أو M4A أو AAC أو OGG أو WAV بحجم لا يتجاوز 15 ميغابايت.');musicFile=null;e.target.value='';return}status('تم اختيار الأغنية: '+musicFile.name)}
 $('#removeMusicBtn').disabled=!(musicFile||currentProfile?.profile_music_url);
};
$('#removeMusicBtn').onclick=()=>{musicFile=null;$('#profileMusicFile').value='';removeMusic=true;$('#profileMusicAudio').pause();$('#profileMusicAudio').removeAttribute('src');$('#profileMusicPlayer').classList.add('hidden');$('#removeMusicBtn').disabled=true};
$('#profileMusicToggle').onclick=async()=>{const audio=$('#profileMusicAudio');if(audio.paused){try{await audio.play();$('#profileMusicToggle').textContent='Ⅱ'}catch{status('تعذر تشغيل الأغنية. حاول مرة أخرى.')}}else{audio.pause();$('#profileMusicToggle').textContent='▶'}};
$('#removeAvatarBtn').onclick=()=>{
 avatarFile=null;$('#profileAvatarFile').value='';removeAvatar=true;
 renderAvatar(null,$('#profileGender').value||currentProfile?.gender);
 $('#removeAvatarBtn').disabled=true;
};
$('#removeCoverBtn').onclick=()=>{
 coverFile=null;$('#profileCoverFile').value='';removeCover=true;
 $('#profileCoverImage').removeAttribute('src');$('#profileCoverImage').classList.add('hidden');$('#profileCover').classList.remove('has-cover');
 $('#removeCoverBtn').disabled=true;
};
$('#profileGender').onchange=e=>{
 if(!currentProfile?.avatar_url||removeAvatar){$('#profileAvatarDefault').src=e.target.value==='female'?'assets/avatar-default-female.svg':'assets/avatar-default-male.svg';$('#profileAvatarDefault').classList.toggle('hidden',!e.target.value);$('#profileAvatarFallback').classList.toggle('hidden',!!e.target.value)}
};
function storagePathFromPublicUrl(url){
 if(!url)return null;
 const marker='/storage/v1/object/public/gift-media/';
 const i=url.indexOf(marker);
 if(i<0)return null;
 try{return decodeURIComponent(url.slice(i+marker.length).split('?')[0])}catch{return null}
}
async function removeStoredMedia(url){
 const path=storagePathFromPublicUrl(url);
 if(!path)return;
 const {error}=await db.storage.from('gift-media').remove([path]);
 if(error)console.warn('Could not remove old profile media from storage:',error.message);
}
$('#profileForm').onsubmit=async e=>{
 e.preventDefault();const b=$('#saveProfile');b.disabled=true;status('جارٍ حفظ التغييرات...');
 try{
  let avatarUrl=removeAvatar?null:(currentProfile?.avatar_url||null);
  let coverUrl=removeCover?null:(currentProfile?.cover_url||null);
  let musicUrl=removeMusic?null:(currentProfile?.profile_music_url||null),musicTitle=removeMusic?null:(currentProfile?.profile_music_title||null);
  if(avatarFile){
   if(!imageTypes.includes(avatarFile.type))throw Error('اختر صورة JPG أو PNG أو WEBP أو GIF.');
   if(avatarFile.size>50*1024*1024)throw Error('حجم الصورة يتجاوز 50 ميغابايت.');
   const uploadFile=await optimizeProfileImage(avatarFile,512);
   const ext=uploadFile.type==='image/webp'?'webp':uploadFile.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
   const path=user.id+'/profile/avatar-'+Date.now()+'-'+crypto.randomUUID()+'.'+ext;
   const {data:up,error:ue}=await db.storage.from('gift-media').upload(path,uploadFile,{upsert:false,cacheControl:'31536000',contentType:uploadFile.type});
   if(ue)throw ue;avatarUrl=db.storage.from('gift-media').getPublicUrl(up.path).data.publicUrl;
  }
  if(coverFile){
   if(!imageTypes.includes(coverFile.type))throw Error('اختر صورة غلاف بصيغة JPG أو PNG أو WEBP أو GIF.');
   if(coverFile.size>50*1024*1024)throw Error('حجم صورة الغلاف يتجاوز 50 ميغابايت.');
   const uploadFile=await optimizeProfileImage(coverFile,1600);
   const ext=uploadFile.type==='image/webp'?'webp':uploadFile.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
   const path=user.id+'/profile/cover-'+Date.now()+'-'+crypto.randomUUID()+'.'+ext;
   const {data:up,error:ue}=await db.storage.from('gift-media').upload(path,uploadFile,{upsert:false,cacheControl:'31536000',contentType:uploadFile.type});
   if(ue)throw ue;coverUrl=db.storage.from('gift-media').getPublicUrl(up.path).data.publicUrl;
  }
  if(musicFile){const ext=musicFile.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'')||'mp3';const path=user.id+'/profile/music-'+Date.now()+'-'+crypto.randomUUID()+'.'+ext;const {data:up,error:ue}=await db.storage.from('gift-media').upload(path,musicFile,{upsert:false,cacheControl:'31536000',contentType:musicFile.type||'audio/mpeg'});if(ue)throw ue;musicUrl=db.storage.from('gift-media').getPublicUrl(up.path).data.publicUrl;musicTitle=musicFile.name;}
  const username=e.target.elements.username.value.trim().toLowerCase();
  if(!/^[a-z0-9_]{3,20}$/.test(username))throw Error('Username يجب أن يكون من 3 إلى 20 حرفاً إنجليزياً أو رقماً أو _');
  const oldAvatar=currentProfile?.avatar_url,oldCover=currentProfile?.cover_url,oldMusic=currentProfile?.profile_music_url;
  const payload={username,display_name:e.target.elements.display_name.value.trim(),bio:e.target.elements.bio.value.trim(),gender:e.target.elements.gender.value||null,avatar_url:avatarUrl,cover_url:coverUrl,profile_music_url:musicUrl,profile_music_title:musicTitle,is_private:!!e.target.elements.is_private.checked,hide_presence:!!e.target.elements.hide_presence.checked,updated_at:new Date().toISOString()};
  const {error}=await db.from('profiles').update(payload).eq('id',user.id);
  if(error)throw error;
  currentProfile={...currentProfile,...payload};avatarFile=null;coverFile=null;musicFile=null;removeAvatar=false;removeCover=false;removeMusic=false;render();
  if(oldMusic&&oldMusic!==musicUrl)await removeStoredMedia(oldMusic);
  if(oldAvatar&&oldAvatar!==avatarUrl)await removeStoredMedia(oldAvatar);
  if(oldCover&&oldCover!==coverUrl)await removeStoredMedia(oldCover);
  status('تم حفظ ملفك الشخصي بنجاح ✦');
 }catch(err){status('تعذر الحفظ: '+err.message)}finally{b.disabled=false}
};
$('#profileSignOutPage').onclick=async()=>{
 const en=localStorage.getItem('luvora-language')==='en';
 if(!confirm(en?'Are you sure you want to sign out?':'هل أنت متأكد أنك تريد تسجيل الخروج؟'))return;
 const button=$('#profileSignOutPage');
 if(button){button.disabled=true;button.setAttribute('aria-busy','true')}
 try{
  if(!db)throw new Error(en?'Authentication service is unavailable.':'خدمة تسجيل الدخول غير متاحة حالياً.');
  const {error}=await db.auth.signOut();
  if(error)throw error;
  // Always land on the dedicated sign-in screen after a successful logout.
  location.replace('/login.html?loggedout=1');
 }catch(error){
  console.error('Luvora profile sign-out failed:',error);
  if(button){button.disabled=false;button.removeAttribute('aria-busy')}
  alert(en?'Could not sign out. Please try again.':'تعذر تسجيل الخروج. حاول مرة أخرى.');
 }
};
init().catch(err=>{const el=$('#publicProfileStatus');$('#profileCard')?.classList.add('hidden');if(el){el.textContent='تعذر تحميل بروفايلك: '+(err?.message||'حدث خطأ غير متوقع.');el.classList.remove('hidden')}console.error('Luvora profile initialization failed:',err)});
}
})();
