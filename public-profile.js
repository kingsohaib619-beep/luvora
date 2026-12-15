const $=s=>document.querySelector(s);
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
 const {data:p,error}=await db.from('profiles').select('username,display_name,bio,avatar_url,gender,cover_url,verified,profile_music_url,profile_music_title').ilike('username',username).maybeSingle();
 if(error||!p){status('لم نعثر على مستخدم بهذا الاسم. تأكد من كتابة Username بصورة صحيحة.');return}
 $('#publicProfileStatus').classList.add('hidden');$('#publicProfileCard').classList.remove('hidden');
 $('#publicName').textContent=p.display_name||'عضو Luvora';$('#publicVerifiedBadge').classList.toggle('hidden',!p.verified);$('#publicUsername').textContent='@'+p.username;$('#publicBio').textContent=p.bio||'';
 if(p.cover_url){$('#publicCoverImage').src=p.cover_url;$('#publicCoverImage').classList.remove('hidden');$('#publicCover').classList.add('has-cover')}
 if(p.profile_music_url){const audio=$('#publicMusicAudio'),player=$('#publicMusicPlayer');audio.src=p.profile_music_url;$('#publicMusicTitle').textContent=p.profile_music_title||'♫';player.classList.remove('hidden');const toggle=$('#publicMusicToggle');audio.addEventListener('play',()=>toggle.textContent='Ⅱ');audio.addEventListener('pause',()=>toggle.textContent='▶');toggle.onclick=async()=>{if(audio.paused){try{await audio.play()}catch{toggle.title='اضغط مرة أخرى للسماح بالتشغيل'}}else audio.pause()};audio.play().catch(()=>{toggle.textContent='▶';toggle.title='اضغط لتشغيل الأغنية'});}
 if(p.avatar_url){$('#publicAvatar').src=p.avatar_url;$('#publicAvatar').classList.remove('hidden')}
 else if(p.gender){$('#publicAvatarDefault').src=p.gender==='female'?'assets/avatar-default-female.svg':'assets/avatar-default-male.svg';$('#publicAvatarDefault').classList.remove('hidden')}
 else $('#publicAvatarFallback').classList.remove('hidden');
}
init();