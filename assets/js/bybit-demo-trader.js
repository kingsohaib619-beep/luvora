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

const paperBtn=$('bybitPaperRun');
if(paperBtn)paperBtn.addEventListener('click',async()=>{
 paperBtn.disabled=true;paperBtn.textContent='جارٍ تحديث المحاكاة…';
 status('يتم تحديث الصفقات الافتراضية ومراقبة وقف الخسارة والهدف. لا يتم إرسال أي أوامر إلى Bybit.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'paper_simulation'}});
  if(error){let msg=error.message||'تعذرت المحاكاة';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'فشلت المحاكاة');
  if(results){
   const panel=document.createElement('div');panel.className='ai-status';
   panel.textContent='المحاكاة الورقية: صفقات جديدة '+(data.opened?.length||0)+'، صفقات مغلقة '+(data.closed?.length||0)+'، صفقات مفتوحة '+(data.openPositions||0)+'. أوامر حقيقية: 0.';
   results.prepend(panel);
   (data.opened||[]).forEach(item=>{const row=document.createElement('p');row.textContent='تم فتح محاكاة '+item.symbol+' ('+(item.market==='spot'?'Spot':'Futures')+') — دخول '+item.entryPrice+' — وقف '+item.stopLoss+' — هدف '+item.takeProfit;results.prepend(row)});
   (data.closed||[]).forEach(item=>{const row=document.createElement('p');row.textContent='إغلاق افتراضي '+item.symbol+' — '+(item.outcome==='win'?'نتيجة إيجابية':item.outcome==='loss'?'نتيجة سلبية':'تعادل')+' — '+item.pnlPercent+'%';results.prepend(row)});
  }
  status('تم تحديث المحاكاة الورقية بنجاح. لا توجد أي صفقات فعلية أو أوامر مرسلة.');
 }catch(e){status('تعذرت المحاكاة الورقية: '+e.message,true)}
 finally{paperBtn.disabled=false;paperBtn.textContent='تشغيل المحاكاة الورقية'}
});



const riskPreviewBtn=$('bybitRiskPreview');
if(riskPreviewBtn)riskPreviewBtn.addEventListener('click',async()=>{
 riskPreviewBtn.disabled=true;riskPreviewBtn.textContent='جارٍ حساب المخاطر…';
 status('نجلب الرصيد ومواصفات الأزواج ونحسب الكميات ووقف الخسارة. قراءة فقط؛ لن تُرسل أوامر.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'risk_preview'}});
  if(error){let msg=error.message||'تعذر حساب المخاطر';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'فشل حساب المخاطر');
  if(results){
   results.replaceChildren();
   const bal=document.createElement('p');bal.className='ai-status';
   bal.textContent='الرصيد التقديري بالدولار — Equity: '+data.balance.equityUsd+' | المتاح: '+data.balance.availableUsd+' | USDT المتاح لـ Spot: '+data.balance.spotUsdtAvailable+' | ميزانية مخاطرة الصفقة: '+(data.balance.equityUsd*Number(data.safety.riskPerTrade)).toFixed(4);
   results.appendChild(bal);
   const safety=document.createElement('p');safety.className='ai-status';
   safety.textContent='الحماية: Demo فقط | مخاطرة الصفقة: '+(Number(data.safety.riskPerTrade)*100)+'% | حد الخسارة اليومي: '+(Number(data.safety.dailyLossLimit)*100)+'% | التداول موقوف: '+(data.safety.tradingEnabled?'لا':'نعم')+' | وقف الطوارئ: '+(data.safety.emergencyStop?'مفعّل':'غير مفعّل');
   results.appendChild(safety);
   (data.candidates||[]).forEach(item=>{
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=item.symbol+' · '+(item.market==='spot'?'Spot':'USDT Futures')+' · '+(item.side==='long'?'Long':'Short');
    const state=document.createElement('span');state.className='secure-pill';state.textContent=item.ok?'الحساب اجتاز الفحوص الأولية':'غير مؤهل حالياً';
    const detail=document.createElement('p');detail.textContent=item.reason+(item.quantity!==undefined?' | الكمية: '+item.quantity+' | الدخول: '+item.entryPrice+' | وقف: '+item.stopLoss+' | هدف: '+item.takeProfit:'');
    const costs=document.createElement('small');costs.textContent=item.quantity!==undefined?'المخاطرة المقدرة: 
if(preflightBtn)preflightBtn.addEventListener('click',async()=>{
 preflightBtn.disabled=true;preflightBtn.textContent='جارٍ فحص الجاهزية…';
 status('فحص قراءة فقط: الرصيد والصفقات والأوامر المفتوحة ومواصفات BTCUSDT. لن يتم إرسال أوامر تداول.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'execution_preflight'}});
  if(error){let msg=error.message||'تعذر فحص الجاهزية';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data)throw new Error('لم تصل نتيجة الفحص');
  if(results){
   const panel=document.createElement('div');panel.className='ai-status';
   panel.textContent='فحص الجاهزية: '+data.checksPassed+'/'+data.checksTotal+' ناجح. البيئة: '+data.environment+'. أوامر مرسلة: 0. التنفيذ الآلي: غير مفعّل.';
   results.prepend(panel);
   (data.checks||[]).forEach(check=>{
    const row=document.createElement('p');row.className=check.ok?'ai-status':'ai-status is-error';
    row.textContent=(check.ok?'✓ ':'✕ ')+check.name+(check.error?': '+check.error:'')+
      (check.openPositions!==undefined?' — صفقات Futures مفتوحة: '+check.openPositions:'')+
      (check.openOrders!==undefined?' — أوامر مفتوحة: '+check.openOrders:'')+
      (check.symbol?' — '+check.symbol+' — '+(check.status||''):'');
    results.prepend(row);
   });
   const safety=document.createElement('p');safety.className='ai-status';
   safety.textContent='الحماية: Demo فقط | التداول موقوف: '+(!data.safety?.tradingEnabled?'نعم':'لا')+
    ' | وقف الطوارئ: '+(data.safety?.emergencyStop?'مفعّل':'غير مفعّل')+
    ' | أقصى رافعة: '+data.safety?.maxFuturesLeverage+'x';
   results.prepend(safety);
  }
  status(data.ok?'اكتمل فحص القراءة فقط بنجاح. لا توجد أوامر تداول مرسلة.':'اكتمل الفحص مع عناصر تحتاج مراجعة. لم يتم إرسال أي أوامر.',!data.ok);
 }catch(e){status('فشل فحص الجاهزية: '+e.message,true)}
 finally{preflightBtn.disabled=false;preflightBtn.textContent='فحص جاهزية التنفيذ (قراءة فقط)'}
});

const historyBtn=$('bybitPaperHistory');
if(historyBtn)historyBtn.addEventListener('click',async()=>{
 historyBtn.disabled=true;historyBtn.textContent='جارٍ تحميل السجل…';
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'paper_history'}});
  if(error){let msg=error.message||'تعذر تحميل السجل';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'تعذر تحميل السجل');
  if(results){
   results.replaceChildren();
   const summary=document.createElement('div');summary.className='ai-status';
   summary.textContent='إحصائيات آخر 50 صفقة — مفتوحة: '+data.openCount+' | مغلقة: '+data.closedCount+' | رابحة: '+data.wins+' | خاسرة: '+data.losses+' | نسبة النجاح الصافية: '+data.winRate+'% | الربح/الخسارة الصافية: '+data.netPnlPercent+'% (الإجمالي قبل التكاليف: '+data.grossPnlPercent+'%) | الرسوم التقديرية: '+data.feesPercent+'% | الانزلاق التقديري: '+data.slippagePercent+'%. أوامر فعلية: 0.';
   results.appendChild(summary);
   const marketStats=document.createElement('div');marketStats.className='ai-bots-list';
   [['spot','Spot'],['linear','USDT Futures']].forEach(([key,label])=>{
    const s=data.byMarket?.[key]||{};
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=label+' — '+(s.closedCount||0)+' صفقة مغلقة';
    const detail=document.createElement('p');detail.textContent='مفتوحة: '+(s.openCount||0)+' | نسبة النجاح: '+(s.winRate||0)+'% | صافي النتيجة: '+(s.netPnlPercent||0)+'%';
    const costs=document.createElement('small');costs.textContent='إجمالي قبل التكاليف: '+(s.grossPnlPercent||0)+'% | الرسوم: '+(s.feesPercent||0)+'% | الانزلاق: '+(s.slippagePercent||0)+'%';
    card.append(title,detail,costs);marketStats.appendChild(card);
   });
   results.appendChild(marketStats);
   const list=document.createElement('div');list.className='ai-bots-list';
   (data.positions||[]).forEach(p=>{
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=p.symbol+' · '+(p.market==='spot'?'Spot':'USDT Futures')+' · '+(p.side==='long'?'Long':'Short');
    const state=document.createElement('span');state.className='secure-pill';state.textContent=p.status==='open'?'مفتوحة':'مغلقة';
    const details=document.createElement('p');details.textContent='الدخول المرجعي: '+p.entry_price+' | تنفيذ الدخول التقديري: '+(p.entry_fill_price??'—')+' | آخر سعر: '+p.last_price+' | وقف: '+p.stop_loss+' | هدف: '+p.take_profit;
    const result=document.createElement('small');result.textContent=p.status==='open'?'لم تُغلق بعد':('الخروج المرجعي: '+p.exit_price+' | تنفيذ الخروج التقديري: '+(p.exit_fill_price??'—')+' | الصافي: '+p.pnl_percent+'% | الإجمالي: '+(p.gross_pnl_percent??'—')+'% | الرسوم: '+(p.fees_percent??'—')+'% | الانزلاق: '+(p.slippage_percent??'—')+'% ('+(p.outcome==='win'?'رابحة':p.outcome==='loss'?'خاسرة':'تعادل')+')');
    card.append(title,state,details,result);list.appendChild(card);
   });
   if(!(data.positions||[]).length){const empty=document.createElement('p');empty.textContent='لا توجد صفقات في السجل بعد.';list.appendChild(empty)}
   results.appendChild(list);
  }
  status('تم تحميل سجل المحاكاة. جميع السجلات افتراضية ولا توجد أوامر مرسلة إلى Bybit.');
 }catch(e){status('تعذر تحميل سجل المحاكاة: '+e.message,true)}
 finally{historyBtn.disabled=false;historyBtn.textContent='سجل الصفقات والإحصائيات'}
});
})();+item.estimatedRiskUsd+' من 
if(preflightBtn)preflightBtn.addEventListener('click',async()=>{
 preflightBtn.disabled=true;preflightBtn.textContent='جارٍ فحص الجاهزية…';
 status('فحص قراءة فقط: الرصيد والصفقات والأوامر المفتوحة ومواصفات BTCUSDT. لن يتم إرسال أوامر تداول.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'execution_preflight'}});
  if(error){let msg=error.message||'تعذر فحص الجاهزية';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data)throw new Error('لم تصل نتيجة الفحص');
  if(results){
   const panel=document.createElement('div');panel.className='ai-status';
   panel.textContent='فحص الجاهزية: '+data.checksPassed+'/'+data.checksTotal+' ناجح. البيئة: '+data.environment+'. أوامر مرسلة: 0. التنفيذ الآلي: غير مفعّل.';
   results.prepend(panel);
   (data.checks||[]).forEach(check=>{
    const row=document.createElement('p');row.className=check.ok?'ai-status':'ai-status is-error';
    row.textContent=(check.ok?'✓ ':'✕ ')+check.name+(check.error?': '+check.error:'')+
      (check.openPositions!==undefined?' — صفقات Futures مفتوحة: '+check.openPositions:'')+
      (check.openOrders!==undefined?' — أوامر مفتوحة: '+check.openOrders:'')+
      (check.symbol?' — '+check.symbol+' — '+(check.status||''):'');
    results.prepend(row);
   });
   const safety=document.createElement('p');safety.className='ai-status';
   safety.textContent='الحماية: Demo فقط | التداول موقوف: '+(!data.safety?.tradingEnabled?'نعم':'لا')+
    ' | وقف الطوارئ: '+(data.safety?.emergencyStop?'مفعّل':'غير مفعّل')+
    ' | أقصى رافعة: '+data.safety?.maxFuturesLeverage+'x';
   results.prepend(safety);
  }
  status(data.ok?'اكتمل فحص القراءة فقط بنجاح. لا توجد أوامر تداول مرسلة.':'اكتمل الفحص مع عناصر تحتاج مراجعة. لم يتم إرسال أي أوامر.',!data.ok);
 }catch(e){status('فشل فحص الجاهزية: '+e.message,true)}
 finally{preflightBtn.disabled=false;preflightBtn.textContent='فحص جاهزية التنفيذ (قراءة فقط)'}
});

const historyBtn=$('bybitPaperHistory');
if(historyBtn)historyBtn.addEventListener('click',async()=>{
 historyBtn.disabled=true;historyBtn.textContent='جارٍ تحميل السجل…';
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'paper_history'}});
  if(error){let msg=error.message||'تعذر تحميل السجل';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'تعذر تحميل السجل');
  if(results){
   results.replaceChildren();
   const summary=document.createElement('div');summary.className='ai-status';
   summary.textContent='إحصائيات آخر 50 صفقة — مفتوحة: '+data.openCount+' | مغلقة: '+data.closedCount+' | رابحة: '+data.wins+' | خاسرة: '+data.losses+' | نسبة النجاح الصافية: '+data.winRate+'% | الربح/الخسارة الصافية: '+data.netPnlPercent+'% (الإجمالي قبل التكاليف: '+data.grossPnlPercent+'%) | الرسوم التقديرية: '+data.feesPercent+'% | الانزلاق التقديري: '+data.slippagePercent+'%. أوامر فعلية: 0.';
   results.appendChild(summary);
   const marketStats=document.createElement('div');marketStats.className='ai-bots-list';
   [['spot','Spot'],['linear','USDT Futures']].forEach(([key,label])=>{
    const s=data.byMarket?.[key]||{};
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=label+' — '+(s.closedCount||0)+' صفقة مغلقة';
    const detail=document.createElement('p');detail.textContent='مفتوحة: '+(s.openCount||0)+' | نسبة النجاح: '+(s.winRate||0)+'% | صافي النتيجة: '+(s.netPnlPercent||0)+'%';
    const costs=document.createElement('small');costs.textContent='إجمالي قبل التكاليف: '+(s.grossPnlPercent||0)+'% | الرسوم: '+(s.feesPercent||0)+'% | الانزلاق: '+(s.slippagePercent||0)+'%';
    card.append(title,detail,costs);marketStats.appendChild(card);
   });
   results.appendChild(marketStats);
   const list=document.createElement('div');list.className='ai-bots-list';
   (data.positions||[]).forEach(p=>{
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=p.symbol+' · '+(p.market==='spot'?'Spot':'USDT Futures')+' · '+(p.side==='long'?'Long':'Short');
    const state=document.createElement('span');state.className='secure-pill';state.textContent=p.status==='open'?'مفتوحة':'مغلقة';
    const details=document.createElement('p');details.textContent='الدخول المرجعي: '+p.entry_price+' | تنفيذ الدخول التقديري: '+(p.entry_fill_price??'—')+' | آخر سعر: '+p.last_price+' | وقف: '+p.stop_loss+' | هدف: '+p.take_profit;
    const result=document.createElement('small');result.textContent=p.status==='open'?'لم تُغلق بعد':('الخروج المرجعي: '+p.exit_price+' | تنفيذ الخروج التقديري: '+(p.exit_fill_price??'—')+' | الصافي: '+p.pnl_percent+'% | الإجمالي: '+(p.gross_pnl_percent??'—')+'% | الرسوم: '+(p.fees_percent??'—')+'% | الانزلاق: '+(p.slippage_percent??'—')+'% ('+(p.outcome==='win'?'رابحة':p.outcome==='loss'?'خاسرة':'تعادل')+')');
    card.append(title,state,details,result);list.appendChild(card);
   });
   if(!(data.positions||[]).length){const empty=document.createElement('p');empty.textContent='لا توجد صفقات في السجل بعد.';list.appendChild(empty)}
   results.appendChild(list);
  }
  status('تم تحميل سجل المحاكاة. جميع السجلات افتراضية ولا توجد أوامر مرسلة إلى Bybit.');
 }catch(e){status('تعذر تحميل سجل المحاكاة: '+e.message,true)}
 finally{historyBtn.disabled=false;historyBtn.textContent='سجل الصفقات والإحصائيات'}
});
})();+item.riskBudgetUsd+' | قيمة الصفقة: 
if(preflightBtn)preflightBtn.addEventListener('click',async()=>{
 preflightBtn.disabled=true;preflightBtn.textContent='جارٍ فحص الجاهزية…';
 status('فحص قراءة فقط: الرصيد والصفقات والأوامر المفتوحة ومواصفات BTCUSDT. لن يتم إرسال أوامر تداول.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'execution_preflight'}});
  if(error){let msg=error.message||'تعذر فحص الجاهزية';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data)throw new Error('لم تصل نتيجة الفحص');
  if(results){
   const panel=document.createElement('div');panel.className='ai-status';
   panel.textContent='فحص الجاهزية: '+data.checksPassed+'/'+data.checksTotal+' ناجح. البيئة: '+data.environment+'. أوامر مرسلة: 0. التنفيذ الآلي: غير مفعّل.';
   results.prepend(panel);
   (data.checks||[]).forEach(check=>{
    const row=document.createElement('p');row.className=check.ok?'ai-status':'ai-status is-error';
    row.textContent=(check.ok?'✓ ':'✕ ')+check.name+(check.error?': '+check.error:'')+
      (check.openPositions!==undefined?' — صفقات Futures مفتوحة: '+check.openPositions:'')+
      (check.openOrders!==undefined?' — أوامر مفتوحة: '+check.openOrders:'')+
      (check.symbol?' — '+check.symbol+' — '+(check.status||''):'');
    results.prepend(row);
   });
   const safety=document.createElement('p');safety.className='ai-status';
   safety.textContent='الحماية: Demo فقط | التداول موقوف: '+(!data.safety?.tradingEnabled?'نعم':'لا')+
    ' | وقف الطوارئ: '+(data.safety?.emergencyStop?'مفعّل':'غير مفعّل')+
    ' | أقصى رافعة: '+data.safety?.maxFuturesLeverage+'x';
   results.prepend(safety);
  }
  status(data.ok?'اكتمل فحص القراءة فقط بنجاح. لا توجد أوامر تداول مرسلة.':'اكتمل الفحص مع عناصر تحتاج مراجعة. لم يتم إرسال أي أوامر.',!data.ok);
 }catch(e){status('فشل فحص الجاهزية: '+e.message,true)}
 finally{preflightBtn.disabled=false;preflightBtn.textContent='فحص جاهزية التنفيذ (قراءة فقط)'}
});

const historyBtn=$('bybitPaperHistory');
if(historyBtn)historyBtn.addEventListener('click',async()=>{
 historyBtn.disabled=true;historyBtn.textContent='جارٍ تحميل السجل…';
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'paper_history'}});
  if(error){let msg=error.message||'تعذر تحميل السجل';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'تعذر تحميل السجل');
  if(results){
   results.replaceChildren();
   const summary=document.createElement('div');summary.className='ai-status';
   summary.textContent='إحصائيات آخر 50 صفقة — مفتوحة: '+data.openCount+' | مغلقة: '+data.closedCount+' | رابحة: '+data.wins+' | خاسرة: '+data.losses+' | نسبة النجاح الصافية: '+data.winRate+'% | الربح/الخسارة الصافية: '+data.netPnlPercent+'% (الإجمالي قبل التكاليف: '+data.grossPnlPercent+'%) | الرسوم التقديرية: '+data.feesPercent+'% | الانزلاق التقديري: '+data.slippagePercent+'%. أوامر فعلية: 0.';
   results.appendChild(summary);
   const marketStats=document.createElement('div');marketStats.className='ai-bots-list';
   [['spot','Spot'],['linear','USDT Futures']].forEach(([key,label])=>{
    const s=data.byMarket?.[key]||{};
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=label+' — '+(s.closedCount||0)+' صفقة مغلقة';
    const detail=document.createElement('p');detail.textContent='مفتوحة: '+(s.openCount||0)+' | نسبة النجاح: '+(s.winRate||0)+'% | صافي النتيجة: '+(s.netPnlPercent||0)+'%';
    const costs=document.createElement('small');costs.textContent='إجمالي قبل التكاليف: '+(s.grossPnlPercent||0)+'% | الرسوم: '+(s.feesPercent||0)+'% | الانزلاق: '+(s.slippagePercent||0)+'%';
    card.append(title,detail,costs);marketStats.appendChild(card);
   });
   results.appendChild(marketStats);
   const list=document.createElement('div');list.className='ai-bots-list';
   (data.positions||[]).forEach(p=>{
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=p.symbol+' · '+(p.market==='spot'?'Spot':'USDT Futures')+' · '+(p.side==='long'?'Long':'Short');
    const state=document.createElement('span');state.className='secure-pill';state.textContent=p.status==='open'?'مفتوحة':'مغلقة';
    const details=document.createElement('p');details.textContent='الدخول المرجعي: '+p.entry_price+' | تنفيذ الدخول التقديري: '+(p.entry_fill_price??'—')+' | آخر سعر: '+p.last_price+' | وقف: '+p.stop_loss+' | هدف: '+p.take_profit;
    const result=document.createElement('small');result.textContent=p.status==='open'?'لم تُغلق بعد':('الخروج المرجعي: '+p.exit_price+' | تنفيذ الخروج التقديري: '+(p.exit_fill_price??'—')+' | الصافي: '+p.pnl_percent+'% | الإجمالي: '+(p.gross_pnl_percent??'—')+'% | الرسوم: '+(p.fees_percent??'—')+'% | الانزلاق: '+(p.slippage_percent??'—')+'% ('+(p.outcome==='win'?'رابحة':p.outcome==='loss'?'خاسرة':'تعادل')+')');
    card.append(title,state,details,result);list.appendChild(card);
   });
   if(!(data.positions||[]).length){const empty=document.createElement('p');empty.textContent='لا توجد صفقات في السجل بعد.';list.appendChild(empty)}
   results.appendChild(list);
  }
  status('تم تحميل سجل المحاكاة. جميع السجلات افتراضية ولا توجد أوامر مرسلة إلى Bybit.');
 }catch(e){status('تعذر تحميل سجل المحاكاة: '+e.message,true)}
 finally{historyBtn.disabled=false;historyBtn.textContent='سجل الصفقات والإحصائيات'}
});
})();+item.notionalUsd+(item.estimatedMarginUsd!==null?' | الهامش التقريبي: 
if(preflightBtn)preflightBtn.addEventListener('click',async()=>{
 preflightBtn.disabled=true;preflightBtn.textContent='جارٍ فحص الجاهزية…';
 status('فحص قراءة فقط: الرصيد والصفقات والأوامر المفتوحة ومواصفات BTCUSDT. لن يتم إرسال أوامر تداول.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'execution_preflight'}});
  if(error){let msg=error.message||'تعذر فحص الجاهزية';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data)throw new Error('لم تصل نتيجة الفحص');
  if(results){
   const panel=document.createElement('div');panel.className='ai-status';
   panel.textContent='فحص الجاهزية: '+data.checksPassed+'/'+data.checksTotal+' ناجح. البيئة: '+data.environment+'. أوامر مرسلة: 0. التنفيذ الآلي: غير مفعّل.';
   results.prepend(panel);
   (data.checks||[]).forEach(check=>{
    const row=document.createElement('p');row.className=check.ok?'ai-status':'ai-status is-error';
    row.textContent=(check.ok?'✓ ':'✕ ')+check.name+(check.error?': '+check.error:'')+
      (check.openPositions!==undefined?' — صفقات Futures مفتوحة: '+check.openPositions:'')+
      (check.openOrders!==undefined?' — أوامر مفتوحة: '+check.openOrders:'')+
      (check.symbol?' — '+check.symbol+' — '+(check.status||''):'');
    results.prepend(row);
   });
   const safety=document.createElement('p');safety.className='ai-status';
   safety.textContent='الحماية: Demo فقط | التداول موقوف: '+(!data.safety?.tradingEnabled?'نعم':'لا')+
    ' | وقف الطوارئ: '+(data.safety?.emergencyStop?'مفعّل':'غير مفعّل')+
    ' | أقصى رافعة: '+data.safety?.maxFuturesLeverage+'x';
   results.prepend(safety);
  }
  status(data.ok?'اكتمل فحص القراءة فقط بنجاح. لا توجد أوامر تداول مرسلة.':'اكتمل الفحص مع عناصر تحتاج مراجعة. لم يتم إرسال أي أوامر.',!data.ok);
 }catch(e){status('فشل فحص الجاهزية: '+e.message,true)}
 finally{preflightBtn.disabled=false;preflightBtn.textContent='فحص جاهزية التنفيذ (قراءة فقط)'}
});

const historyBtn=$('bybitPaperHistory');
if(historyBtn)historyBtn.addEventListener('click',async()=>{
 historyBtn.disabled=true;historyBtn.textContent='جارٍ تحميل السجل…';
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'paper_history'}});
  if(error){let msg=error.message||'تعذر تحميل السجل';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'تعذر تحميل السجل');
  if(results){
   results.replaceChildren();
   const summary=document.createElement('div');summary.className='ai-status';
   summary.textContent='إحصائيات آخر 50 صفقة — مفتوحة: '+data.openCount+' | مغلقة: '+data.closedCount+' | رابحة: '+data.wins+' | خاسرة: '+data.losses+' | نسبة النجاح الصافية: '+data.winRate+'% | الربح/الخسارة الصافية: '+data.netPnlPercent+'% (الإجمالي قبل التكاليف: '+data.grossPnlPercent+'%) | الرسوم التقديرية: '+data.feesPercent+'% | الانزلاق التقديري: '+data.slippagePercent+'%. أوامر فعلية: 0.';
   results.appendChild(summary);
   const marketStats=document.createElement('div');marketStats.className='ai-bots-list';
   [['spot','Spot'],['linear','USDT Futures']].forEach(([key,label])=>{
    const s=data.byMarket?.[key]||{};
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=label+' — '+(s.closedCount||0)+' صفقة مغلقة';
    const detail=document.createElement('p');detail.textContent='مفتوحة: '+(s.openCount||0)+' | نسبة النجاح: '+(s.winRate||0)+'% | صافي النتيجة: '+(s.netPnlPercent||0)+'%';
    const costs=document.createElement('small');costs.textContent='إجمالي قبل التكاليف: '+(s.grossPnlPercent||0)+'% | الرسوم: '+(s.feesPercent||0)+'% | الانزلاق: '+(s.slippagePercent||0)+'%';
    card.append(title,detail,costs);marketStats.appendChild(card);
   });
   results.appendChild(marketStats);
   const list=document.createElement('div');list.className='ai-bots-list';
   (data.positions||[]).forEach(p=>{
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=p.symbol+' · '+(p.market==='spot'?'Spot':'USDT Futures')+' · '+(p.side==='long'?'Long':'Short');
    const state=document.createElement('span');state.className='secure-pill';state.textContent=p.status==='open'?'مفتوحة':'مغلقة';
    const details=document.createElement('p');details.textContent='الدخول المرجعي: '+p.entry_price+' | تنفيذ الدخول التقديري: '+(p.entry_fill_price??'—')+' | آخر سعر: '+p.last_price+' | وقف: '+p.stop_loss+' | هدف: '+p.take_profit;
    const result=document.createElement('small');result.textContent=p.status==='open'?'لم تُغلق بعد':('الخروج المرجعي: '+p.exit_price+' | تنفيذ الخروج التقديري: '+(p.exit_fill_price??'—')+' | الصافي: '+p.pnl_percent+'% | الإجمالي: '+(p.gross_pnl_percent??'—')+'% | الرسوم: '+(p.fees_percent??'—')+'% | الانزلاق: '+(p.slippage_percent??'—')+'% ('+(p.outcome==='win'?'رابحة':p.outcome==='loss'?'خاسرة':'تعادل')+')');
    card.append(title,state,details,result);list.appendChild(card);
   });
   if(!(data.positions||[]).length){const empty=document.createElement('p');empty.textContent='لا توجد صفقات في السجل بعد.';list.appendChild(empty)}
   results.appendChild(list);
  }
  status('تم تحميل سجل المحاكاة. جميع السجلات افتراضية ولا توجد أوامر مرسلة إلى Bybit.');
 }catch(e){status('تعذر تحميل سجل المحاكاة: '+e.message,true)}
 finally{historyBtn.disabled=false;historyBtn.textContent='سجل الصفقات والإحصائيات'}
});
})();+item.estimatedMarginUsd+' | الرافعة: '+item.leverage+'x':'')+' | خطوة الكمية: '+item.quantityStep+' | tick: '+item.tickSize:'';
    card.append(title,state,detail,costs);results.appendChild(card);
   });
   const blockers=document.createElement('p');blockers.className='ai-status is-error';
   blockers.textContent='لا يسمح بالتنفيذ بعد: '+(data.blockers||[]).join(' — ');
   results.appendChild(blockers);
  }
  status('اكتمل حساب المخاطر والكميات للقراءة فقط. أوامر مرسلة: 0. التنفيذ ما زال معطلاً.');
 }catch(e){status('تعذر حساب المخاطر: '+e.message,true)}
 finally{riskPreviewBtn.disabled=false;riskPreviewBtn.textContent='حساب المخاطر والكميات (قراءة فقط)'}
});

const preflightBtn=$('bybitExecutionPreflight');
if(preflightBtn)preflightBtn.addEventListener('click',async()=>{
 preflightBtn.disabled=true;preflightBtn.textContent='جارٍ فحص الجاهزية…';
 status('فحص قراءة فقط: الرصيد والصفقات والأوامر المفتوحة ومواصفات BTCUSDT. لن يتم إرسال أوامر تداول.');
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'execution_preflight'}});
  if(error){let msg=error.message||'تعذر فحص الجاهزية';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data)throw new Error('لم تصل نتيجة الفحص');
  if(results){
   const panel=document.createElement('div');panel.className='ai-status';
   panel.textContent='فحص الجاهزية: '+data.checksPassed+'/'+data.checksTotal+' ناجح. البيئة: '+data.environment+'. أوامر مرسلة: 0. التنفيذ الآلي: غير مفعّل.';
   results.prepend(panel);
   (data.checks||[]).forEach(check=>{
    const row=document.createElement('p');row.className=check.ok?'ai-status':'ai-status is-error';
    row.textContent=(check.ok?'✓ ':'✕ ')+check.name+(check.error?': '+check.error:'')+
      (check.openPositions!==undefined?' — صفقات Futures مفتوحة: '+check.openPositions:'')+
      (check.openOrders!==undefined?' — أوامر مفتوحة: '+check.openOrders:'')+
      (check.symbol?' — '+check.symbol+' — '+(check.status||''):'');
    results.prepend(row);
   });
   const safety=document.createElement('p');safety.className='ai-status';
   safety.textContent='الحماية: Demo فقط | التداول موقوف: '+(!data.safety?.tradingEnabled?'نعم':'لا')+
    ' | وقف الطوارئ: '+(data.safety?.emergencyStop?'مفعّل':'غير مفعّل')+
    ' | أقصى رافعة: '+data.safety?.maxFuturesLeverage+'x';
   results.prepend(safety);
  }
  status(data.ok?'اكتمل فحص القراءة فقط بنجاح. لا توجد أوامر تداول مرسلة.':'اكتمل الفحص مع عناصر تحتاج مراجعة. لم يتم إرسال أي أوامر.',!data.ok);
 }catch(e){status('فشل فحص الجاهزية: '+e.message,true)}
 finally{preflightBtn.disabled=false;preflightBtn.textContent='فحص جاهزية التنفيذ (قراءة فقط)'}
});

const historyBtn=$('bybitPaperHistory');
if(historyBtn)historyBtn.addEventListener('click',async()=>{
 historyBtn.disabled=true;historyBtn.textContent='جارٍ تحميل السجل…';
 try{
  const {data,error}=await db.functions.invoke('bybit-demo-trader',{body:{action:'paper_history'}});
  if(error){let msg=error.message||'تعذر تحميل السجل';try{const body=await error.context?.json();if(body?.error)msg=body.error}catch{}throw new Error(msg)}
  if(!data?.ok)throw new Error(data?.error||'تعذر تحميل السجل');
  if(results){
   results.replaceChildren();
   const summary=document.createElement('div');summary.className='ai-status';
   summary.textContent='إحصائيات آخر 50 صفقة — مفتوحة: '+data.openCount+' | مغلقة: '+data.closedCount+' | رابحة: '+data.wins+' | خاسرة: '+data.losses+' | نسبة النجاح الصافية: '+data.winRate+'% | الربح/الخسارة الصافية: '+data.netPnlPercent+'% (الإجمالي قبل التكاليف: '+data.grossPnlPercent+'%) | الرسوم التقديرية: '+data.feesPercent+'% | الانزلاق التقديري: '+data.slippagePercent+'%. أوامر فعلية: 0.';
   results.appendChild(summary);
   const marketStats=document.createElement('div');marketStats.className='ai-bots-list';
   [['spot','Spot'],['linear','USDT Futures']].forEach(([key,label])=>{
    const s=data.byMarket?.[key]||{};
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=label+' — '+(s.closedCount||0)+' صفقة مغلقة';
    const detail=document.createElement('p');detail.textContent='مفتوحة: '+(s.openCount||0)+' | نسبة النجاح: '+(s.winRate||0)+'% | صافي النتيجة: '+(s.netPnlPercent||0)+'%';
    const costs=document.createElement('small');costs.textContent='إجمالي قبل التكاليف: '+(s.grossPnlPercent||0)+'% | الرسوم: '+(s.feesPercent||0)+'% | الانزلاق: '+(s.slippagePercent||0)+'%';
    card.append(title,detail,costs);marketStats.appendChild(card);
   });
   results.appendChild(marketStats);
   const list=document.createElement('div');list.className='ai-bots-list';
   (data.positions||[]).forEach(p=>{
    const card=document.createElement('article');card.className='ai-bot-card';
    const title=document.createElement('strong');title.textContent=p.symbol+' · '+(p.market==='spot'?'Spot':'USDT Futures')+' · '+(p.side==='long'?'Long':'Short');
    const state=document.createElement('span');state.className='secure-pill';state.textContent=p.status==='open'?'مفتوحة':'مغلقة';
    const details=document.createElement('p');details.textContent='الدخول المرجعي: '+p.entry_price+' | تنفيذ الدخول التقديري: '+(p.entry_fill_price??'—')+' | آخر سعر: '+p.last_price+' | وقف: '+p.stop_loss+' | هدف: '+p.take_profit;
    const result=document.createElement('small');result.textContent=p.status==='open'?'لم تُغلق بعد':('الخروج المرجعي: '+p.exit_price+' | تنفيذ الخروج التقديري: '+(p.exit_fill_price??'—')+' | الصافي: '+p.pnl_percent+'% | الإجمالي: '+(p.gross_pnl_percent??'—')+'% | الرسوم: '+(p.fees_percent??'—')+'% | الانزلاق: '+(p.slippage_percent??'—')+'% ('+(p.outcome==='win'?'رابحة':p.outcome==='loss'?'خاسرة':'تعادل')+')');
    card.append(title,state,details,result);list.appendChild(card);
   });
   if(!(data.positions||[]).length){const empty=document.createElement('p');empty.textContent='لا توجد صفقات في السجل بعد.';list.appendChild(empty)}
   results.appendChild(list);
  }
  status('تم تحميل سجل المحاكاة. جميع السجلات افتراضية ولا توجد أوامر مرسلة إلى Bybit.');
 }catch(e){status('تعذر تحميل سجل المحاكاة: '+e.message,true)}
 finally{historyBtn.disabled=false;historyBtn.textContent='سجل الصفقات والإحصائيات'}
});
})();