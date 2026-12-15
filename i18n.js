/* Shared Arabic / English localization for standalone Luvora pages */
(()=>{
const T={
"اللغة":"Language","اختر اللغة":"Choose language","العربية":"Arabic","العودة للرئيسية":"Back to home","تسجيل الخروج":"Sign out","بروفايلي":"My profile","YOUR LUVORA PROFILE":"YOUR LUVORA PROFILE","الصورة الشخصية":"Profile picture","الصورة الافتراضية":"Default avatar","مرحباً بك في Luvora":"Welcome to Luvora","أضف نبذة قصيرة تعرّف بك.":"Add a short bio about yourself.","تخصيص الملف الشخصي":"Customize profile","✎ تخصيص الملف الشخصي":"✎ Customize profile","إخفاء التخصيص":"Hide customization","مساحتك الشخصية في Luvora":"Your personal space on Luvora","تخصيص ملفك الشخصي":"Customize your profile","اجعل صفحتك تعكس شخصيتك.":"Make your page reflect your personality.","Username الخاص بك":"Your username","اسم العرض":"Display name","الجنس":"Gender","اختر الجنس":"Choose gender","ذكر":"Male","أنثى":"Female","نبذة عنك":"About you","اكتب شيئاً جميلاً عنك...":"Write something nice about yourself...","صورتك الشخصية":"Profile picture","اختر صورة من جهازك.":"Choose a photo from your device.","صورة الغلاف":"Cover photo","اختر صورة عريضة للغلاف. سيتم رفع الملف الأصلي دون ضغط.":"Choose a wide cover image. The original file will be uploaded without compression.","3–20 حرفاً إنجليزياً أو رقماً أو _":"3–20 English letters, numbers, or _","حفظ الملف الشخصي ✦":"Save profile ✦","صفحتي وروابطي":"My links page","أغنية الملف الشخصي":"Profile song","ارفع MP3 أو M4A أو AAC أو OGG أو WAV (حتى 15 ميغابايت).":"Upload MP3, M4A, AAC, OGG, or WAV (up to 15 MB).","حذف الأغنية":"Remove song","تشغيل الموسيقى":"Play music","إيقاف الموسيقى":"Pause music","اضغط لتشغيل الأغنية":"Tap to play the song","Profile song":"Profile song","صُنعت لتبقى المشاعر قريبة.":"Made to keep feelings close.","ملف مستخدم — Luvora":"User profile — Luvora","جارٍ تحميل الملف الشخصي...":"Loading profile...","عضو Luvora":"Luvora member","تعذر الاتصال بالخدمة. تحقق من إعداد Supabase.":"Unable to connect. Check your Supabase settings.","تعذر الاتصال بالخدمة.":"Unable to connect to the service.","يجب تسجيل الدخول إلى Luvora لعرض ملفات المستخدمين.":"You must sign in to Luvora to view user profiles.","اسم المستخدم غير صحيح.":"Invalid username.","لم نعثر على مستخدم بهذا الاسم. تأكد من كتابة Username بصورة صحيحة.":"We couldn't find a user with that username. Check the spelling.","جارٍ حفظ التغييرات...":"Saving changes...","تم حفظ ملفك الشخصي بنجاح ✦":"Your profile was saved successfully ✦","تعذر حفظ الملف الشخصي: ":"Unable to save profile: ","تعذر تحميل الملف الشخصي: ":"Unable to load profile: ","تعذر إعداد اسم المستخدم: ":"Unable to set username: ","اختر صورة JPG أو PNG أو WEBP أو GIF.":"Choose a JPG, PNG, WEBP, or GIF image.","اختر صورة غلاف بصيغة JPG أو PNG أو WEBP أو GIF.":"Choose a JPG, PNG, WEBP, or GIF cover image.","حجم الصورة يتجاوز 50 ميغابايت.":"Image exceeds 50 MB.","حجم صورة الغلاف يتجاوز 50 ميغابايت.":"Cover image exceeds 50 MB.","Username يجب أن يكون من 3 إلى 20 حرفاً إنجليزياً أو رقماً أو _":"Username must be 3–20 English letters, numbers, or _","تعذر حفظ الملف الشخصي:":"Unable to save profile:","تعذر الحفظ: ":"Unable to save: "
};
const R=Object.fromEntries(Object.entries(T).map(([a,b])=>[b,a]));
const attrs=["placeholder","aria-label","title"];
let lang="ar";
function translate(root){
 if(root.nodeType===Node.TEXT_NODE){const v=root.nodeValue.trim();if(!v)return;const m=lang==="en"?T[v]:R[v];if(m)root.nodeValue=root.nodeValue.replace(v,m);return}
 if(root.nodeType!==Node.ELEMENT_NODE)return;
 for(const a of attrs){const v=root.getAttribute(a);if(!v)continue;const m=lang==="en"?T[v]:R[v];if(m)root.setAttribute(a,m)}
 if(root.tagName==="OPTION"){const v=root.textContent.trim(),m=lang==="en"?T[v]:R[v];if(m)root.textContent=m}
 [...root.childNodes].forEach(translate);
}
function apply(next,save=true){
 lang=next==="en"?"en":"ar";
 document.documentElement.lang=lang;document.documentElement.dir=lang==="ar"?"rtl":"ltr";
 document.body.classList.toggle("lang-en",lang==="en");
 translate(document.body);
 const picker=document.getElementById("languageSelect");if(picker)picker.value=lang;
 document.title=lang==="en"?(location.pathname.endsWith("profile.html")?"My profile — Luvora":"User profile — Luvora"):(location.pathname.endsWith("profile.html")?"بروفايلي — Luvora":"ملف مستخدم — Luvora");
 if(save){try{localStorage.setItem("luvora-language",lang)}catch(e){}}
}
let saved="ar";try{saved=localStorage.getItem("luvora-language")||"ar"}catch(e){}
const picker=document.getElementById("languageSelect");if(picker)picker.addEventListener("change",()=>apply(picker.value));
const observer=new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>translate(n))));
observer.observe(document.body,{childList:true,subtree:true});
apply(saved,false);
})();