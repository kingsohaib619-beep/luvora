/* Luvora theme preference */
(()=>{
 const key='luvora-theme';
 const button=document.getElementById('themeToggle');
 const meta=document.querySelector('meta[name="theme-color"]');
 if(!button)return;
 let theme='dark';
 try{theme=localStorage.getItem(key)==='light'?'light':'dark'}catch(e){}
 function apply(next,save=true){
  theme=next==='light'?'light':'dark';
  document.body.classList.toggle('theme-light',theme==='light');
  document.documentElement.dataset.theme=theme;
  button.innerHTML=theme==='dark'?"<svg class=\"toolbar-svg theme-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42\"/></svg>":"<svg class=\"toolbar-svg theme-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.7 8.7 0 1 0 20.5 14.2Z\"/></svg>";
  button.setAttribute('aria-pressed',String(theme==='light'));
  button.setAttribute('aria-label',theme==='dark'?'تفعيل الوضع النهاري':'تفعيل الوضع الليلي');
  if(meta)meta.setAttribute('content',theme==='light'?'#f7f3f6':'#17131d');
  if(save){try{localStorage.setItem(key,theme)}catch(e){}}
 }
 button.addEventListener('click',()=>apply(theme==='dark'?'light':'dark'));
 const language=document.getElementById('languageSelect');
 if(language)language.addEventListener('change',()=>button.setAttribute('aria-label',theme==='dark'?(language.value==='en'?'Switch to light mode':'تفعيل الوضع النهاري'):(language.value==='en'?'Switch to dark mode':'تفعيل الوضع الليلي')));
 apply(theme,false);
 if(language)button.setAttribute('aria-label',theme==='dark'?(language.value==='en'?'Switch to light mode':'تفعيل الوضع النهاري'):(language.value==='en'?'Switch to dark mode':'تفعيل الوضع الليلي'));
})();
