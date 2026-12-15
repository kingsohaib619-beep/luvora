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
  button.textContent=theme==='dark'?'☀️':'🌙';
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
