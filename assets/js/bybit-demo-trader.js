(()=>{
'use strict';
const cfg=window.LUVORA_CONFIG||{},sb=window.supabase;
if(!sb||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY)return;
const db=sb.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
const $=id=>document.getElementById(id);
const status=(msg,bad=false)=>{const e=$('bybitDemoStatus');if(e){e.textContent=msg;e.classList.toggle('is-error',bad)}};
const testBtn=$('bybitDemoTest');
if(testBtn)testBtn.addEventListener('click',async()=>{
 testBtn.disabled=true;testBtn.textContent='جارٍ اختبار الاتصال…';
 status('نتحقق من اتصال Bybit Demo وبيانات الحساب. لن يتم تنفيذ أي صفقة.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'connection_test'}});
  if(error){let msg=error.message||'تعذر الاتصال';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok||!data?.connected)throw new Error(data?.error||'لم ينجح الاتصال');
  status('تم الاتصال بنجاح ببيئة Bybit Demo. نوع الحساب: '+(data.accountType||'UNIFIED')+'. لم يتم تنفيذ أي صفقة.');
  if($('bybitDemoState')){$('bybitDemoState').textContent='متصل بالحساب التجريبي';$('bybitDemoState').classList.add('is-connected')}
 }catch(e){status('فشل اختبار الاتصال: '+e.message,true);if($('bybitDemoState')){$('bybitDemoState').textContent='غير متصل';$('bybitDemoState').classList.remove('is-connected')}}
 finally{testBtn.disabled=false;testBtn.textContent='اختبار اتصال Bybit Demo'}
});
const scanBtn=$('bybitDemoScan'),results=$('bybitDemoResults');
function renderScan(data){
 if(!results)return;
 results.replaceChildren();
 const summary=document.createElement('p');
 summary.className='ai-status';
 summary.textContent='تم تحليل '+data.scanned+' زوجاً عبر Spot وUSDT Futures. إشارات مرشحة: '+data.signals+'. لا توجد أوامر منفذة.';
 results.appendChild(summary);
 const list=document.createElement('div');list.className='ai-bots-list';
 const items=(data.results||[]).filter(x=>x.signal!=='hold');
 if(!items.length){const empty=document.createElement('p');empty.textContent='لم تظهر حالياً إشارات تستوفي شروط الاستراتيجية.';list.appendChild(empty)}
 items.forEach(item=>{
  const card=document.createElement('article');card.className='ai-bot-card';
  const heading=document.createElement('strong');heading.textContent=item.symbol+' · '+(item.market==='spot'?'Spot':'USDT Futures');
  const signal=document.createElement('span');signal.textContent=item.signal==='long'?'شراء محتمل': 'بيع محتمل';signal.className='secure-pill';
  const details=document.createElement('p');details.textContent='السعر: '+item.lastPrice+' | RSI: '+item.rsi14+' | EMA 9: '+item.ema9+' | EMA 21: '+item.ema21;
  const note=document.createElement('small');note.textContent=item.reason+' — إطار ساعة واحدة';
  card.append(heading,signal,details,note);list.appendChild(card);
 });
 results.appendChild(list);
 if(data.errors?.length){const warn=document.createElement('p');warn.className='ai-status is-error';warn.textContent='تعذر تحليل بعض الأزواج: '+data.errors.length;results.appendChild(warn)}
}
if(scanBtn)scanBtn.addEventListener('click',async()=>{
 scanBtn.disabled=true;scanBtn.textContent='جارٍ تحليل السوق…';
 status('يتم فحص أعلى 10 أزواج USDT من حيث السيولة في كل سوق. هذه قراءة وتحليل فقط، دون تداول.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'scan_market'}});
  if(error){let msg=error.message||'تعذر تحليل السوق';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'فشل تحليل السوق');
  renderScan(data);
  status('اكتمل التحليل وحُفظت النتائج في سجل المتداول. لم يتم تنفيذ أي صفقة.');
 }catch(e){status('تعذر تحليل السوق: '+e.message,true)}
 finally{scanBtn.disabled=false;scanBtn.textContent='تحليل أفضل 10 أزواج لكل سوق'}
});
})();