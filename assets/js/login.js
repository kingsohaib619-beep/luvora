(()=>{'use strict';
const cfg=window.LUVORA_CONFIG||{};
const db=window.supabase&&cfg.SUPABASE_URL&&cfg.SUPABASE_ANON_KEY?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
const $=id=>document.getElementById(id);
const translations={
 ar:{welcome:'مرحباً بعودتك',subtitle:'سجّل الدخول إلى حسابك في Luvora',signup:'إنشاء حساب جديد',signupSub:'أنشئ حسابك وابدأ مشاركة لحظاتك',login:'تسجيل الدخول',email:'البريد الإلكتروني',password:'كلمة المرور',remember:'تذكرني',forgot:'نسيت كلمة المرور؟',google:'المتابعة باستخدام Google',apple:'المتابعة باستخدام Apple',or:'أو تابع باستخدام',noAccount:'ليس لديك حساب؟',create:'إنشاء حساب',haveAccount:'لديك حساب بالفعل؟',resend:'إعادة إرسال رابط التأكيد',username:'اسم المستخدم (اختياري)',usernamePlaceholder:'اسم المستخدم (اختياري)',emailRequired:'أدخل بريدك الإلكتروني الصحيح.',passwordRequired:'أدخل كلمة المرور.',working:'جارٍ تسجيل الدخول...',workingSignup:'جارٍ إنشاء الحساب...',success:'مرحباً بك في Luvora ✨',created:'تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده.',resent:'تم إرسال رابط تأكيد جديد. تحقق من بريدك الوارد والرسائل غير المرغوب فيها.',forgotSent:'إذا كان البريد مرتبطاً بحساب، فسيصلك رابط استعادة كلمة المرور.',forgotPrompt:'أدخل بريدك الإلكتروني أولاً.',resetWorking:'جارٍ إرسال رابط الاستعادة...',resetTitle:'استعادة كلمة المرور',resetCancel:'إلغاء',error:'تعذر إتمام العملية: ',config:'تعذر الاتصال بخدمة تسجيل الدخول. حاول لاحقاً.',usernameError:'اسم المستخدم يجب أن يتكون من 3 إلى 20 حرفاً أو رقماً أو _',usernameTaken:'اسم المستخدم مستخدم بالفعل.',oauthError:'تعذر بدء تسجيل الدخول بهذه الخدمة: ',googleStart:'جارٍ فتح Google...',appleStart:'جارٍ فتح Apple...',invalidCredentials:'البريد الإلكتروني أو كلمة المرور غير صحيحة.'},
 en:{welcome:'Welcome Back',subtitle:'Sign in to your Luvora account',signup:'Create your account',signupSub:'Create an account and start sharing moments',login:'Sign In',email:'Email address',password:'Password',remember:'Remember me',forgot:'Forgot password?',google:'Continue with Google',apple:'Continue with Apple',or:'or continue with',noAccount:'Don’t have an account?',create:'Create Account',haveAccount:'Already have an account?',resend:'Resend confirmation email',username:'Username (optional)',usernamePlaceholder:'Username (optional)',emailRequired:'Enter a valid email address.',passwordRequired:'Enter your password.',working:'Signing in...',workingSignup:'Creating account...',success:'Welcome to Luvora ✨',created:'Your account has been created. Check your email to confirm it.',resent:'A new confirmation email has been sent. Check your inbox and spam folder.',forgotSent:'If an account exists for this email, a password recovery link will arrive shortly.',forgotPrompt:'Enter your email address first.',resetWorking:'Sending recovery link...',resetTitle:'Password recovery',resetCancel:'Cancel',error:'Unable to complete: ',config:'Unable to connect to the sign-in service. Please try again later.',usernameError:'Username must be 3–20 characters using letters, numbers, or _',usernameTaken:'That username is already taken.',oauthError:'Unable to start sign-in with this provider: ',googleStart:'Opening Google...',appleStart:'Opening Apple...',invalidCredentials:'Email or password is incorrect.'}
};
let lang=(()=>{try{return localStorage.getItem('luvora-language')==='en'?'en':'ar'}catch(e){return'ar'}})();
let mode='login',pendingEmail='';
const t=key=>translations[lang][key]||key;
function message(text,type=''){const el=$('loginMessage');el.textContent=text||'';el.className='login-message'+(type?' is-'+type:'')}
function setLanguage(next,save=true){
 lang=next==='en'?'en':'ar';document.documentElement.lang=lang;document.documentElement.dir=lang==='en'?'ltr':'rtl';
 document.querySelectorAll('[data-ar][data-en]').forEach(el=>el.textContent=el.dataset[lang]);
 document.querySelectorAll('[data-ar-placeholder][data-en-placeholder]').forEach(el=>el.placeholder=el.dataset[lang+'Placeholder']);
 $('loginLanguage').value=lang;
 if(save){try{localStorage.setItem('luvora-language',lang)}catch(e){}}
 document.title=lang==='ar'?'تسجيل الدخول — Luvora':'Sign in — Luvora';
 $('loginEmail').setAttribute('aria-label',t('email'));$('loginPassword').setAttribute('aria-label',t('password'));
 $('togglePassword').title=lang==='ar'?'إظهار كلمة المرور':'Show password';
}
function setMode(next){
 mode=next;message('');$('resendConfirmation').classList.add('hidden');
 const signup=mode==='signup';
 $('loginTitle').textContent=signup?t('signup'):t('welcome');
 $('loginSubtitle').textContent=signup?t('signupSub'):t('subtitle');
 $('loginSubmit').querySelector('span').textContent=signup?t('create'):t('login');
 $('signupPrompt').querySelector('span').textContent=signup?t('haveAccount'):t('noAccount');
 $('showSignup').textContent=signup?t('login'):t('create');
 $('showSignup').dataset.mode=signup?'login':'signup';
 $('forgotPassword').classList.toggle('hidden',signup);
 $('googleLogin').querySelector('span').textContent=t('google');
 $('appleLogin').querySelector('span').textContent=t('apple');
 $('loginEmail').autocomplete=signup?'email':'username';
 $('loginPassword').autocomplete=signup?'new-password':'current-password';
 let username=$('signupUsername');
 if(signup&&!username){
  const label=document.createElement('label');label.className='login-field';label.id='signupUsernameField';
  label.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg><input id="signupUsername" name="username" maxlength="20" minlength="3" autocomplete="username" placeholder="'+t('usernamePlaceholder')+'">';
  $('loginForm').insertBefore(label,$('loginEmail').closest('.login-field'));
 }else if(!signup&&$('signupUsernameField'))$('signupUsernameField').remove();
}
$('loginLanguage').addEventListener('change',e=>setLanguage(e.target.value));
$('showSignup').addEventListener('click',()=>setMode(mode==='login'?'signup':'login'));
$('togglePassword').addEventListener('click',()=>{
 const input=$('loginPassword'),show=input.type==='password';input.type=show?'text':'password';$('togglePassword').classList.toggle('is-visible',show);
 $('togglePassword').setAttribute('aria-label',show?(lang==='ar'?'إخفاء كلمة المرور':'Hide password'):(lang==='ar'?'إظهار كلمة المرور':'Show password'));
});
$('rememberEmail').checked=(()=>{try{return localStorage.getItem('luvora-remember-email')==='1'}catch(e){return false}})();
try{if(localStorage.getItem('luvora-remember-email')==='1')$('loginEmail').value=localStorage.getItem('luvora-saved-email')||''}catch(e){}
$('rememberEmail').addEventListener('change',()=>{try{localStorage.setItem('luvora-remember-email',$('rememberEmail').checked?'1':'0');if(!$('rememberEmail').checked)localStorage.removeItem('luvora-saved-email')}catch(e){}});
$('loginForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!db){message(t('config'),'error');return}
 const email=$('loginEmail').value.trim(),password=$('loginPassword').value,btn=$('loginSubmit');
 if(!email){message(t('emailRequired'),'error');$('loginEmail').focus();return}
 if(!password){message(t('passwordRequired'),'error');$('loginPassword').focus();return}
 btn.disabled=true;btn.querySelector('span').textContent=mode==='login'?t('working'):t('workingSignup');message('');
 try{
  let result;
  if(mode==='signup'){
   const username=($('signupUsername')?.value||'').trim().toLowerCase();
   if(username){
    if(!/^[a-z0-9_]{3,20}$/.test(username))throw new Error(t('usernameError'));
    let available;const check=await db.rpc('is_username_available',{p_username:username});
    if(check.error){const lookup=await db.from('public_profiles').select('id').eq('username',username).maybeSingle();if(lookup.error)throw lookup.error;available=!lookup.data}else available=check.data;
    if(!available)throw new Error(t('usernameTaken'));
   }
   result=await db.auth.signUp({email,password,options:{data:{username:username||('luv_'+crypto.randomUUID().replaceAll('-','').slice(0,8)),display_name:username||email.split('@')[0]},emailRedirectTo:location.origin+'/login.html'}});
  }else result=await db.auth.signInWithPassword({email,password});
  if(result.error)throw result.error;
  if(mode==='signup'&&!result.data.session){pendingEmail=email;message(t('created'),'success');$('resendConfirmation').classList.remove('hidden');return}
  if($('rememberEmail').checked){try{localStorage.setItem('luvora-saved-email',email)}catch(e){}}
  message(t('success'),'success');location.replace('profile.html');
 }catch(err){let text=err?.message||String(err);if(/invalid login credentials/i.test(text))text=t('invalidCredentials');message(t('error')+text,'error')}
 finally{btn.disabled=false;btn.querySelector('span').textContent=mode==='signup'?t('create'):t('login')}
});
$('resendConfirmation').addEventListener('click',async()=>{
 if(!db||!pendingEmail)return;const btn=$('resendConfirmation');btn.disabled=true;
 try{const {error}=await db.auth.resend({type:'signup',email:pendingEmail,options:{emailRedirectTo:location.origin+'/login.html'}});if(error)throw error;message(t('resent'),'success')}
 catch(err){message(t('error')+(err.message||''),'error')}finally{btn.disabled=false}
});
$('forgotPassword').addEventListener('click',async()=>{
 if(!db){message(t('config'),'error');return}
 const email=$('loginEmail').value.trim();if(!email){message(t('forgotPrompt'),'error');$('loginEmail').focus();return}
 const btn=$('forgotPassword');btn.disabled=true;message(t('resetWorking'));
 try{const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/index.html'});if(error)throw error;message(t('forgotSent'),'success')}
 catch(err){message(t('error')+(err.message||''),'error')}finally{btn.disabled=false}
});
async function oauth(provider,button){
 if(!db){message(t('config'),'error');return}
 button.disabled=true;message(provider==='google'?t('googleStart'):t('appleStart'));
 try{const {error}=await db.auth.signInWithOAuth({provider,options:{redirectTo:location.origin+'/profile.html'}});if(error)throw error}
 catch(err){message(t('oauthError')+(err.message||''),'error');button.disabled=false}
}
$('googleLogin').addEventListener('click',()=>oauth('google',$('googleLogin')));
$('appleLogin').addEventListener('click',()=>oauth('apple',$('appleLogin')));
setLanguage(lang,false);setMode('login');
if(!db)message(t('config'),'error');
})();