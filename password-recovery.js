/* Luvora password recovery: email OTP + secure password update. */
(()=>{
 const form=document.getElementById('authForm');
 if(!form || !db) return;
 const emailInput=form.querySelector('input[name="email"]');
 const passwordLabel=form.querySelector('input[name="password"]')?.closest('label');
 if(!passwordLabel) return;
 const forgot=document.createElement('button');
 forgot.type='button'; forgot.id='forgotPasswordBtn'; forgot.className='text-btn';
 forgot.textContent='هل نسيت كلمة المرور؟';
 forgot.style.cssText='align-self:flex-start;padding:0;margin-top:2px';
 passwordLabel.insertAdjacentElement('afterend',forgot);
 const msg=document.getElementById('authMsg');
 let recoveryEmail='';
 const panel=document.createElement('div');
 panel.id='passwordRecoveryPanel';
 panel.className='form-card hidden';
 panel.style.cssText='max-width:440px;margin:16px auto 0;gap:12px';
 panel.innerHTML='<h3 style="margin:0">استعادة كلمة المرور</h3><p class="muted small" id="recoveryHint">أدخل بريدك الإلكتروني المسجل لإرسال رمز تحقق من 8 أرقام.</p><label id="recoveryEmailWrap">البريد الإلكتروني<input id="recoveryEmail" type="email" autocomplete="email" required></label><label class="hidden" id="recoveryCodeWrap">رمز التحقق<input id="recoveryCode" inputmode="numeric" autocomplete="one-time-code" maxlength="8" pattern="[0-9]{8}" placeholder="12345678"></label><label class="hidden" id="recoveryNewWrap">كلمة المرور الجديدة<input id="recoveryNewPassword" type="password" minlength="8" autocomplete="new-password"></label><label class="hidden" id="recoveryConfirmWrap">تأكيد كلمة المرور<input id="recoveryConfirmPassword" type="password" minlength="8" autocomplete="new-password"></label><button type="button" class="btn" id="recoveryAction">إرسال رمز التحقق</button><button type="button" class="text-btn" id="recoveryCancel">العودة إلى تسجيل الدخول</button><p class="muted small" id="recoveryMsg" role="status"></p>';
 const authCard=form.closest('.auth-card');
 authCard.appendChild(panel);
 const $=id=>document.getElementById(id);
 const recoveryCodeInput=document.getElementById('recoveryCode');
 recoveryCodeInput.maxLength=8;
 recoveryCodeInput.setAttribute('maxlength','8');
 recoveryCodeInput.setAttribute('pattern','[0-9]{8}');
 recoveryCodeInput.addEventListener('input',()=>{recoveryCodeInput.value=recoveryCodeInput.value.replace(/\\D/g,'').slice(0,8)});
 let stage='email';
 function setStage(next){
  stage=next;
  $('recoveryEmailWrap').classList.toggle('hidden',next!=='email');
  $('recoveryCodeWrap').classList.toggle('hidden',next==='email');
  $('recoveryNewWrap').classList.toggle('hidden',next!=='password');
  $('recoveryConfirmWrap').classList.toggle('hidden',next!=='password');
  $('recoveryAction').textContent=next==='email'?'إرسال رمز التحقق':next==='code'?'التحقق من الرمز':'حفظ كلمة المرور الجديدة';
  $('recoveryHint').textContent=next==='email'?'أدخل بريدك الإلكتروني المسجل لإرسال رمز تحقق من 8 أرقام.':next==='code'?'أدخل الرمز الذي وصلك عبر البريد الإلكتروني.':'أنشئ كلمة مرور جديدة لا تقل عن 8 أحرف.';
  $('recoveryMsg').textContent='';
 }
 forgot.addEventListener('click',()=>{
  if(!emailInput.value.trim()){emailInput.focus();msg.textContent='أدخل بريدك الإلكتروني أولاً.';return}
  $('recoveryEmail').value=emailInput.value.trim();
  panel.classList.remove('hidden');setStage('email');$('recoveryEmail').focus();
 });
 $('recoveryCancel').addEventListener('click',()=>{panel.classList.add('hidden');setStage('email')});
 $('recoveryAction').addEventListener('click',async()=>{
  const btn=$('recoveryAction'),out=$('recoveryMsg');
  btn.disabled=true;out.textContent='جارٍ المعالجة...';
  try{
   if(stage==='email'){
    recoveryEmail=$('recoveryEmail').value.trim();
    if(!recoveryEmail) throw new Error('أدخل بريدك الإلكتروني.');
    const {error}=await db.auth.resetPasswordForEmail(recoveryEmail,{redirectTo:location.origin+'/index.html'});
    if(error) throw error;
    setStage('code');
    out.textContent='إذا كان البريد مرتبطاً بحساب، فسيصلك رمز تحقق. افحص الوارد والرسائل غير المرغوب فيها.';
   }else if(stage==='code'){
    const token=$('recoveryCode').value.trim();
    if(!/^[0-9]{8}$/.test(token)) throw new Error('أدخل رمزاً صحيحاً من 8 أرقام.');
    const {error}=await db.auth.verifyOtp({email:recoveryEmail,token,type:'recovery'});
    if(error) throw error;
    setStage('password');
    out.textContent='تم التحقق من الرمز. أدخل كلمة المرور الجديدة.';
   }else{
    const password=$('recoveryNewPassword').value,confirm=$('recoveryConfirmPassword').value;
    if(password.length<8) throw new Error('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');
    if(password!==confirm) throw new Error('كلمتا المرور غير متطابقتين.');
    const {error}=await db.auth.updateUser({password});
    if(error) throw error;
    out.textContent='تم تغيير كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.';
    $('recoveryAction').classList.add('hidden');
    $('recoveryCancel').textContent='العودة لتسجيل الدخول';
   }
  }catch(error){out.textContent=error?.message||'تعذر إكمال العملية. حاول مجدداً.'}
  finally{btn.disabled=false}
 });
})();
