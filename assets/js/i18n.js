/* Shared Arabic / English localization for standalone Luvora pages */
(()=>{
const T={
"اللغة":"Language","اختر اللغة":"Choose language","العربية":"Arabic","العودة للرئيسية":"Back to home","تسجيل الخروج":"Sign out","بروفايلي":"My profile","YOUR LUVORA PROFILE":"YOUR LUVORA PROFILE","الصورة الشخصية":"Profile picture","الصورة الافتراضية":"Default avatar","مرحباً بك في Luvora":"Welcome to Luvora","أضف نبذة قصيرة تعرّف بك.":"Add a short bio about yourself.","تخصيص الملف الشخصي":"Customize profile","✎ تخصيص الملف الشخصي":"✎ Customize profile","إخفاء التخصيص":"Hide customization","مساحتك الشخصية في Luvora":"Your personal space on Luvora","تخصيص ملفك الشخصي":"Customize your profile","اجعل صفحتك تعكس شخصيتك.":"Make your page reflect your personality.","Username الخاص بك":"Your username","اسم العرض":"Display name","الجنس":"Gender","اختر الجنس":"Choose gender","ذكر":"Male","أنثى":"Female","نبذة عنك":"About you","اكتب شيئاً جميلاً عنك...":"Write something nice about yourself...","صورتك الشخصية":"Profile picture","اختر صورة من جهازك.":"Choose a photo from your device.","صورة الغلاف":"Cover photo","اختر صورة عريضة للغلاف. سيتم رفع الملف الأصلي دون ضغط.":"Choose a wide cover image. The original file will be uploaded without compression.","3–20 حرفاً إنجليزياً أو رقماً أو _":"3–20 English letters, numbers, or _","حفظ الملف الشخصي ✦":"Save profile ✦","صفحتي وروابطي":"My links page","أغنية الملف الشخصي":"Profile song","ارفع MP3 أو M4A أو AAC أو OGG أو WAV (حتى 15 ميغابايت).":"Upload MP3, M4A, AAC, OGG, or WAV (up to 15 MB).","حذف الأغنية":"Remove song","تشغيل الموسيقى":"Play music","إيقاف الموسيقى":"Pause music","اضغط لتشغيل الأغنية":"Tap to play the song","Profile song":"Profile song","صُنعت لتبقى المشاعر قريبة.":"Made to keep feelings close.","ملف مستخدم — Luvora":"User profile — Luvora","جارٍ تحميل الملف الشخصي...":"Loading profile...","عضو Luvora":"Luvora member","تعذر الاتصال بالخدمة. تحقق من إعداد Supabase.":"Unable to connect. Check your Supabase settings.","تعذر الاتصال بالخدمة.":"Unable to connect to the service.","يجب تسجيل الدخول إلى Luvora لعرض ملفات المستخدمين.":"You must sign in to Luvora to view user profiles.","اسم المستخدم غير صحيح.":"Invalid username.","لم نعثر على مستخدم بهذا الاسم. تأكد من كتابة Username بصورة صحيحة.":"We couldn't find a user with that username. Check the spelling.","جارٍ حفظ التغييرات...":"Saving changes...","تم حفظ ملفك الشخصي بنجاح ✦":"Your profile was saved successfully ✦","تعذر حفظ الملف الشخصي: ":"Unable to save profile: ","تعذر تحميل الملف الشخصي: ":"Unable to load profile: ","تعذر إعداد اسم المستخدم: ":"Unable to set username: ","اختر صورة JPG أو PNG أو WEBP أو GIF.":"Choose a JPG, PNG, WEBP, or GIF image.","اختر صورة غلاف بصيغة JPG أو PNG أو WEBP أو GIF.":"Choose a JPG, PNG, WEBP, or GIF cover image.","حجم الصورة يتجاوز 50 ميغابايت.":"Image exceeds 50 MB.","حجم صورة الغلاف يتجاوز 50 ميغابايت.":"Cover image exceeds 50 MB.","Username يجب أن يكون من 3 إلى 20 حرفاً إنجليزياً أو رقماً أو _":"Username must be 3–20 English letters, numbers, or _","تعذر حفظ الملف الشخصي:":"Unable to save profile:","تعذر الحفظ: ":"Unable to save: "
};
const R=Object.fromEntries(Object.entries(T).map(([a,b])=>[b,a]));
const attrs=["placeholder","aria-label","title","data-i18n-placeholder","data-i18n-title","data-i18n-aria-label"];
let lang="ar";
const originalText=new WeakMap();
const originalAttrs=new WeakMap();

function lookup(value){
 const key=(value||"").trim();
 if(!key)return null;
 return lang==="en"?(T[key]||null):(R[key]||null);
}
function translate(root){
 if(!root)return;
 if(root.nodeType===Node.TEXT_NODE){
  const current=root.nodeValue;
  if(!current.trim())return;
  if(!originalText.has(root))originalText.set(root,current);
  const original=originalText.get(root);
  const trimmed=original.trim();
  const translated=lookup(trimmed);
  if(translated)root.nodeValue=original.replace(trimmed,translated);
  else if(root.nodeValue!==original)root.nodeValue=original;
  return;
 }
 if(root.nodeType!==Node.ELEMENT_NODE)return;
 const key=root.getAttribute("data-i18n");
 if(key){
  if(!root.hasAttribute("data-i18n-original"))root.setAttribute("data-i18n-original",root.textContent);
  const original=root.getAttribute("data-i18n-original");
  const translated=lookup(key)|| (lang==="en"?key:(R[key]||key));
  if(root.children.length===0)root.textContent=translated||original;
 }
 for(const attr of ["placeholder","aria-label","title"]){
  const dataKey=root.getAttribute("data-i18n-"+attr);
  const source=dataKey||root.getAttribute("data-i18n-original-"+attr)||root.getAttribute(attr);
  if(!source)continue;
  if(!root.hasAttribute("data-i18n-original-"+attr))root.setAttribute("data-i18n-original-"+attr,source);
  const translated=lookup(dataKey||source);
  if(translated)root.setAttribute(attr,translated);
  else if(root.getAttribute(attr)!==root.getAttribute("data-i18n-original-"+attr))root.setAttribute(attr,root.getAttribute("data-i18n-original-"+attr));
 }
 if(root.tagName==="OPTION"&&!root.hasAttribute("data-language-option")){
  const value=root.textContent.trim(),translated=lookup(value);
  if(translated)root.textContent=translated;
 }
 [...root.childNodes].forEach(translate);
}
function addGlobalPicker(){
 let picker=document.getElementById("languageSelect");
 if(!picker){
  const label=document.createElement("label");
  label.className="language-picker luv-global-language-picker";
  label.innerHTML='<span aria-hidden="true">文</span><select id="languageSelect" aria-label="Choose language"><option value="ar">العربية</option><option value="en">English</option></select>';
  const target=document.querySelector(".top nav, header nav, .sidebar nav, nav");
  if(target)target.append(label);
  else{label.classList.add("luv-language-floating");document.body.append(label)}
  picker=label.querySelector("select");
 }
 if(picker&&!picker.dataset.luvLanguageBound){
  picker.dataset.luvLanguageBound="1";
  picker.addEventListener("change",()=>apply(picker.value,true));
 }
 return picker;
}
function apply(next,save=true){
 lang=next==="en"?"en":"ar";
 const root=document.documentElement;
 root.lang=lang;
 root.dir=lang==="ar"?"rtl":"ltr";
 root.classList.toggle("lang-en",lang==="en");
 if(document.body)document.body.classList.toggle("lang-en",lang==="en");
 if(save){try{localStorage.setItem("luvora-language",lang)}catch(e){}}
 if(document.body)translate(document.body);
 const picker=document.getElementById("languageSelect");
 if(picker)picker.value=lang;
 window.LuvoraI18n={language:lang,direction:lang==="ar"?"rtl":"ltr",setLanguage:apply,translate};
}
let saved="ar";
try{saved=localStorage.getItem("luvora-language")||"ar"}catch(e){}
apply(saved,false);
if(document.readyState==="loading"){
 document.addEventListener("DOMContentLoaded",()=>{
  addGlobalPicker();
  apply(saved,false);
 },{once:true});
}else{
 addGlobalPicker();
 apply(saved,false);
}
const observer=new MutationObserver(records=>{
 for(const record of records){
  for(const node of record.addedNodes)translate(node);
 }
});
if(document.body)observer.observe(document.body,{childList:true,subtree:true});
window.addEventListener("storage",event=>{
 if(event.key==="luvora-language"&&event.newValue)apply(event.newValue,false);
});
})();
