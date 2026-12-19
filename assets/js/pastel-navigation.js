/* Luvora floating glass navigation + persistent drag support */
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
const grip=document.createElement('span');grip.className='lv-nav-drag-handle';grip.setAttribute('role','button');grip.setAttribute('tabindex','0');grip.setAttribute('aria-label','اسحب لتحريك شريط التنقل');grip.title='اسحب لتحريك الشريط';nav.appendChild(grip);
document.body.appendChild(nav);
const storageKey='luvora-floating-nav-position-v1';
const clamp=(v,min,max)=>Math.min(Math.max(v,min),max);
const applyPosition=(left,top)=>{
 const maxLeft=Math.max(8,innerWidth-nav.offsetWidth-8),maxTop=Math.max(8,innerHeight-nav.offsetHeight-8);
 left=clamp(left,8,maxLeft);top=clamp(top,8,maxTop);
 nav.style.setProperty('left',left+'px','important');nav.style.setProperty('top',top+'px','important');
 nav.style.setProperty('right','auto','important');nav.style.setProperty('bottom','auto','important');nav.style.setProperty('transform','none','important');
 return {left,top};
};
let saved=null;try{saved=JSON.parse(localStorage.getItem(storageKey)||'null')}catch{}
requestAnimationFrame(()=>{if(saved&&Number.isFinite(saved.left)&&Number.isFinite(saved.top))applyPosition(saved.left,saved.top)});
let drag=null;
grip.addEventListener('pointerdown',e=>{
 if(e.button!==undefined&&e.button!==0)return;
 e.preventDefault();const rect=nav.getBoundingClientRect();
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top,moved:false};
 grip.setPointerCapture?.(e.pointerId);grip.classList.add('is-dragging');
});
grip.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.id)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(Math.abs(dx)+Math.abs(dy)>3)drag.moved=true;
 if(drag.moved)applyPosition(drag.left+dx,drag.top+dy);
});
const finish=e=>{
 if(!drag||e.pointerId!==drag.id)return;
 if(drag.moved){const rect=nav.getBoundingClientRect();const pos=applyPosition(rect.left,rect.top);try{localStorage.setItem(storageKey,JSON.stringify(pos))}catch{}}
 drag=null;grip.classList.remove('is-dragging');
};
grip.addEventListener('pointerup',finish);grip.addEventListener('pointercancel',finish);
grip.addEventListener('keydown',e=>{
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();const r=nav.getBoundingClientRect(),step=e.shiftKey?30:10;
  const dx=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0;
  const dy=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0;
  const pos=applyPosition(r.left+dx,r.top+dy);try{localStorage.setItem(storageKey,JSON.stringify(pos))}catch{}
 }
});
addEventListener('resize',()=>{const r=nav.getBoundingClientRect();const pos=applyPosition(r.left,r.top);try{localStorage.setItem(storageKey,JSON.stringify(pos))}catch{}});
})();