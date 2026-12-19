/* Luvora floating glass navigation */
(()=>{if(document.querySelector('.lv-bottom-nav')||document.body.classList.contains('admin-page'))return;
const path=location.pathname.split('/').pop()||'index.html';
const items=[
 {href:'index.html',key:'home',label:'الرئيسية',icon:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'},
 {href:'index.html#userSearchForm',key:'explore',label:'استكشاف',icon:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8z"/>'},
 {href:'inbox.html',key:'messages',label:'الرسائل',icon:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>'},
 {href:'profile.html#savedPosts',key:'collections',label:'المجموعات',icon:'<path d="M5 4h14v16l-7-4-7 4z"/><path d="M8 8h8"/>'},
 {href:'profile.html',key:'profile',label:'حسابي',icon:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'}
];
let active=path==='profile.html'||path==='public-profile.html'?'profile':path==='inbox.html'||path==='chat.html'?'messages':path==='activity.html'?'collections':'home';
const nav=document.createElement('nav');nav.className='lv-bottom-nav';nav.setAttribute('aria-label','التنقل الرئيسي');
nav.innerHTML=items.map(i=>'<a class="lv-nav-item '+(i.key===active?'is-active':'')+'" href="'+i.href+'" aria-label="'+i.label+'" title="'+i.label+'"><span class="lv-nav-icon"><svg viewBox="0 0 24 24" aria-hidden="true">'+i.icon+'</svg></span><span class="lv-nav-label">'+i.label+'</span></a>').join('');
document.body.appendChild(nav);
})();