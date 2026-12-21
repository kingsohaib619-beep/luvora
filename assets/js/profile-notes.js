/* Luvora Notes — 24-hour notes displayed above story avatars. */
(()=>{'use strict';
 const cfg=window.LUVORA_CONFIG||{},$=s=>document.querySelector(s);
 if(!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||!window.supabase)return;
 const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
 let me=null,notes=new Map(),profiles=new Map(),editor=null,viewer=null,selectedEmoji='✨',refreshing=false;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const toast=m=>{const n=$('#toast');if(n){n.textContent=m;n.classList.add('show');clearTimeout(n._noteTimer);n._noteTimer=setTimeout(()=>n.classList.remove('show'),2600)}};
 function ensureDialogs(){
  if(!editor){
   editor=document.createElement('dialog');editor.className='luv-note-dialog';editor.innerHTML=`
    <form id="luvNoteForm" method="dialog">
     <header><div><small>LUVORA NOTES</small><h3 id="luvNoteEditorTitle">ملاحظة جديدة</h3></div><button type="button" class="luv-note-close" data-close-note aria-label="إغلاق">×</button></header>
     <textarea id="luvNoteText" maxlength="60" rows="2" placeholder="اكتب ما يدور في بالك..." required></textarea>
     <div class="luv-note-editor-foot"><span id="luvNoteCount">0/60</span><div class="luv-note-emojis" aria-label="اختر رمزاً"><button type="button">✨</button><button type="button">❤️</button><button type="button">🌸</button><button type="button">☁️</button><button type="button">🎧</button><button type="button">🥹</button></div></div>
     <p class="luv-note-hint">ستبقى ملاحظتك ظاهرة لمدة 24 ساعة.</p>
     <div class="luv-note-actions"><button type="button" id="luvNoteDelete" class="luv-note-delete">حذف</button><button type="submit" id="luvNoteSave">مشاركة الملاحظة</button></div>
     <p id="luvNoteStatus" role="status"></p>
    </form>`;
   document.body.append(editor);editor.querySelector('[data-close-note]').onclick=()=>editor.close();
   $('#luvNoteText').addEventListener('input',()=>$('#luvNoteCount').textContent=$('#luvNoteText').value.length+'/60');
   editor.querySelectorAll('.luv-note-emojis button').forEach(b=>b.onclick=()=>{selectedEmoji=b.textContent;editor.querySelectorAll('.luv-note-emojis button').forEach(x=>x.classList.toggle('active',x===b))});
   $('#luvNoteForm').onsubmit=saveNote;$('#luvNoteDelete').onclick=deleteNote;
  }
  if(!viewer){
   viewer=document.createElement('dialog');viewer.className='luv-note-dialog luv-note-viewer';viewer.innerHTML=`
    <div class="luv-note-viewer-inner"><button type="button" class="luv-note-close" data-close-viewer aria-label="إغلاق">×</button><div class="luv-note-viewer-emoji" id="luvNoteViewEmoji">✨</div><p id="luvNoteViewText"></p><small id="luvNoteViewAuthor"></small><a id="luvNoteReply" href="inbox.html">الرد برسالة <span>↗</span></a></div>`;
   document.body.append(viewer);viewer.querySelector('[data-close-viewer]').onclick=()=>viewer.close();
  }
 }
 function measureNoteBubble(b){
  const track=b.querySelector('.luv-note-marquee'),first=track?.querySelector('.luv-note-marquee-item');
  if(!track||!first)return;
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const measure=()=>{
   if(!b.isConnected)return;
   const oneCopyWidth=first.scrollWidth;
   const available=Math.max(0,b.clientWidth-12);
   const shouldScroll=!reduced&&oneCopyWidth>available;
   b.classList.toggle('is-scrolling',shouldScroll);
   if(shouldScroll){
    b.style.setProperty('--luv-note-dur',(oneCopyWidth/30)+'s');
   }else{
    b.style.removeProperty('--luv-note-dur');
   }
  };
  const afterFonts=()=>requestAnimationFrame(()=>requestAnimationFrame(measure));
  if(document.fonts?.ready)document.fonts.ready.then(afterFonts).catch(afterFonts);else afterFonts();
  if('ResizeObserver'in window){
   const ro=new ResizeObserver(afterFonts);ro.observe(b);b._luvNoteResizeObserver=ro;
  }
  b._luvNoteResize=afterFonts;

 }
 window.addEventListener('resize',()=>document.querySelectorAll('.luv-note-bubble').forEach(b=>b._luvNoteResize?.()),{passive:true});
 function renderBubbles(){
  document.querySelectorAll('.luv-story-chip[data-story-user-id]').forEach(chip=>{
   const id=chip.dataset.storyUserId,old=chip.querySelector('.luv-note-bubble');
   old?._luvNoteResizeObserver?.disconnect();old?.remove();chip.style.setProperty('padding-top','0px','important');
   const note=notes.get(id),own=id===me?.id;if(!note)return;
   const b=document.createElement('button');b.type='button';b.className='luv-note-bubble';
   const noteProfile=profiles.get(id)||{};b.setAttribute('aria-label','ملاحظة '+(noteProfile.display_name||noteProfile.username||'المستخدم'));
   const noteText=(note.emoji||'')+' '+note.body;
   const isArabic=/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(noteText);
   b.dir=isArabic?'rtl':'ltr';
   const track=document.createElement('span');track.className='luv-note-marquee';
   for(let i=0;i<2;i++){
    const item=document.createElement('span');item.className='luv-note-marquee-item';
    item.textContent=noteText;item.dir=b.dir;track.append(item);
   }
   b.append(track);
   b.onclick=e=>{e.stopPropagation();if(own)openEditor();else openViewer(id,note)};
   chip.append(b);measureNoteBubble(b);
  });
 }
 async function loadNotes(){
  if(refreshing)return;refreshing=true;
  try{
   const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user)return;me=user;
   const {data,error}=await db.from('profile_notes').select('id,user_id,body,emoji,created_at,expires_at').gt('expires_at',new Date().toISOString());
   if(error)throw error;
   notes=new Map((data||[]).map(n=>[n.user_id,n]));
   const ids=[...new Set([user.id,...notes.keys()])];
   if(ids.length){const {data:people}=await db.from('public_profiles').select('id,username,display_name,avatar_url,verified,is_admin').in('id',ids);profiles=new Map((people||[]).map(p=>[p.id,p]))}
   renderBubbles();
  }catch(err){console.warn('Luvora Notes unavailable:',err)}finally{refreshing=false}
 }
 function openEditor(){
  ensureDialogs();const current=notes.get(me.id);selectedEmoji=current?.emoji||'✨';
  $('#luvNoteEditorTitle').textContent=current?'تعديل ملاحظتك':'ملاحظة جديدة';
  $('#luvNoteText').value=current?.body||'';$('#luvNoteCount').textContent=(current?.body?.length||0)+'/60';
  $('#luvNoteStatus').textContent='';$('#luvNoteDelete').hidden=!current;
  editor.querySelectorAll('.luv-note-emojis button').forEach(b=>b.classList.toggle('active',b.textContent===selectedEmoji));
  $('#luvNoteSave').textContent=current?'حفظ التعديل':'مشاركة الملاحظة';editor.showModal();setTimeout(()=>$('#luvNoteText').focus(),80);
 }
 async function saveNote(e){
  e.preventDefault();const body=$('#luvNoteText').value.trim();if(!body){$('#luvNoteStatus').textContent='اكتب ملاحظة أولاً.';return}
  const btn=$('#luvNoteSave');btn.disabled=true;$('#luvNoteStatus').textContent='جارٍ الحفظ...';
  const now=new Date();const payload={user_id:me.id,body,emoji:selectedEmoji,created_at:now.toISOString(),expires_at:new Date(now.getTime()+86400000).toISOString()};
  const {error}=await db.from('profile_notes').upsert(payload,{onConflict:'user_id'});
  btn.disabled=false;if(error){$('#luvNoteStatus').textContent='تعذر حفظ الملاحظة: '+error.message;return}
  editor.close();toast('تم نشر ملاحظتك ✨');await loadNotes();
 }
 async function deleteNote(){
  const btn=$('#luvNoteDelete');btn.disabled=true;const {error}=await db.from('profile_notes').delete().eq('user_id',me.id);btn.disabled=false;
  if(error){$('#luvNoteStatus').textContent='تعذر حذف الملاحظة.';return}editor.close();toast('تم حذف ملاحظتك');await loadNotes();
 }
 function openViewer(id,note){
  ensureDialogs();const p=profiles.get(id)||{};$('#luvNoteViewEmoji').textContent=note.emoji||'💬';$('#luvNoteViewText').textContent=note.body;
  $('#luvNoteViewAuthor').innerHTML=(window.LuvoraBadges?window.LuvoraBadges.name(p.display_name||p.username||'عضو Luvora',p):esc(p.display_name||p.username||'عضو Luvora'))+' · ملاحظة لمدة 24 ساعة';
  $('#luvNoteReply').href='chat.html?userId='+encodeURIComponent(id);viewer.showModal();
 }
 function observeStories(){
  const host=$('#luvStoriesList');if(!host)return;
  new MutationObserver(()=>renderBubbles()).observe(host,{childList:true,subtree:false});
  renderBubbles();
 }
 async function init(){
  ensureDialogs();await loadNotes();observeStories();
  db.channel('luvora-profile-notes').on('postgres_changes',{event:'*',schema:'public',table:'profile_notes'},loadNotes).subscribe();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadNotes()});
  setInterval(loadNotes,60000);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>init().catch(console.error),{once:true});else init().catch(console.error);
})();