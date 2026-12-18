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

const cfg=window.LUVORA_CONFIG||{};
const ready=cfg.SUPABASE_URL?.startsWith('https://')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.startsWith('YOUR_');
const db=ready?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
const status=m=>{$('#publicProfileStatus').textContent=m;$('#publicProfileStatus').classList.remove('hidden')};
async function init(){
 if(!db){status('تعذر الاتصال بالخدمة.');return}
 const {data:auth,error:ae}=await db.auth.getUser();
 if(ae||!auth.user){status('يجب تسجيل الدخول إلى Luvora لعرض ملفات المستخدمين.');return}
 const username=new URLSearchParams(location.search).get('username')?.trim().replace(/^@/,'').toLowerCase();
 if(!username||!/^[a-z0-9_]{3,20}$/.test(username)){status('اسم المستخدم غير صحيح.');return}
 // Read from the restricted view so public profile pages never expose email or role.
 const {data:p,error}=await db.from('public_profiles').select('username,display_name,bio,avatar_url,gender,cover_url,verified,is_admin,profile_music_url,profile_music_title,is_private').eq('username',String(username).toLowerCase()).maybeSingle();
 if(error||!p){status(error?'تعذر تحميل الملف الشخصي. تأكد من تشغيل تحديث قاعدة البيانات.':'لم نعثر على مستخدم بهذا الاسم. تأكد من كتابة Username بصورة صحيحة.');return}
 $('#publicProfileStatus').classList.add('hidden');$('#publicProfileCard').classList.remove('hidden');
 $('#publicName').textContent=p.display_name||'عضو Luvora';
 setProfileNameDirection($('#publicName'),$('#publicName').closest('.profile-name-group'));
 renderProfileVerifiedBadge($('#publicVerifiedBadge'),p);
 $('#publicUsername').textContent='@'+p.username;
 const messageButton=$('#publicMessageButton');if(messageButton){const {data:messageTarget}=await db.from('public_profiles').select('id').eq('username',p.username).maybeSingle();messageButton.href=messageTarget?.id?'chat.html?userId='+encodeURIComponent(messageTarget.id):'chat.html?username='+encodeURIComponent(p.username);}
 $('#publicBio').textContent=p.bio||'';
 if(window.LuvoraFollow)await window.LuvoraFollow.initPublic(db,p.username);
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
  // Attempt automatic playback when the searched profile opens. Browsers may block
  // audible autoplay until the visitor interacts; the visible control remains available.
  try{await audio.play()}catch{setPlaying(false);toggle.title=english?'Tap to play the song':'اضغط لتشغيل الأغنية'}
 }
 if(p.avatar_url){$('#publicAvatar').src=p.avatar_url;$('#publicAvatar').classList.remove('hidden')}
 else if(p.gender){$('#publicAvatarDefault').src=p.gender==='female'?'assets/avatar-default-female.svg':'assets/avatar-default-male.svg';$('#publicAvatarDefault').classList.remove('hidden')}
 else $('#publicAvatarFallback').classList.remove('hidden');
}
init();