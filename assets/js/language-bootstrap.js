/* Apply the saved language direction before page styles and layout render. */
(()=> {
 let language="ar";
 try { language=localStorage.getItem("luvora-language")==="en"?"en":"ar"; } catch(e) {}
 const root=document.documentElement;
 root.lang=language;
 root.dir=language==="en"?"ltr":"rtl";
 root.classList.toggle("lang-en",language==="en");
  document.addEventListener('error', event => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    const fallback = image.dataset.luvoraImageFallback;
    if (fallback === 'next') { image.hidden = true; if (image.nextElementSibling) image.nextElementSibling.hidden = false; }
    else if (fallback === 'hide') image.hidden = true;
  }, true);
  window.luvoraToast = window.luvoraToast || ((message) => {
    const text = String(message ?? '').trim();
    const known = [
      [/duplicate key|unique constraint/i, 'هذه العملية موجودة بالفعل.'],
      [/row-level security|permission denied|not allowed/i, 'ليست لديك صلاحية لتنفيذ هذا الإجراء.'],
      [/jwt.*expired|session.*expired/i, 'انتهت جلسة الدخول. سجّل الدخول مجدداً.'],
      [/failed to fetch|network request failed|fetch failed/i, 'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت.'],
      [/payload too large|file size.*exceed/i, 'حجم الملف أكبر من الحد المسموح.']
    ];
    const translated = known.find(([pattern]) => pattern.test(text))?.[1];
    let toast = document.getElementById('luvora-global-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'luvora-global-toast';
      toast.className = 'luvora-global-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.append(toast);
    }
    toast.textContent = translated || text || 'حدث خطأ غير متوقع. حاول مجدداً.';
    toast.classList.add('is-visible');
    clearTimeout(window.__luvoraToastTimeout);
    window.__luvoraToastTimeout = setTimeout(() => toast.classList.remove('is-visible'), 3200);
  });
})();
