/* Luvora social home: authentication and user search only. Gift/template creation has been retired. */
(()=>{'use strict';
const cfg=window.LUVORA_CONFIG||{},$=s=>document.querySelector(s);
const ready=cfg.SUPABASE_URL?.startsWith('https://')&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.startsWith('YOUR_');
const db=ready&&window.supabase?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
let mode='login',pendingEmail='';
const toast=m=>{const t=$('#toast');if(t){t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2800)}};
const showAuth=()=>{if(!db){location.href='login.html';return}$('#auth')?.classList.remove('hidden');$('#auth')?.scrollIntoView({behavior:'smooth',block:'start'})};
$('#accountBtn')?.addEventListener('click',async()=>{if(!db){location.href='login.html';return}const {data}=await db.auth.getUser();if(data.user)location.href='profile.html';else location.href='login.html'});
$('#luvMobileAccount')?.addEventListener('click',()=>$('#accountBtn')?.click());
$('#closeAuth')?.addEventListener('click',()=>$('#auth')?.classList.add('hidden'));
$('#toggleAuth')?.addEventListener('click',()=>{mode=mode==='login'?'signup':'login';$('#signupUsernameWrap')?.classList.toggle('hidden',mode!=='signup');$('#authTitle').textContent=mode==='login'?'حسابك في Luvora':'أنشئ حساب Luvora';$('#authSubmit').textContent=mode==='login'?'دخول':'إنشاء حساب';$('#toggleAuth').textContent=mode==='login'?'ليس لديك حساب؟ أنشئ حسابًا':'لديك حساب؟ سجّل الدخول';$('#resendConfirmation')?.classList.add('hidden')});
$('#authForm')?.addEventListener('submit',async e=>{e.preventDefault();if(!db){toast('إعداد الاتصال بقاعدة البيانات غير مكتمل.');return}
const fd=new FormData(e.currentTarget),email=String(fd.get('email')||'').trim(),password=String(fd.get('password')||''),username=String(fd.get('username')||'').trim().toLowerCase(),btn=$('#authSubmit');
btn.disabled=true;$('#authMsg').textContent='';
try{
if(mode==='signup'&&username){if(!/^[a-z0-9_]{3,20}$/.test(username))throw Error('اسم المستخدم يجب أن يتكون من 3 إلى 20 حرفاً أو رقماً أو _');
let available;const {data,error}=await db.rpc('is_username_available',{p_username:username});
if(error){const {data:found,error:lookupError}=await db.from('public_profiles').select('id').eq('username',username).maybeSingle();if(lookupError)throw lookupError;available=!found}else available=data;
if(!available)throw Error('اسم المستخدم مستخدم بالفعل.')}
const result=mode==='login'?await db.auth.signInWithPassword({email,password}):await db.auth.signUp({email,password,options:{data:{username:username||('luv_'+crypto.randomUUID().replaceAll('-','').slice(0,8))}}});
if(result.error)throw result.error;
if(mode==='signup'&&!result.data.session){pendingEmail=email;$('#authMsg').textContent='تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده.';$('#resendConfirmation')?.classList.remove('hidden');return}
toast('مرحباً بك في Luvora');location.href='profile.html';
}catch(err){$('#authMsg').textContent='تعذر إتمام العملية: '+(err.message||'حاول مجدداً')}
finally{btn.disabled=false}});
$('#resendConfirmation')?.addEventListener('click',async()=>{if(!db||!pendingEmail)return;const {error}=await db.auth.resend({type:'signup',email:pendingEmail});$('#authMsg').textContent=error?'تعذر إرسال رسالة التأكيد: '+error.message:'أُرسلت رسالة تأكيد جديدة إلى بريدك الإلكتروني.'});
$('#userSearchForm')?.addEventListener('submit',async e=>{e.preventDefault();if(!db){toast('إعداد الاتصال بقاعدة البيانات غير مكتمل.');return}
const username=String($('#userSearchInput')?.value||'').trim().replace(/^@/,'').toLowerCase();if(!/^[a-z0-9_]{3,20}$/.test(username)){toast('اكتب اسم مستخدم صحيحاً.');return}
const {data:{user},error}=await db.auth.getUser();if(error||!user){showAuth();toast('سجّل الدخول للبحث عن المستخدمين.');return}
location.href='profile.html?username='+encodeURIComponent(username)});
})();