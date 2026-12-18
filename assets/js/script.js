/* Luvora v2 — browser client. Uses Supabase Auth, Postgres and Storage with RLS. */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const cfg=window.LUVORA_CONFIG||{}, configured=cfg.SUPABASE_URL?.startsWith('https://')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.startsWith('YOUR_');
const db=configured?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
let user=null,isAdmin=false,authMode='login',selectedTemplate=null,media=[],music=null,templates=[],pendingConfirmationEmail='',currentProfile=null,profileAvatarFile=null;
const defaults=[
{id:'luxury-love',name:'رسالة عشق ملكية',category:'حب',description:'رسالة رومانسية بلمسات ذهبية وورود ناعمة.',emoji:'❦',accent:'#c99b62',theme:'love'},
{id:'birthday-noir',name:'ليلة عيد الميلاد',category:'عيد ميلاد',description:'احتفال أنيق بسماء ليلية ونجوم ذهبية.',emoji:'✦',accent:'#d8ad70',theme:'birthday'},
{id:'gratitude',name:'امتنان من القلب',category:'امتنان',description:'بطاقة راقية تقول شكرًا بطريقة لا تُنسى.',emoji:'✧',accent:'#b9a27b',theme:'gratitude'},
{id:'midnight-promise',name:'وعد في منتصف الليل',category:'حب',description:'حكاية هادئة بألوان الليل والفضة.',emoji:'☾',accent:'#a9b4d0',theme:'midnight'},
{id:'gold-achievement',name:'إنجاز يستحق الذهب',category:'إنجاز',description:'احتفل بالنجاح بتصميم ذهبي مهيب.',emoji:'♛',accent:'#d6ad55',theme:'achievement'},
{id:'dearest-heart',name:'إلى أغلى قلب',category:'عائلة',description:'دفء وحنان في تصميم كريمي فاخر.',emoji:'♡',accent:'#c78d82',theme:'heart'},
{id:'soul-friend',name:'رفيق الدرب',category:'صداقة',description:'هدية أنيقة لصديق شاركك الطريق.',emoji:'∞',accent:'#86aaa0',theme:'friend'},
{id:'memory-gallery',name:'معرض الذكريات',category:'ذكريات',description:'مساحة فنية تجمع الصور واللحظات.',emoji:'▧',accent:'#b59b82',theme:'gallery'},
{id:'little-star',name:'قدوم ملاك صغير',category:'مولود جديد',description:'تهنئة رقيقة بألوان هادئة ونجوم صغيرة.',emoji:'☆',accent:'#a9b9c8',theme:'baby'},
{id:'forever-story',name:'حكاية إلى الأبد',category:'ذكرى سنوية',description:'تصميم كلاسيكي يحكي قصة لا تنتهي.',emoji:'❧',accent:'#b68d78',theme:'forever'},
{id:'blessing',name:'نور وبركة',category:'مناسبات',description:'تهنئة مشرقة بزخارف هندسية راقية.',emoji:'☼',accent:'#c5a66d',theme:'blessing'},
{id:'proud-of-you',name:'فخورون بك',category:'تشجيع',description:'رسالة دعم أنيقة تليق بإنجازك.',emoji:'✦',accent:'#9eaf9c',theme:'pride'}
];
const toast=m=>{let t=$('#toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2800)};
const show=id=>{$$('.panel').forEach(x=>x.classList.add('hidden'));if(id)$('#'+id).classList.remove('hidden');if(id)$('#'+id).scrollIntoView({behavior:'smooth',block:'start'})};
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function allTemplates(){return [...defaults,...templates.filter(t=>!defaults.some(d=>d.id===t.id))]}
function renderTemplates(){let list=allTemplates();$('#templateGrid').innerHTML=list.map(t=>`<article class="template luxury-tile theme-${esc(t.theme||'custom')}" data-id="${esc(t.id)}" style="--tile-accent:${esc(t.accent||'#c99b62')}"><div class="tile-top"><span class="emoji">${esc(t.emoji||'✧')}</span><span class="tile-mark">LUVORA EXCLUSIVE</span></div><div class="tile-ornament">✧</div><h3>${esc(t.name)}</h3><p>${esc(t.description||t.category||'قالب مميز')}</p><span class="tile-choose">اكتشف التصميم ←</span></article>`).join('');$('#templateGrid').onclick=e=>{const card=e.target.closest('.template[data-id]');if(card)openEditor(card.dataset.id)}}
function openEditor(id){selectedTemplate=allTemplates().find(t=>String(t.id)===String(id))||defaults[0];$('#giftForm').elements.accent.value=selectedTemplate.accent||'#c99b62';$('#giftForm').elements.title.value=selectedTemplate.name;show('editor');updatePreview()}
function updatePreview(){let f=$('#giftForm');if(!f)return;let t=selectedTemplate||defaults[0],accent=f.elements.accent.value||t.accent;$('#livePreview').className='gift-preview luxury-gift theme-'+(t.theme||'custom')+(f.elements.effects.checked?' effects':'');$('#livePreview').style.setProperty('--gift-accent',accent);$('#livePreview').innerHTML=`<div class="gift-frame"><div class="gift-topline">LUVORA · A GIFT MADE WITH LOVE</div><div class="gift-ornament">${esc(t.emoji||'✧')}</div><div class="gift-recipient">إلى ${esc(f.elements.recipient.value||'شخص مميز')}</div><h2>${esc(f.elements.title.value||t.name)}</h2><div class="gift-divider">✧</div><p>${esc(f.elements.message.value||'اكتب رسالتك لتظهر هنا...')}</p><div class="gift-signature">بكل المحبة،<br><strong>${esc(f.elements.sender.value||'شخص يحبك')}</strong></div></div>`}
function requireConfig(){if(!db){toast('أكمل إعداد Supabase أولًا من ملف config.js ثم أعد نشر الموقع.');return false}return true}
async function refresh(){if(!db)return;let {data}=await db.auth.getUser();user=data.user||null;$('#accountBtn').setAttribute('aria-label',user?'عرض بروفايلي':'دخول / حسابي');$('#accountBtn').setAttribute('title',user?'عرض بروفايلي':'دخول / حسابي');if(user){let {data:p,error}=await db.from('profiles').select('role,display_name,bio,avatar_url,gender').eq('id',user.id).maybeSingle();if(error){currentProfile=null;isAdmin=false;console.warn('Profile fields unavailable. Run the user profile migration.',error.message)}else{currentProfile=p||{};isAdmin=p?.role==='admin';}}else{isAdmin=false;currentProfile=null}const adminLink=$('#adminNavLink');if(adminLink)adminLink.classList.toggle('hidden',!isAdmin)}
async function loadTemplates(){if(!db){templates=[];renderTemplates();return}let {data,error}=await db.from('templates').select('*').eq('is_active',true).order('created_at',{ascending:false});if(!error&&data)templates=data;renderTemplates()}
function openAuth(){if(!requireConfig())return;show('auth');$('#authMsg').textContent=''}
$('#accountBtn').onclick=async()=>{if(!requireConfig())return;await refresh();if(user)location.href='profile.html';else show('auth')};

const userSearchForm=$('#userSearchForm');
if(userSearchForm)userSearchForm.addEventListener('submit',async e=>{
 e.preventDefault();
 if(!requireConfig())return;
 const username=String($('#userSearchInput').value||'').trim().replace(/^@/,'').toLowerCase();
 if(!/^[a-z0-9_]{3,20}$/.test(username)){toast('اكتب Username صحيحاً من 3 إلى 20 حرفاً أو رقماً أو _');return}
 await refresh();
 if(!user){toast('سجّل الدخول للبحث عن المستخدمين.');show('auth');return}
 location.href='profile.html?username='+encodeURIComponent(username);
});

$('#closeAuth').onclick=()=>show(null);$('#closeEditor').onclick=()=>show(null);
$('#toggleAuth').onclick=()=>{authMode=authMode==='login'?'signup':'login';$('#signupUsernameWrap').classList.toggle('hidden',authMode!=='signup');$('#resendConfirmation').classList.add('hidden');$('#authTitle').textContent=authMode==='login'?'حسابك، وهداياك':'أنشئ حساب Luvora';$('#authSubmit').textContent=authMode==='login'?'دخول':'إنشاء حساب';$('#toggleAuth').textContent=authMode==='login'?'ليس لديك حساب؟ أنشئ حسابًا':'لديك حساب؟ سجّل الدخول'};
$('#authForm').onsubmit=async e=>{e.preventDefault();if(!requireConfig())return;let fd=new FormData(e.target),email=String(fd.get('email')||'').trim(),password=fd.get('password');const submit=$('#authSubmit');submit.disabled=true;submit.textContent='جارٍ المعالجة...';$('#authMsg').textContent='';$('#resendConfirmation').classList.add('hidden');try{const requestedUsername=String(fd.get('username')||'').trim().toLowerCase();if(authMode==='signup'&&requestedUsername&&!/^[a-z0-9_]{3,20}$/.test(requestedUsername))throw Error('Username يجب أن يكون من 3 إلى 20 حرفاً إنجليزياً أو رقماً أو _');if(authMode==='signup'&&requestedUsername){const {data:available,error:availabilityError}=await db.rpc('is_username_available',{p_username:requestedUsername});if(availabilityError)throw Error('تعذر التحقق من توفر اسم المستخدم. حاول مرة أخرى.');if(!available)throw Error('اسم المستخدم محجوز بالفعل. اختر اسماً آخر.')}let r=authMode==='login'?await db.auth.signInWithPassword({email,password}):await db.auth.signUp({email,password,options:{data:{username:requestedUsername||('luv_'+crypto.randomUUID().replaceAll('-','').slice(0,8))}}});if(r.error){$('#authMsg').textContent=r.error.message;return}if(authMode==='signup'&&r.data.user&&Array.isArray(r.data.user.identities)&&r.data.user.identities.length===0){pendingConfirmationEmail='';$('#authMsg').textContent='هذا البريد الإلكتروني مسجّل بالفعل. سجّل الدخول إلى حسابك أو استخدم بريدًا إلكترونيًا آخر.';return}if(authMode==='signup'&&!r.data.session){pendingConfirmationEmail=email;$('#authMsg').textContent='تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده. إذا لم تصلك الرسالة، يمكنك طلب رابط جديد.';$('#resendConfirmation').classList.remove('hidden');return}pendingConfirmationEmail='';await refresh();toast('مرحبًا بك في Luvora');await openDashboard()}catch(err){$('#authMsg').textContent='حدث خطأ أثناء الاتصال: '+(err?.message||'حاول مجددًا')}finally{submit.disabled=false;submit.textContent=authMode==='login'?'دخول':'إنشاء حساب'}};
$('#resendConfirmation').onclick=async()=>{if(!requireConfig()||!pendingConfirmationEmail)return;const b=$('#resendConfirmation');b.disabled=true;b.textContent='جارٍ إرسال الرابط...';const {error}=await db.auth.resend({type:'signup',email:pendingConfirmationEmail});if(error){$('#authMsg').textContent='تعذر إرسال الرابط: '+error.message;b.disabled=false;b.textContent='إعادة إرسال رابط التأكيد';return}$('#authMsg').textContent='تم إرسال رابط تأكيد جديد. تحقق من صندوق الوارد والرسائل غير المرغوب فيها.';b.textContent='يمكنك طلب رابط جديد بعد 45 ثانية';setTimeout(()=>{b.disabled=false;b.textContent='إعادة إرسال رابط التأكيد'},45000)};
async function signOutUser(){const en=localStorage.getItem('luvora-language')==='en';if(!confirm(en?'Are you sure you want to sign out?':'هل أنت متأكد أنك تريد تسجيل الخروج؟'))return;await db.auth.signOut();user=null;isAdmin=false;currentProfile=null;show(null);toast('تم تسجيل الخروج')} 
$('#profileSignOut').onclick=signOutUser;
$('#profileLinksBtn').onclick=()=>{if(window.LuvoraLinks?.openEditor)window.LuvoraLinks.openEditor();else toast('تعذر فتح محرر الروابط. أعد تحميل الصفحة.');};
function renderProfile(){const p=currentProfile||{},name=p.display_name||user?.user_metadata?.display_name||user?.email?.split('@')[0]||'عضو Luvora';$('#profileDisplayName').textContent=name;$('#profileEmail').textContent=user?.email||'';$('#profileBio').textContent=p.bio||'أضف نبذة قصيرة تعرّف بك.';const img=$('#profileAvatar'),fallback=$('#profileAvatarDefault');if(p.avatar_url){img.src=p.avatar_url;img.classList.remove('hidden');fallback.classList.add('hidden');$('#profileAvatarFallback').classList.add('hidden')}else{img.removeAttribute('src');img.classList.add('hidden');fallback.src=p.gender==='female'?'assets/avatar-default-female.svg':'assets/avatar-default-male.svg';fallback.classList.toggle('hidden',!p.gender);$('#profileAvatarFallback').classList.toggle('hidden',!!p.gender)}const f=$('#profileForm');if(f){f.elements.display_name.value=p.display_name||'';f.elements.bio.value=p.bio||'';f.elements.gender.value=p.gender||'';f.elements.avatar_file.value='';profileAvatarFile=null}}
$('#profileAvatarFile').onchange=e=>{profileAvatarFile=e.target.files?.[0]||null;if(profileAvatarFile){const url=URL.createObjectURL(profileAvatarFile);$('#profileAvatar').src=url;$('#profileAvatar').classList.remove('hidden');$('#profileAvatarDefault').classList.add('hidden');$('#profileAvatarFallback').classList.add('hidden')}};
$('#profileGender').onchange=e=>{if(!currentProfile?.avatar_url&&!profileAvatarFile){const fallback=$('#profileAvatarDefault');fallback.src=e.target.value==='female'?'assets/avatar-default-female.svg':'assets/avatar-default-male.svg';fallback.classList.toggle('hidden',!e.target.value);$('#profileAvatarFallback').classList.toggle('hidden',!!e.target.value)}};
$('#profileForm').onsubmit=async e=>{e.preventDefault();if(!requireConfig()||!user)return;const b=$('#saveProfile');b.disabled=true;try{let avatarUrl=currentProfile?.avatar_url||null;if(profileAvatarFile){if(!['image/jpeg','image/png','image/webp','image/gif'].includes(profileAvatarFile.type))throw Error('اختر صورة JPG أو PNG أو WEBP أو GIF.');if(profileAvatarFile.size>50*1024*1024)throw Error('حجم الصورة يتجاوز 50 ميغابايت.');const ext=profileAvatarFile.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';const path=user.id+'/profile/avatar-'+Date.now()+'-'+crypto.randomUUID()+'.'+ext;const {data:up,error:upErr}=await db.storage.from('gift-media').upload(path,profileAvatarFile,{upsert:false,cacheControl:'31536000',contentType:profileAvatarFile.type});if(upErr)throw upErr;avatarUrl=db.storage.from('gift-media').getPublicUrl(up.path).data.publicUrl}const payload={display_name:e.target.elements.display_name.value.trim(),bio:e.target.elements.bio.value.trim(),gender:e.target.elements.gender.value||null,avatar_url:avatarUrl,updated_at:new Date().toISOString()};const {error}=await db.from('profiles').update(payload).eq('id',user.id);if(error)throw error;currentProfile={...(currentProfile||{}),...payload};profileAvatarFile=null;renderProfile();toast('تم حفظ ملفك الشخصي بنجاح ✦')}catch(err){toast('تعذر حفظ الملف الشخصي: '+err.message)}finally{b.disabled=false}};

$('#startCreate').onclick=()=>openEditor('luxury-love');
$('#giftForm').oninput=updatePreview;
$('#mediaFiles').onchange=e=>{media=[...e.target.files];$('#mediaPreview').innerHTML=media.map(f=>f.type.startsWith('image/')?`<img src="${URL.createObjectURL(f)}">`:`<span>🎬 ${esc(f.name)}</span>`).join('')};
$('#musicFile').onchange=e=>{const file=e.target.files[0]||null;if(file&&!file.type.startsWith('audio/')&&!/\.(mp3|m4a|aac|ogg|wav|webm)$/i.test(file.name)){toast('اختر ملفًا صوتيًا مثل MP3 أو M4A أو WAV.');e.target.value='';music=null;return}music=file;if(music)toast('تم اختيار الموسيقى: '+music.name)};
const safeFileName=value=>String(value||'file').normalize('NFKD').replace(/[^a-zA-Z0-9._-]/g,'_').replace(/_+/g,'_').slice(-120)||'file';
async function copyText(value){try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);return true}}catch(_){}try{const input=document.createElement('textarea');input.value=value;input.setAttribute('readonly','');input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();input.setSelectionRange(0,value.length);const ok=document.execCommand('copy');input.remove();return ok}catch(_){return false}}
async function upload(file,path){const ext=(file.name.split('.').pop()||'').toLowerCase().replace(/[^a-z0-9]/g,'');const inferred=({mp3:'audio/mpeg',mpeg:'audio/mpeg',mpga:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',oga:'audio/ogg',wav:'audio/wav',webm:'audio/webm',mp4:'audio/mp4'})[ext];const contentType=file.type||(inferred||'application/octet-stream');let {data,error}=await db.storage.from('gift-media').upload(path,file,{upsert:false,contentType});if(error)throw error;return db.storage.from('gift-media').getPublicUrl(data.path).data.publicUrl}
$('#giftForm').onsubmit=async e=>{e.preventDefault();if(!requireConfig())return;await refresh();if(!user){toast('سجّل الدخول أولًا لحفظ الهدية.');show('auth');return}let f=e.target,slug=crypto.randomUUID().replaceAll('-','').slice(0,12),assets=[];try{for(let file of media){let url=await upload(file,`${user.id}/${slug}/${Date.now()}-${safeFileName(file.name)}`);assets.push({url,type:file.type.startsWith('video/')?'video':'image'})}let musicUrl=music?await upload(music,`${user.id}/${slug}/music-${Date.now()}.${(music.name.split('.').pop()||'mp3').toLowerCase().replace(/[^a-z0-9]/g,'')||'mp3'}`):null;let payload={owner_id:user.id,slug,template_id:(selectedTemplate && templates.some(t=>String(t.id)===String(selectedTemplate.id)) ? selectedTemplate.id : null),template_key:selectedTemplate?.id||'luxury-love',recipient:f.elements.recipient.value,sender:f.elements.sender.value,title:f.elements.title.value,message:f.elements.message.value,accent:f.elements.accent.value,effects:f.elements.effects.checked,media:assets,music_url:musicUrl};let {error}=await db.from('gifts').insert(payload);if(error)throw error;let link=`${location.origin}/?gift=${slug}`;const copied=await copyText(link);await openDashboard();const linkResult=$('#giftLinkResult'),linkInput=$('#giftLinkValue');if(linkResult)linkResult.classList.remove('hidden');if(linkInput)linkInput.value=link;toast(copied?'تم حفظ الهدية ونسخ رابطها':'تم حفظ الهدية. يمكنك نسخ الرابط من الحقل.')}catch(err){toast('تعذر الحفظ: '+err.message)}};
async function openDashboard(){await refresh();show('dashboard');renderProfile();let {data,error}=await db.from('gifts').select('*').order('created_at',{ascending:false});if(error){$('#myGifts').textContent=error.message;return}$('#myGifts').innerHTML=(data||[]).map(g=>`<div class="gift-row"><div><b>${esc(g.title)}</b><p>إلى ${esc(g.recipient)} · ${new Date(g.created_at).toLocaleDateString('ar')}</p></div><div class="row-actions"><button class="ghost" data-copy="${g.slug}">نسخ الرابط</button><button class="ghost" data-delete="${g.id}">حذف</button></div></div>`).join('')||'<p class="muted">لم تنشئ أي هدايا بعد.</p>';$('[data-copy]').forEach(b=>b.onclick=async()=>{let u=`${location.origin}/?gift=${b.dataset.copy}`;toast(await copyText(u)?'تم نسخ الرابط':'تعذر النسخ. انسخ الرابط يدوياً.')});$('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('هل تريد حذف هذه الهدية؟'))return;const gift=(data||[]).find(x=>String(x.id)===String(b.dataset.delete));if(!gift)return;const marker='/storage/v1/object/public/gift-media/';const urls=[...(Array.isArray(gift.media)?gift.media.map(x=>x.url):[]),gift.music_url].filter(Boolean);const paths=urls.map(url=>{const i=String(url).indexOf(marker);return i>=0?decodeURIComponent(String(url).slice(i+marker.length)):null}).filter(path=>path&&path.startsWith(user.id+'/'));if(paths.length){const {error:storageError}=await db.storage.from('gift-media').remove(paths);if(storageError){toast('تعذر حذف ملفات الهدية: '+storageError.message);return}}let {error}=await db.from('gifts').delete().eq('id',b.dataset.delete);if(error)toast(error.message);else openDashboard()});if(isAdmin)renderAdmin()}
$('#copyGiftLink')?.addEventListener('click',async()=>{const value=$('#giftLinkValue')?.value||'';if(!value)return;toast(await copyText(value)?'تم نسخ رابط الهدية':'تعذر النسخ. حدد الرابط وانسخه يدوياً.')});
async function renderAdmin(){show('admin');let {data}=await db.from('templates').select('*').order('created_at',{ascending:false});$('#adminTemplates').innerHTML=(data||[]).map(t=>`<div class="gift-row"><div><b>${esc(t.name)}</b><p>${esc(t.category)} · ${t.is_active?'منشور':'مخفي'}</p></div><div class="row-actions"><button class="ghost" data-toggle="${t.id}" data-active="${t.is_active}">${t.is_active?'إخفاء':'نشر'}</button></div></div>`).join('')||'<p class="muted">لا توجد قوالب إضافية.</p>';$$('[data-toggle]').forEach(b=>b.onclick=async()=>{await db.from('templates').update({is_active:b.dataset.active!=='true'}).eq('id',b.dataset.toggle);renderAdmin();loadTemplates()})}
$('#visualTemplate').onsubmit=async e=>{e.preventDefault();if(!isAdmin)return toast('هذه الخاصية للمدير فقط');let d=Object.fromEntries(new FormData(e.target));let {error}=await db.from('templates').insert({name:d.name,category:d.category,description:d.description,accent:d.accent,emoji:d.emoji,is_active:true,created_by:user.id});if(error)toast(error.message);else{toast('تم نشر القالب');e.target.reset();renderAdmin();loadTemplates()}};
$('#zipTemplate').onsubmit=async e=>{e.preventDefault();if(!isAdmin)return toast('هذه الخاصية للمدير فقط');let file=e.target.querySelector('input[type=file]').files[0];if(!file)return;try{let zip=await JSZip.loadAsync(file),manifest=zip.file('template.json');if(!manifest)throw Error('يجب أن يحتوي ZIP على template.json');let meta=JSON.parse(await manifest.async('string'));if(!meta.name)throw Error('اسم القالب مفقود');let path=`${user.id}/${Date.now()}-${safeFileName(file.name)}`;let {error:up}=await db.storage.from('template-zips').upload(path,file);if(up)throw up;let {error}=await db.from('template_uploads').insert({name:meta.name,storage_path:path,manifest:meta,status:'pending',uploaded_by:user.id});if(error)throw error;toast('تم رفع الحزمة وإرسالها للمراجعة');e.target.reset()}catch(err){toast('تعذر رفع القالب: '+err.message)}};
async function showGift(slug){if(!db){toast('هذه الهدية تحتاج إعداد قاعدة البيانات.');return}let {data:g,error}=await db.rpc('get_public_gift',{p_slug:slug});if(error||!g){$('#home').innerHTML='<div class="auth-card"><h2>هذه الهدية غير متاحة</h2><p>تحقق من الرابط وحاول مجددًا.</p></div>';return}let t=allTemplates().find(x=>x.id===g.template_key)||allTemplates().find(x=>String(x.id)===String(g.template_id))||defaults[0];let accent=g.accent||t.accent;$('#home').innerHTML=`<article class="gift-preview luxury-gift theme-${esc(t.theme||'custom')} ${g.effects?'effects':''}" style="--gift-accent:${esc(accent)}"><div class="gift-frame"><div class="gift-topline">LUVORA · A GIFT MADE WITH LOVE</div><div class="gift-ornament">${esc(t.emoji||'✧')}</div><div class="gift-recipient">إلى ${esc(g.recipient)}</div><h2>${esc(g.title)}</h2><div class="gift-divider">✧</div><p>${esc(g.message)}</p><div class="gift-signature">بكل المحبة،<br><strong>${esc(g.sender||'شخص يحبك')}</strong></div><div class="media-gallery">${(g.media||[]).map(m=>m.type==='video'?`<video src="${esc(m.url)}" controls playsinline></video>`:`<img src="${esc(m.url)}" alt="صورة الهدية" loading="lazy">`).join('')}</div>${g.music_url?`<audio controls loop src="${esc(g.music_url)}"></audio>`:''}</div></article>`;$('#templates').classList.add('hidden');$('#how').classList.add('hidden');$('#newsFeed')?.classList.add('hidden')}
async function init(){if(db){await refresh();await loadTemplates();db.auth.onAuthStateChange(()=>{setTimeout(()=>refresh(),0)})}else renderTemplates();let slug=new URLSearchParams(location.search).get('gift');if(slug)await showGift(slug)}
init();


/* Arabic / English interface localization */
(()=>{
const translations={
"القوالب":"Templates","كيف تعمل؟":"How it works?","اللغة":"Language","دخول / حسابي":"Sign in / My account",
"اصنع هدية":"Create a gift","اصنع هديتك":"Create your gift","اكتشف القوالب":"Explore templates","اختر بداية الحكاية":"Choose the beginning of your story",
"قوالب مصممة لتناسب كل شعور ومناسبة.":"Templates designed for every feeling and occasion.",
"ثلاث خطوات، وذكرى تدوم":"Three steps, a memory that lasts","اختر التصميم":"Choose a design","ابدأ من قالب يناسب مناسبتك.":"Start with a template that suits your occasion.",
"أضف لمستك":"Add your personal touch","صورك، رسالتك، موسيقاك وتفاصيلك.":"Your photos, message, music, and details.",
"أرسل المفاجأة":"Send the surprise","شارك رابطًا خاصًا مع الشخص المقصود.":"Share a private link with someone special.",
"اصنع هديتك":"Create your gift","إغلاق ×":"Close ×","اسم الشخص":"Recipient's name","اسمك":"Your name",
"عنوان الهدية":"Gift title","رسالتك":"Your message","صور وفيديوهات":"Photos and videos","موسيقى خلفية (ملف صوتي)":"Background music (audio file)",
"لون التصميم":"Design color","قلوب وتأثيرات متحركة":"Animated hearts and effects","حفظ وإنشاء الرابط ✦":"Save and create link ✦",
"سجّل الدخول لحفظ الهدية على حسابك.":"Sign in to save your gift to your account.",
"البريد الإلكتروني":"Email address","كلمة المرور":"Password","حسابك، وهداياك":"Your account and gifts",
"ليس لديك حساب؟ أنشئ حسابًا":"Don't have an account? Sign up","لديك حساب؟ سجّل الدخول":"Already have an account? Sign in",
"إعادة إرسال رابط التأكيد":"Resend confirmation link","لوحة هداياي":"My gifts","تسجيل الخروج":"Sign out",
"لوحة الإدارة":"Admin dashboard","إنشاء قالب بصري":"Create a visual template","اسم القالب":"Template name","التصنيف":"Category",
"حب":"Love","عيد ميلاد":"Birthday","صداقة":"Friendship","مناسبات":"Occasions","ذكريات":"Memories",
"امتنان":"Gratitude","إنجاز":"Achievement","عائلة":"Family","مولود جديد":"New baby","ذكرى سنوية":"Anniversary",
"تشجيع":"Encouragement","وصف قصير":"Short description","رمز تعبيري":"Emoji","نشر القالب":"Publish template",
"رفع حزمة قالب ZIP":"Upload a ZIP template package",
"ارفع ملف ZIP يحتوي على template.json مع بيانات القالب. ستُحفظ الحزمة للمراجعة قبل تفعيلها.":"Upload a ZIP file containing template.json with the template details. The package will be saved for review before activation.",
"ملف القالب":"Template file","رفع الحزمة للمراجعة":"Submit package for review","القوالب المنشورة":"Published templates",
"صُنعت لتبقى المشاعر قريبة.":"Made to keep feelings close.",
"إلى شخص":"To someone","اكتب رسالتك لتظهر هنا...":"Your message will appear here...",
"شخص مميز":"Someone special","شخص يحبك":"Someone who loves you","بكل المحبة،":"With love,",
"تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده. إذا لم تصلك الرسالة، يمكنك طلب رابط جديد.":"Your account has been created. Check your email to confirm it. If you don't receive the message, you can request a new link.",
"هذا البريد الإلكتروني مسجّل بالفعل. سجّل الدخول إلى حسابك أو استخدم بريدًا إلكترونيًا آخر.":"This email is already registered. Sign in or use another email address.",
"تعذر إرسال الرابط: ":"Unable to send the link: ","تم إرسال رابط تأكيد جديد. تحقق من صندوق الوارد والرسائل غير المرغوب فيها.":"A new confirmation link has been sent. Check your inbox and spam folder.",
"جارٍ إرسال الرابط...":"Sending link...","يمكنك طلب رابط جديد بعد 45 ثانية":"You can request another link in 45 seconds",
"جارٍ المعالجة...":"Processing...","أنشئ حساب Luvora":"Create your Luvora account","إنشاء حساب":"Create account","دخول":"Sign in",
"مرحبًا بك في Luvora":"Welcome to Luvora","تم تسجيل الخروج":"You have signed out","تم حفظ الهدية ونسخ رابطها":"Gift saved and link copied",
"سجّل الدخول أولًا لحفظ الهدية.":"Please sign in first to save your gift.",
"تعذر الحفظ:":"Unable to save:","تم نسخ الرابط":"Link copied","هل تريد حذف هذه الهدية؟":"Do you want to delete this gift?",
"لم تنشئ أي هدايا بعد.":"You haven't created any gifts yet.","هذه الخاصية للمدير فقط":"This feature is for administrators only",
"تم نشر القالب":"Template published","لا توجد قوالب إضافية.":"No additional templates.",
"تم رفع الحزمة وإرسالها للمراجعة":"Package uploaded and submitted for review","تعذر رفع القالب:":"Unable to upload template:",
"يجب أن يحتوي ZIP على template.json":"The ZIP file must contain template.json","اسم القالب مفقود":"Template name is missing",
"هذه الهدية تحتاج إعداد قاعدة البيانات.":"This gift requires database configuration.",
"هذه الهدية غير متاحة":"This gift is unavailable","تحقق من الرابط وحاول مجددًا.":"Check the link and try again.",
"لحظاتك، بتصميمك، وبرابطك الخاص":"Your moments, your design, your private link",
"رسالة عشق ملكية":"A Royal Love Letter","رسالة رومانسية بلمسات ذهبية وورود ناعمة.":"A romantic letter with golden details and delicate roses.",
"ليلة عيد الميلاد":"Birthday Night","احتفال أنيق بسماء ليلية ونجوم ذهبية.":"An elegant celebration beneath a night sky with golden stars.",
"امتنان من القلب":"Gratitude from the Heart","بطاقة راقية تقول شكرًا بطريقة لا تُنسى.":"An elegant card that says thank you in an unforgettable way.",
"وعد في منتصف الليل":"A Midnight Promise","حكاية هادئة بألوان الليل والفضة.":"A quiet story in midnight and silver tones.",
"إنجاز يستحق الذهب":"A Golden Achievement","احتفل بالنجاح بتصميم ذهبي مهيب.":"Celebrate success with a majestic golden design.",
"إلى أغلى قلب":"To the Dearest Heart","دفء وحنان في تصميم كريمي فاخر.":"Warmth and tenderness in a luxurious cream design.",
"رفيق الدرب":"A Friend Along the Way","هدية أنيقة لصديق شاركك الطريق.":"An elegant gift for a friend who shared your journey.",
"معرض الذكريات":"Memory Gallery","مساحة فنية تجمع الصور واللحظات.":"An artistic space for photos and moments.",
"قدوم ملاك صغير":"A Little Angel Arrives","تهنئة رقيقة بألوان هادئة ونجوم صغيرة.":"A sweet greeting in soft colors and tiny stars.",
"حكاية إلى الأبد":"A Story Forever","تصميم كلاسيكي يحكي قصة لا تنتهي.":"A classic design that tells an endless story.",
"نور وبركة":"Light and Blessings","تهنئة مشرقة بزخارف هندسية راقية.":"A bright greeting with elegant geometric patterns.",
"فخورون بك":"Proud of You","رسالة دعم أنيقة تليق بإنجازك.":"An elegant message of support worthy of your achievement.",
"اكتشف التصميم ←":"Explore design ←","قالب مميز":"Special template",
"إلى من تحب":"To someone you love","من...":"From...","أنت أجمل صدفة":"You're the loveliest coincidence",
"بعض الأشخاص هدايا بحد ذاتهم.":"Some people are gifts themselves.",
"إلى شخص يجعل العالم أجمل":"To someone who makes the world more beautiful",
"أكمل إعداد Supabase أولًا من ملف config.js ثم أعد نشر الموقع.":"Configure Supabase in config.js first, then redeploy the website.",
"هذه الهدية غير متاحة":"This gift is unavailable","نسخ الرابط":"Copy link","حذف":"Delete","إخفاء":"Hide","نشر":"Publish",
"مخفي":"Hidden","منشور":"Published","ADMIN":"ADMIN","إلى ":"To "
};
const attrs=["placeholder","aria-label","title"];
let current="ar";
function translateTextNode(node,lang){
 const raw=node.nodeValue,trim=raw.trim();if(!trim)return;
 if(lang==="en"&&translations[trim])node.nodeValue=raw.replace(trim,translations[trim]);
 else if(lang==="ar"&&reverse[trim])node.nodeValue=raw.replace(trim,reverse[trim]);
}
Object.assign(translations,{
"ملفي الشخصي":"My Profile","عرض بروفايلي":"View my profile","الجنس":"Gender","اختر الجنس":"Choose gender","ذكر":"Male","أنثى":"Female","مرحباً بك في Luvora":"Welcome to Luvora","أضف نبذة قصيرة تعرّف بك.":"Add a short bio about yourself.","تخصيص ملفك الشخصي":"Customize your profile","اجعل صفحتك تعكس شخصيتك.":"Make your profile reflect your personality.","كيف نعرض اسمك؟":"How should we display your name?","نبذة عنك":"About you","اكتب شيئاً جميلاً عنك...":"Write a little about yourself...","صورتك الشخصية":"Your profile picture","اختر صورة من جهازك.":"Choose a photo from your device.","حفظ الملف الشخصي ✦":"Save profile ✦","صفحتي وروابطي":"My links page","تسجيل الخروج":"Sign out","YOUR LUVORA PROFILE":"YOUR LUVORA PROFILE",
"لا تُنسى.":"Unforgettable.","حوّل مشاعرك وصورك وأغنيتك المفضلة إلى تجربة رقمية شخصية تُهدى لمن تحب.":"Turn your feelings, photos, and favorite song into a personal digital experience for someone you love.",
"قوالب":"Templates","هدية تصنع ذكرى":"A gift that makes a memory","A LITTLE MAGIC, MADE BY YOU":"A LITTLE MAGIC, MADE BY YOU",
"THE GIFT COLLECTION":"THE GIFT COLLECTION","SIMPLE AS A SMILE":"SIMPLE AS A SMILE","YOUR CREATION":"YOUR CREATION",
"LIVE PREVIEW":"LIVE PREVIEW","FOR SOMEONE SPECIAL":"FOR SOMEONE SPECIAL","with love":"with love",
"لحظاتك، بتصميمك، وبرابطك الخاص":"Your moments, your design, your private link",
"رسالة عشق ملكية":"A Royal Love Letter","رسالة رومانسية بلمسات ذهبية وورود ناعمة.":"A romantic letter with golden details and delicate roses.",
"ليلة عيد الميلاد":"Birthday Night","احتفال أنيق بسماء ليلية ونجوم ذهبية.":"An elegant celebration beneath a night sky with golden stars.",
"امتنان من القلب":"Gratitude from the Heart","بطاقة راقية تقول شكرًا بطريقة لا تُنسى.":"An elegant card that says thank you in an unforgettable way.",
"وعد في منتصف الليل":"A Midnight Promise","حكاية هادئة بألوان الليل والفضة.":"A quiet story in midnight and silver tones.",
"إنجاز يستحق الذهب":"A Golden Achievement","احتفل بالنجاح بتصميم ذهبي مهيب.":"Celebrate success with a majestic golden design.",
"إلى أغلى قلب":"To the Dearest Heart","دفء وحنان في تصميم كريمي فاخر.":"Warmth and tenderness in a luxurious cream design.",
"رفيق الدرب":"A Friend Along the Way","هدية أنيقة لصديق شاركك الطريق.":"An elegant gift for a friend who shared your journey.",
"معرض الذكريات":"Memory Gallery","مساحة فنية تجمع الصور واللحظات.":"An artistic space for photos and moments.",
"قدوم ملاك صغير":"A Little Angel Arrives","تهنئة رقيقة بألوان هادئة ونجوم صغيرة.":"A sweet greeting in soft colors and tiny stars.",
"حكاية إلى الأبد":"A Story Forever","تصميم كلاسيكي يحكي قصة لا تنتهي.":"A classic design that tells an endless story.",
"نور وبركة":"Light and Blessings","تهنئة مشرقة بزخارف هندسية راقية.":"A bright greeting with elegant geometric patterns.",
"فخورون بك":"Proud of You","رسالة دعم أنيقة تليق بإنجازك.":"An elegant message of support worthy of your achievement.",
"العربية":"Arabic","English":"English",
"البريد الإلكتروني":"Email address","كلمة المرور":"Password",
"اسم الشخص":"Recipient's name","اسمك":"Your name","عنوان الهدية":"Gift title","رسالتك":"Your message",
"صور وفيديوهات":"Photos and videos","موسيقى خلفية (ملف صوتي)":"Background music (audio file)",
"لون التصميم":"Design color","إغلاق ×":"Close ×",
"اكتب شيئًا من القلب...":"Write something from the heart...",
"إلى شخص يجعل العالم أجمل":"To someone who makes the world more beautiful",
"بعض الأشخاص هدايا بحد ذاتهم.":"Some people are gifts themselves.",
"قوالب مصممة لتناسب كل شعور ومناسبة.":"Templates designed for every feeling and occasion.",
"اختر بداية الحكاية":"Choose the beginning of your story",
"صُنعت لتبقى المشاعر قريبة.":"Made to keep feelings close."
});
Object.assign(translations,{
"صفحتي وروابطي":"My Links Page","الصورة الشخصية":"Profile picture","اختر صورة من معرضك — سيتم رفع الملف الأصلي دون ضغط أو تقليل الجودة.":"Choose an image from your gallery — the original file will be uploaded without compression or quality loss.","لم يتم اختيار صورة جديدة":"No new image selected","الصورة الحالية محفوظة":"Current image is saved","جاهزة للرفع: ":"Ready to upload: ","تم رفع الصورة الأصلية وحفظها بجودتها الكاملة":"Original image uploaded and saved at full quality","اختر صورة بصيغة JPG أو PNG أو WEBP أو GIF.":"Choose a JPG, PNG, WEBP, or GIF image.","حجم الصورة أكبر من الحد المسموح (50 ميغابايت).":"Image exceeds the 50 MB limit.","أنشئ روابطك":"Create your links","MY PERSONAL SPACE":"MY PERSONAL SPACE","عرض بروفايلي":"View my profile","اختر الجنس":"Choose gender","ذكر":"Male","أنثى":"Female","اجمع روابطك في صفحة واحدة أنيقة وشاركها مع الجميع.":"Collect your links on one elegant page and share it with everyone.",
"اسم المستخدم للرابط":"Page username","الاسم الظاهر":"Display name","نبذة قصيرة":"Short bio","اكتب نبذة عنك...":"Write a short bio...",
"رابط الصورة الشخصية":"Profile image URL","لون/طابع الصفحة":"Page theme","ليلي":"Midnight","وردي":"Rose","محيطي":"Ocean","كريمي":"Cream",
"شكل الأزرار":"Button style","مستدير":"Rounded","كبسولة":"Pill","إطار":"Outline","روابطك":"Your links","＋ إضافة رابط":"+ Add link",
"نشر الصفحة وجعلها متاحة للجميع":"Publish this page and make it public","حفظ التعديلات ✦":"Save changes ✦",
"لم تُنشر الصفحة بعد":"Your page is not published yet","معاينة مباشرة":"Live preview","اسم الرابط":"Link title","حذف":"Delete",
"سجّل الدخول أولاً لإنشاء صفحة الروابط.":"Sign in first to create your links page.",
"اسم الرابط يجب أن يكون 3 إلى 30 حرفاً إنجليزياً أو رقماً أو شرطة.":"The page username must be 3–30 characters using English letters, numbers, or hyphens.",
"تأكد من كتابة اسم صحيح ورابط يبدأ بـ https:// أو http:// لكل زر.":"Enter a title and a valid http:// or https:// URL for every link.",
"تم حفظ ونشر صفحة الروابط!":"Your links page has been saved and published!","تم حفظ التعديلات كمسودة.":"Your changes have been saved as a draft.",
"تعذر تحميل صفحة الروابط: ":"Could not load your links page: ","تعذر الحفظ: ":"Could not save: ",
"الصفحة غير متاحة":"This page is unavailable","تحقق من الرابط وحاول مجدداً.":"Check the link and try again."
});

const reverse=Object.fromEntries(Object.entries(translations).map(([a,b])=>[b,a]));
function walk(root,lang){
 if(root.nodeType===Node.TEXT_NODE){translateTextNode(root,lang);return}
 if(root.nodeType!==Node.ELEMENT_NODE)return;
 if(root.matches?.("input,textarea") && root.value && root.dataset.originalValue===undefined)root.dataset.originalValue=root.value;
 for(const attr of attrs){const val=root.getAttribute?.(attr);if(!val)continue;if(lang==="en"&&translations[val])root.setAttribute(attr,translations[val]);else if(lang==="ar"&&reverse[val])root.setAttribute(attr,reverse[val]);}
 if(root.tagName==="OPTION"){const val=root.textContent.trim();if(lang==="en"&&translations[val])root.textContent=translations[val];else if(lang==="ar"&&reverse[val])root.textContent=reverse[val];}
 for(const child of [...root.childNodes])walk(child,lang);
}
function applyLanguage(lang,save=true){
 current=lang==="en"?"en":"ar";
 document.documentElement.lang=current;document.documentElement.dir=current==="ar"?"rtl":"ltr";
 document.body.classList.toggle("lang-en",current==="en");
 walk(document.body,current);
 const picker=document.getElementById("languageSelect");if(picker&&picker.value!==current)picker.value=current;
 if(save)try{localStorage.setItem("luvora-language",current)}catch(e){}
 document.title=current==="en"?"Luvora — A gift that makes a memory":"Luvora — هدية تصنع ذكرى";
}
const picker=document.getElementById("languageSelect");
let saved="ar";try{saved=localStorage.getItem("luvora-language")||"ar"}catch(e){}
if(picker)picker.addEventListener("change",()=>applyLanguage(picker.value));
const observer=new MutationObserver(records=>{for(const r of records){if(r.type==="childList")r.addedNodes.forEach(n=>{if(n.nodeType===Node.ELEMENT_NODE)walk(n,current);else if(n.nodeType===Node.TEXT_NODE)translateTextNode(n,current)})}});
observer.observe(document.body,{childList:true,subtree:true});
applyLanguage(saved,false);
})();
