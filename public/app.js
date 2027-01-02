import {emptyState,validateState,MAX_AMOUNT,MAX_BYTES,MAX_TRANSACTIONS,MAX_GOALS,MAX_WALLETS,MAX_BUDGETS,EXPENSE_CATS,INCOME_CATS,WALLET_KINDS,UNASSIGNED,normalizeDetail,categoryKey,categoryLabel,walletKey,walletKindLabel,walletIdOf,signedAmount,totalOpening,totalBalance,walletBalances,transactionUsesWallet,matchesBudget} from './schema.js';
import {createVaultSync,accountCacheKey} from './sync.js';
export function startApp(account){
const $=id=>document.getElementById(id);
const cats={Housing:{color:'#b6cddd',icon:'⌂'},Food:{color:'#00e5f7',icon:'◒'},Transport:{color:'#73a9ff',icon:'↔'},Shopping:{color:'#a58bff',icon:'◇'},Entertainment:{color:'#ff4db8',icon:'▷'},Health:{color:'#4bd8b4',icon:'+'},Utilities:{color:'#fba28b',icon:'ϟ'},Other:{color:'#97a7b4',icon:'•'},Salary:{color:'#00e5f7',icon:'+'},Freelance:{color:'#77b9f8',icon:'⌘'},Gift:{color:'#a58bff',icon:'✦'},Transfer:{color:'#75adff',icon:'⇄'}};
const expCats=EXPENSE_CATS,incCats=INCOME_CATS;
const kinds={Bank:{color:'#00e5f7',icon:'▤'},'E-wallet':{color:'#a58bff',icon:'◈'},'E-money':{color:'#73a9ff',icon:'▰'},Cash:{color:'#54eadf',icon:'▱'},Other:{color:'#b6cddd',icon:'◇'},Unassigned:{color:'#97a7b4',icon:'•'}};
const NEW_WALLET='__new_storage__';
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const dateStr=(date)=>{const d=new Date(date);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const relativeDate=(ago=0)=>{const d=new Date();d.setDate(d.getDate()-ago);return dateStr(d)};
const dateDisplay=v=>new Date(v+'T12:00:00').toLocaleDateString('id-ID',{month:'short',day:'numeric'});
const demo=()=>{const sample=[{id:uid(),kind:'Bank',name:'Sample bank',opening:6800000},{id:uid(),kind:'E-wallet',name:'Sample e-wallet',opening:900000},{id:uid(),kind:'E-money',name:'Sample transit card',opening:320000},{id:uid(),kind:'Cash',name:'Sample cash',opening:1220000}];return {currency:'IDR',opening:0,wallets:sample,demo:true,tx:[
['Monthly salary','Salary',8500000,'income',0],['Monthly rent','Housing',2250000,'expense',1],['Groceries','Food',340000,'expense',2],['Transport top-up','Transport',150000,'expense',3],['Design project','Freelance',1250000,'income',4],['Streaming','Entertainment',65000,'expense',5],['Tech accessories','Shopping',375000,'expense',7],['Dinner','Food',145000,'expense',9],['Internet plan','Utilities',350000,'expense',12],['Electricity','Utilities',275000,'expense',14],['Groceries','Food',286000,'expense',17],['Coffee shops','Food',115000,'expense',19],['Ride share','Transport',85000,'expense',22],['Cinema','Entertainment',95000,'expense',25],['Freelance project','Freelance',600000,'income',27]].map(([name,cat,amount,type,ago])=>({id:uid(),name,cat,amount,type,date:relativeDate(ago),walletId:sample[type==='income'||cat==='Housing'||cat==='Shopping'?0:cat==='Transport'?2:cat==='Food'?3:1].id,counterparty:type==='income'?'Sample payer':'Sample merchant'})).reverse(),budgets:[['Housing',2800000],['Food',1800000],['Transport',800000],['Shopping',900000],['Entertainment',450000],['Utilities',800000]].map(([cat,limit])=>({id:uid(),cat,limit})),goals:[{id:uid(),name:'Emergency fund',target:15000000,saved:9250000},{id:uid(),name:'Future upgrade',target:8000000,saved:3450000}]};};
let page='overview',days=30;
let showAllAmounts=false;
const privacyOverrides=new Set();
const MASK='Rp •.•••.•••';
const isRevealed=key=>showAllAmounts!==privacyOverrides.has(key);
const eyeIcon=visible=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(visible?'<path d="M3 3l18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 5.2A11.7 11.7 0 0 1 12 5c6 0 10 7 10 7a19 19 0 0 1-3 3.8M6.3 6.4C3.5 8.6 2 12 2 12s4 7 10 7a10 10 0 0 0 4.5-1.2"/>':'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>')+'</svg>';
function privacyButton(key,label,withText=false){
 const visible=isRevealed(key),action=(visible?'Hide ':'Show ')+label;
 return '<button type="button" class="privacy-eye'+(withText?' privacy-eye-text':'')+'" data-action="privacyValue" data-privacy-key="'+esc(key)+'" aria-label="'+esc(action)+'" title="'+esc(action)+'" aria-pressed="'+visible+'">'+eyeIcon(visible)+(withText?'<span>'+esc(action)+'</span>':'')+'</button>';
}
function privateValue(key,label,value,hidden=MASK){
 return '<span class="privacy-value"><span class="privacy-number'+(isRevealed(key)?'':' is-masked')+'">'+esc(isRevealed(key)?value:hidden)+'</span>'+privacyButton(key,label)+'</span>';
}
const pairRevealed=key=>isRevealed(key+':used')&&isRevealed(key+':target');
const privatePair=(key,label,used,target,firstLabel,secondLabel)=>'<span class="privacy-pair">'+privateValue(key+':used',label+' '+firstLabel,fmt(used))+'<span class="privacy-separator">/</span>'+privateValue(key+':target',label+' '+secondLabel,fmt(target))+'</span>';
const privacyProgress=(visible,html)=>visible?html:'<div class="progress privacy-progress" aria-label="Progress hidden"></div>';
function allOverviewRevealed(){const buttons=Array.from($('overview').querySelectorAll('[data-privacy-key]'));return buttons.length>0&&buttons.every(b=>isRevealed(b.dataset.privacyKey));}
function updatePrivacyMaster(){
 const button=$('privacyAll'),all=allOverviewRevealed();
 button.innerHTML=eyeIcon(all)+'<span>'+(all?'Hide all':'Show all')+'</span>';
 button.setAttribute('aria-label',all?'Hide all overview amounts':'Show all overview amounts');
 button.setAttribute('aria-pressed',String(all));
}
function renderOverviewPrivacy(){
 renderStats();renderWallets();renderBudgets();renderGoals();renderRecentTransactions();chart();updatePrivacyMaster();
}
function togglePrivacy(key){
 if(privacyOverrides.has(key))privacyOverrides.delete(key);else privacyOverrides.add(key);
 renderOverviewPrivacy();
 // Rendering regenerates buttons. Restore keyboard focus to the one just used.
 const replacement=Array.from(document.querySelectorAll('[data-privacy-key]')).find(b=>b.dataset.privacyKey===key);
 replacement?.focus({preventScroll:true});
}
function togglePrivacyAll(){showAllAmounts=!allOverviewRevealed();privacyOverrides.clear();renderOverviewPrivacy();}
function resetPrivacy(){showAllAmounts=false;privacyOverrides.clear();renderOverviewPrivacy();}
const cacheKey=accountCacheKey(account.id);
let exiting=false;
const accountFetch=async(path,opts={})=>{
  const res=await fetch(path,{...opts,credentials:'same-origin',headers:{...opts.headers,'X-ZF-Account':account.id}});
  if(res.status===401||(res.status===403&&path==='/api/vault')){
    if(!exiting){exiting=true;$('dashboardShell').hidden=true;$('modalBackdrop').classList.remove('open');location.reload();}
  }
  return res;
};
const sync=createVaultSync({cacheKey,fetcher:accountFetch,onState:next=>{state=next;render()},onStatus:updateSyncStatus});
let state=sync.getState();
function save(){
  if(sync.update(state)){try{navigator.storage?.persist?.().catch(()=>{});}catch{}return true;}
  state=sync.getState();render();toast('Could not save: check amount, record limits, or backup capacity.');return false;
}
const fmt=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',minimumFractionDigits:0,maximumFractionDigits:0}).format(n);
const compact=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',notation:'compact',maximumFractionDigits:1}).format(n);
function updateSyncStatus(status){
  $('syncBanner').dataset.kind=status.kind;
  $('syncMessage').textContent=status.message;
  $('syncRetry').hidden=!!status.conflict;
  ['conflictBackup','resolveCloud','resolveLocal'].forEach(id=>$(id).hidden=!status.conflict);
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const within=(t,n=30)=>t.date>=relativeDate(n-1)&&t.date<=relativeDate(0);
const total=(type,n=30)=>state.tx.filter(t=>t.type===type&&within(t,n)).reduce((s,t)=>s+t.amount,0);
const signed=signedAmount;
const balance=()=>totalBalance(state);
const spent=b=>state.tx.filter(t=>matchesBudget(t,b)&&within(t)).reduce((s,t)=>s+t.amount,0);
const wallets=()=>state.wallets??[];
const storageName=id=>id===UNASSIGNED?'Unassigned':wallets().find(w=>w.id===id)?.name||'Unavailable storage';
const storageType=id=>id===UNASSIGNED?'Unassigned':(wallets().find(w=>w.id===id)?walletKindLabel(wallets().find(w=>w.id===id)):'Unavailable');
const storageLabel=id=>id===UNASSIGNED?'Unassigned':storageName(id)+' · '+storageType(id);
const txStorage=t=>t.type==='transfer'?storageLabel(t.fromWalletId)+' → '+storageLabel(t.toWalletId):storageLabel(walletIdOf(t));
const txCategory=t=>categoryLabel(t.cat,t.otherDetail);
const sorted=()=>[...state.tx].sort((a,b)=>b.date.localeCompare(a.date));
const newestRecorded=()=>state.tx.slice().reverse();
const categories=(list,selected)=>list.map(c=>'<option '+(c===selected?'selected':'')+' value="'+esc(c)+'">'+esc(c)+'</option>').join('');
const empty=msg=>'<div class="empty-state">'+esc(msg)+'</div>';
function decor(){return '<div class="decor" aria-hidden="true">'+[10,15,9,22,28,16,33,25,39,30].map(h=>'<i style="height:'+h+'px"></i>').join('')+'</div>'}
function renderStats(){const inc=total('income'),out=total('expense'),net=inc-out;
$('stats').innerHTML='<article class="panel stat balance"><div class="statlabel"><span class="glyph">▰</span> Total balance</div><div class="value">'+privateValue('total','total balance',fmt(balance()))+'</div><div class="statnote"><span class="indicator '+(net>=0?'positive':'negative')+'">'+privateValue('net','net flow',(net>=0?'+':'−')+fmt(Math.abs(net)))+'</span> net flow · last 30 days</div></article>'+
'<article class="panel stat"><div class="statlabel"><span class="glyph">↙</span> Income</div><div class="value positive">'+privateValue('income','income',fmt(inc))+'</div><div class="statnote">Last 30 days</div>'+decor()+'</article>'+
'<article class="panel stat"><div class="statlabel"><span class="glyph" style="color:var(--red)">↗</span> Expenses</div><div class="value negative">'+privateValue('expenses','expenses',fmt(out))+'</div><div class="statnote">Last 30 days</div>'+decor()+'</article>';
$('dataNote').textContent=(state.demo?'Sample rupiah data is active. Clear it in Settings to start your own ledger. ':state.tx.length?'Rupiah vault · back up all records in Settings.':'Add your money storage accounts and record your first transaction.');}
function progress(value,color){return '<div class="progress" style="--color:'+color+'"><i style="width:'+Math.max(0,Math.min(100,value))+'%"></i></div>'}
function renderBudgets(){const limit=state.budgets.reduce((sum,b)=>sum+b.limit,0),used=state.budgets.reduce((sum,b)=>sum+spent(b),0),pct=limit?used/limit*100:0;
$('budgetSummary').innerHTML=state.budgets.length?'<div class="budget-total"><strong>'+privatePair('budget:total','total budget',used,limit,'used','limit')+'</strong></div><div class="muted" style="font-size:12px">'+(pairRevealed('budget:total')?Math.round(pct)+'% of tracked limits used · 30 days':'Tracked limits · 30 days')+'</div>'+privacyProgress(pairRevealed('budget:total'),'<div class="budgettotalbar"><i class="'+(pct>100?'over':'')+'" style="width:'+Math.min(100,pct)+'%"></i></div>')+state.budgets.slice(0,5).map(b=>{const s=spent(b),p=s/b.limit*100,c=cats[b.cat],key='budget:'+b.id,visible=pairRevealed(key);return '<div class="budget-item '+(visible&&p>100?'over':'')+'"><div class="budget-row"><span class="budget-name"><i class="dot" style="--color:'+c.color+'"></i>'+esc(categoryLabel(b.cat,b.otherDetail))+'</span><span class="amount">'+privatePair(key,'budget '+categoryLabel(b.cat,b.otherDetail),s,b.limit,'used','limit')+'</span></div>'+privacyProgress(visible,progress(p,p>100?'var(--red)':c.color))+'</div>'}).join(''):empty('No budgets yet. Set a spending limit to start.');
$('budgetCards').innerHTML=state.budgets.length?state.budgets.map(b=>{const s=spent(b),p=s/b.limit*100,c=cats[b.cat],rem=b.limit-s;return '<article class="panel detail-card"><div class="budget-row"><span class="budget-name"><i class="dot" style="--color:'+c.color+'"></i><strong>'+esc(categoryLabel(b.cat,b.otherDetail))+'</strong></span><span class="mono '+(p>100?'negative':'positive')+'">'+Math.round(p)+'%</span></div><div class="value">'+fmt(s)+'</div><p class="muted">of '+fmt(b.limit)+' limit</p>'+progress(p,p>100?'var(--red)':c.color)+'<p class="muted" style="margin-top:10px;color:'+(rem<0?'var(--red)':'var(--muted)')+'">'+fmt(Math.abs(rem))+(rem<0?' over limit':' remaining')+'</p><div class="card-actions"><button class="btn secondary small" data-action="editBudget" data-id="'+b.id+'">Edit limit</button><button class="btn danger small" data-action="deleteBudget" data-id="'+b.id+'">Delete</button></div></article>'}).join(''):empty('No budgets yet. Add a limit to start tracking spending.');}
function renderGoals(){const item=g=>{const p=g.target?g.saved/g.target*100:0,key='goal:'+g.id,visible=pairRevealed(key);return '<div class="goal"><div class="goal-top"><strong>'+esc(g.name)+'</strong><span class="percent">'+(visible?Math.round(p)+'%':'••%')+'</span></div>'+privacyProgress(visible,progress(p,'var(--cyan)'))+'<div class="goal-bottom">'+privatePair(key,'savings goal '+g.name,g.saved,g.target,'saved','target')+'<button data-action="contribute" data-id="'+esc(g.id)+'">＋ Add</button></div></div>'};
$('goalsSummary').innerHTML=state.goals.length?state.goals.slice(0,3).map(item).join(''):empty('Create a savings goal to track your progress.');
$('goalCards').innerHTML=state.goals.length?state.goals.map(g=>{let p=g.saved/g.target*100;return '<article class="panel detail-card"><div class="budget-row"><strong>'+esc(g.name)+'</strong><span class="mono positive">'+Math.round(p)+'%</span></div><div class="value positive">'+fmt(g.saved)+'</div><p class="muted">Target: '+fmt(g.target)+'</p>'+progress(p,'var(--cyan)')+'<p class="muted" style="margin-top:10px">'+(p>=100?'Target reached!':fmt(g.target-g.saved)+' to go')+'</p><div class="card-actions"><button class="btn small" data-action="contribute" data-id="'+g.id+'">＋ Add savings</button><button class="btn secondary small" data-action="editGoal" data-id="'+g.id+'">Edit</button><button class="btn danger small" data-action="deleteGoal" data-id="'+g.id+'">Delete</button></div></article>'}).join(''):empty('No goals yet. Set your first savings target.');}
function table(rows,full=false,privateOverview=false){
 if(!rows.length)return empty('No matching transactions.');
 return '<table class="transactions"><thead><tr><th>Transaction</th><th class="cell-cat">Category</th><th class="cell-storage">Storage</th><th>Date</th><th style="text-align:right">Amount</th>'+(full?'<th>Actions</th>':'')+'</tr></thead><tbody>'+rows.map(t=>{
  const c=cats[t.cat]||cats.Other,transfer=t.type==='transfer';
  const party=transfer?'Internal transfer':(t.counterparty?(t.type==='income'?'From: ':'Paid to: ')+t.counterparty:'Source/recipient not specified');
  return '<tr><td><div class="txn-title"><span class="txn-icon" style="--color:'+c.color+'">'+c.icon+'</span><div class="txn-text"><b>'+esc(t.name)+'</b><span class="txn-party">'+esc(party)+'</span><small class="txn-mobile-meta">'+esc(txCategory(t))+' · '+esc(txStorage(t))+'</small></div></div></td><td class="cell-cat">'+esc(txCategory(t))+'</td><td class="cell-storage">'+esc(txStorage(t))+'</td><td class="muted mono" style="font-size:12px">'+dateDisplay(t.date)+'</td><td class="txn-amount '+(transfer?'transfer-amount':t.type==='income'?'positive':'negative')+'" style="text-align:right">'+(privateOverview?privateValue('transaction:'+t.id,'amount for '+t.name,(transfer?'⇄ ':t.type==='income'?'+':'−')+fmt(t.amount)):(transfer?'⇄ ':t.type==='income'?'+':'−')+fmt(t.amount))+'</td>'+(full?'<td><div class="table-actions"><button class="icon-btn" aria-label="Edit '+esc(t.name)+'" data-action="editTransaction" data-id="'+esc(t.id)+'">✎</button><button class="icon-btn delete" aria-label="Delete '+esc(t.name)+'" data-action="deleteTransaction" data-id="'+esc(t.id)+'">×</button></div></td>':'')+'</tr>';
 }).join('')+'</tbody></table>';
}
function walletOptions(selected,options={}){
 const {placeholder=false,addNew=false,exclude}=options;
 let rows=[{id:UNASSIGNED,label:'Unassigned (existing records)'},...wallets().map(w=>({id:w.id,label:w.name+' · '+walletKindLabel(w)}))].filter(w=>w.id!==exclude);
 return (placeholder?'<option value="" '+(!selected?'selected':'')+' disabled>Select money storage</option>':'')+rows.map(w=>'<option value="'+esc(w.id)+'" '+(w.id===selected?'selected':'')+'>'+esc(w.label)+'</option>').join('')+(addNew?'<option value="'+NEW_WALLET+'" '+(selected===NEW_WALLET?'selected':'')+'>＋ Create new storage</option>':'');
}
function renderTransactions(){
 let q=normalizeDetail($('search').value),typ=$('filterType').value,cat=$('filterCategory').value,w=$('filterWallet').value;
 const valid=w==='all'||w===UNASSIGNED||wallets().some(x=>x.id===w);
 $('filterWallet').innerHTML='<option value="all">All storage</option>'+walletOptions(valid?w:'all');
 $('filterWallet').value=valid?w:'all';w=$('filterWallet').value;
 $('filterOther').hidden=cat!=='Other';
 const other=cat==='Other'?normalizeDetail($('filterOther').value):'';
 let rows=newestRecorded().filter(t=>(typ==='all'||t.type===typ)&&(cat==='all'||t.cat===cat)&&
  (w==='all'||transactionUsesWallet(t,w))&&(!other||normalizeDetail(t.otherDetail).includes(other))&&
  (!q||normalizeDetail([t.name,txCategory(t),t.counterparty??'',txStorage(t)].join(' ')).includes(q)));
 $('transactionTable').innerHTML=table(rows,true);
 $('resultCount').textContent=rows.length+' result'+(rows.length!==1?'s':'');
 renderRecentTransactions();
}
function renderRecentTransactions(){$('recentTransactions').innerHTML=table(newestRecorded().slice(0,5),false,true);}
$('filterCategory').innerHTML='<option value="all">All categories</option>'+categories(Object.keys(cats));
function visibleWallets(){
 const balances=walletBalances(state);
 const legacy={id:UNASSIGNED,kind:'Unassigned',name:'Unassigned',opening:state.opening};
 const named=wallets().slice().sort((a,b)=>WALLET_KINDS.indexOf(a.kind)-WALLET_KINDS.indexOf(b.kind)||a.name.localeCompare(b.name));
 return {balances,all:[...named,legacy],summary:[...named,...(!named.length||balances.get(UNASSIGNED)!==0||state.tx.some(t=>transactionUsesWallet(t,UNASSIGNED))?[legacy]:[])]};
}
function renderWallets(){
 const {balances,all,summary}=visibleWallets();
 const card=(w,compact=false)=>{
  const legacy=w.id===UNASSIGNED,c=kinds[w.kind],amount=balances.get(w.id)??0;
  const id=esc(w.id),kind=legacy?'Unassigned':walletKindLabel(w);
  const editable=legacy?'opening':'editWallet';
  return '<article class="panel wallet-card '+(compact?'wallet-compact':'')+'" style="--wallet-accent:'+c.color+'"><div class="wallet-card-head"><span class="wallet-icon" aria-hidden="true">'+c.icon+'</span><div class="wallet-label"><span class="wallet-kind">'+esc(kind)+'</span><h3>'+esc(w.name)+'</h3></div></div><div class="wallet-amount '+(amount<0?'negative':'')+'">'+(compact?privateValue('wallet:'+w.id,'balance for '+w.name,fmt(amount)):fmt(amount))+'</div>'+
   (compact?'':'<p class="muted wallet-opening">Opening balance: '+fmt(w.opening)+'</p><div class="card-actions"><button class="btn secondary small" data-action="'+editable+'" data-id="'+id+'">Edit</button><button class="btn subtle small" data-action="walletTransactions" data-id="'+id+'">Activity</button><button class="btn secondary small" data-action="transfer" data-id="'+id+'">Transfer</button>'+(!legacy?'<button class="btn danger small" data-action="deleteWallet" data-id="'+id+'">Delete</button>':'')+'</div>')+'</article>';
 };
 $('walletOverview').innerHTML=summary.slice(0,4).map(w=>card(w,true)).join('');
 $('walletOverviewMore').textContent=summary.length>4?'View all '+summary.length+' storage accounts':'Manage storage';
 $('walletTotal').textContent=fmt(balance());$('walletCount').textContent=wallets().length+' named storage account'+(wallets().length!==1?'s':'');
 $('walletCards').innerHTML=all.map(w=>card(w)).join('');
}
function chart(){
 if(page!=='overview')return;
 const c=$('chart'),data=[];
 for(let i=days-1;i>=0;i--){const date=relativeDate(i);data.push({date,value:totalOpening(state)+state.tx.filter(t=>t.date<=date).reduce((s,t)=>s+signed(t),0)});}
 const start=totalOpening(state)+state.tx.filter(t=>t.date<data[0].date).reduce((s,t)=>s+signed(t),0),change=data.at(-1).value-start;
 $('chartBalance').innerHTML=privateValue('chart:balance','closing balance',fmt(data.at(-1).value));
 $('chartChange').innerHTML=privateValue('chart:change','balance change',(change>=0?'+':'−')+fmt(Math.abs(change)))+' / '+days+' days';
 $('chartChange').className='mono '+(change>=0?'positive':'negative');
 $('chartPeriod').textContent=dateDisplay(data[0].date)+' — '+dateDisplay(data.at(-1).date);
 const visible=isRevealed('chart:plot');
 $('chartPrivacy').innerHTML=privacyButton('chart:plot','chart',true);
 $('chartHidden').hidden=visible;c.hidden=!visible;
 if(!visible){c.width=0;c.height=0;c.setAttribute('aria-label','Balance history hidden');return;}
 c.setAttribute('aria-label','Closing balance from '+dateDisplay(data[0].date)+' to '+dateDisplay(data.at(-1).date)+', ending at '+fmt(data.at(-1).value));
 const rect=c.getBoundingClientRect();if(!rect.width||!rect.height)return;
 const dpr=window.devicePixelRatio||1;c.width=rect.width*dpr;c.height=rect.height*dpr;
 const ctx=c.getContext('2d');ctx.scale(dpr,dpr);const w=rect.width,h=rect.height;const values=data.map(d=>d.value),lo=Math.min(...values),hi=Math.max(...values),span=Math.max(hi-lo,Math.abs(hi)*.07,1),min=lo-span*.15,max=hi+span*.15;const left=76,right=w-10,top=9,bottom=h-28;const X=i=>left+(right-left)*i/(data.length-1),Y=v=>bottom-(v-min)/(max-min)*(bottom-top);ctx.font='11px Consolas, monospace';ctx.textBaseline='middle';ctx.lineWidth=1;
for(let i=0;i<5;i++){const v=min+(max-min)*i/4,y=Y(v);ctx.strokeStyle='#263b4a';ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#9aafc2';ctx.textAlign='right';ctx.fillText(compact(v),left-9,y)}
let labels=days===7?4:5;for(let i=0;i<labels;i++){const idx=Math.round((data.length-1)*i/(labels-1)),x=X(idx);ctx.fillStyle='#9aafc2';ctx.textAlign=i===0?'left':i===labels-1?'right':'center';ctx.fillText(dateDisplay(data[idx].date),x,h-9)}
const gradient=ctx.createLinearGradient(0,top,0,bottom);gradient.addColorStop(0,'rgba(0,229,247,.27)');gradient.addColorStop(1,'rgba(0,229,247,0)');ctx.beginPath();ctx.moveTo(X(0),Y(data[0].value));data.forEach((p,i)=>ctx.lineTo(X(i),Y(p.value)));ctx.lineTo(right,bottom);ctx.lineTo(left,bottom);ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
ctx.beginPath();data.forEach((p,i)=>i?ctx.lineTo(X(i),Y(p.value)):ctx.moveTo(X(i),Y(p.value)));ctx.lineWidth=2.3;ctx.strokeStyle='#00e5f7';ctx.shadowBlur=10;ctx.shadowColor='#00e5f766';ctx.stroke();ctx.shadowBlur=0;ctx.beginPath();ctx.arc(X(data.length-1),Y(data.at(-1).value),4,0,Math.PI*2);ctx.fillStyle='#ff36b6';ctx.fill();}

function reportRows(){return sorted().filter(t=>t.date.startsWith($('reportMonth').value+'-'))}
function renderReports(){
  const rows=reportRows(),inc=rows.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0),out=rows.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0),net=inc-out;
  $('reportStats').innerHTML=[['Net cash flow',net,net<0?'negative':'positive'],['Income',inc,'positive'],['Expenses',out,'negative']].map(([label,v,c])=>'<article class="panel stat"><div class="statlabel">'+esc(label)+'</div><div class="value '+c+'">'+fmt(v)+'</div><div class="statnote">Selected month</div></article>').join('');
  const groups=new Map();
  for(const t of rows.filter(t=>t.type==='expense')){
    const key=categoryKey(t.cat,t.otherDetail),part=groups.get(key)||{cat:t.cat,label:txCategory(t),amount:0};
    part.amount+=t.amount;groups.set(key,part);
  }
  const parts=[...groups.values()].sort((a,b)=>b.amount-a.amount);
  $('reportCategories').innerHTML=parts.length?parts.map(p=>'<div class="budget-item"><div class="budget-row"><span class="budget-name"><i class="dot" style="--color:'+cats[p.cat].color+'"></i>'+esc(p.label)+'</span><span class="amount">'+fmt(p.amount)+' · '+Math.round(p.amount/out*100)+'%</span></div>'+progress(p.amount/out*100,cats[p.cat].color)+'</div>').join(''):empty('No expenses recorded for this month.');
  const movements=walletBalances(state,rows,false);
  const used=[...movements.entries()].filter(([id])=>rows.some(t=>transactionUsesWallet(t,id)));
  $('reportWallets').innerHTML=used.length?used.map(([id,value])=>'<div class="report-wallet-line"><span>'+esc(storageLabel(id))+'</span><span class="mono '+(value<0?'negative':'positive')+'">'+(value>0?'+':'')+fmt(value)+'</span></div>').join(''):empty('No storage movements this month.');
  $('reportTransactions').innerHTML=table(rows);
}
function render(){renderStats();renderWallets();renderBudgets();renderGoals();renderTransactions();renderReports();$('openingButton').textContent=fmt(state.opening)+' · Edit';chart();updatePrivacyMaster()}
function navigate(name){if(page==='overview'&&name!=='overview')resetPrivacy();page=name;document.querySelectorAll('.page').forEach(e=>e.classList.toggle('active',e.id===name));document.querySelectorAll('.navbutton').forEach(e=>{e.classList.toggle('active',e.dataset.page===name);e.setAttribute('aria-current',e.dataset.page===name?'page':'false')});$('crumb').textContent=name.toUpperCase();const active=document.querySelector('.navbutton.active');if(active&&window.innerWidth<=680){const nav=active.closest('.nav');if(nav)nav.scrollLeft=active.offsetLeft-nav.offsetLeft-(nav.clientWidth-active.offsetWidth)/2;}window.scrollTo(0,0);if(name==='overview')requestAnimationFrame(chart)}
let toastTimer;function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600)}
let lastFocus=null;function modal(title,body,onSubmit){lastFocus=document.activeElement;$('modalTitle').textContent=title;$('modalForm').innerHTML=body;$('modalBackdrop').classList.add('open');document.body.style.overflow='hidden';$('modalForm').onsubmit=e=>{e.preventDefault();const data=new FormData(e.currentTarget);onSubmit({get:key=>data.get(financeFieldName(key))??data.get(key)})};requestAnimationFrame(()=>($('modalForm').querySelector('input,select,button')||$('modalClose')).focus())}
function closeModal(){$('modalBackdrop').classList.remove('open');document.body.style.overflow='';lastFocus?.focus();lastFocus=null}
function commit(message){if(!save())return;closeModal();render();toast(message)}
const actionsHtml=(label='Save')=>'<div class="modal-actions"><button type="button" class="btn secondary" data-action="cancel">Cancel</button><button class="btn" type="submit">'+esc(label)+'</button></div>';
// Distinguish private ledger inputs from browser contact/address-profile fields.
const financeFieldAlias=key=>({name:'entry-label',walletName:'storage-label',inlineWalletName:'new-storage-label',counterparty:'payment-reference'}[key]??key);
const financeFieldName=key=>'zf-ledger-'+financeFieldAlias(key);
const field=(label,name,type,value,extra='')=>{
 const id='form-'+(name==='counterparty'?name:financeFieldAlias(name));
 const privateField=type!=='password';
 return '<div class="field"><label for="'+id+'">'+esc(label)+'</label><input name="'+(privateField?financeFieldName(name):name)+'" id="'+id+'" type="'+type+'" value="'+esc(value??'')+'" '+(privateField?'autocomplete="off" autocapitalize="off" spellcheck="false" ':'')+extra+' required></div>';
};
function toggleGroup(id,show){
 const el=$(id);el.hidden=!show;
 el.querySelectorAll('input,select,button').forEach(control=>control.disabled=!show);
}
function categoryDetailFields(existing){
 return '<div id="otherCategoryField" hidden>'+field('Other category details','otherDetail','text',existing?.otherDetail,'maxlength="80" placeholder="e.g. School supplies"')+'</div>';
}
function updateOtherCategory(){toggleGroup('otherCategoryField',$('form-cat').value==='Other');}
function storageFields(prefix,existing){
 return '<div class="field"><label for="form-'+prefix+'Kind">Storage type</label><select name="'+prefix+'Kind" id="form-'+prefix+'Kind" autocomplete="off" required>'+categories(WALLET_KINDS,existing?.kind||'Bank')+'</select></div>'+
 '<div id="'+prefix+'KindDetailGroup" hidden>'+field('Other storage type',prefix+'KindDetail','text',existing?.kindDetail,'maxlength="80" placeholder="e.g. Travel money pouch"')+'</div>'+
 field('Storage name',prefix+'Name','text',existing?.name,'maxlength="80" placeholder="e.g. BCA savings, GoPay, cash wallet"');
}
function updateStorageKind(prefix,active=true){
 toggleGroup(prefix+'KindDetailGroup',active&&$('form-'+prefix+'Kind').value==='Other');
}
function readWallet(d,prefix,existing,opening=0){
 const kind=d.get(prefix+'Kind'),name=String(d.get(prefix+'Name')??'').trim(),kindDetail=String(d.get(prefix+'KindDetail')??'').trim();
 if(!name||(kind==='Other'&&!kindDetail)){toast('Enter a storage name and describe any Other storage type.');return null;}
 const w={id:existing?.id??uid(),kind,name,opening,...(kind==='Other'?{kindDetail}:{})};
 if(wallets().some(x=>x.id!==w.id&&walletKey(x)===walletKey(w))){toast('A storage account with that name and type already exists.');return null;}
 if(!existing&&wallets().length>=MAX_WALLETS){toast('The storage account limit has been reached.');return null;}
 return w;
}
function walletForm(existing){
 modal(existing?'Edit money storage':'Add money storage',storageFields('wallet',existing)+field('Opening balance (Rp)','opening','number',existing?.opening??0,'min="-999999999999" max="999999999999" step="1"')+
 '<p class="muted form-note">'+(existing?'Opening balance is the amount before recorded activity. Editing it changes your total balance.':'Only enter money not already recorded. If it is already in Unassigned or another wallet, start at Rp 0 and record a transfer instead.')+'</p>'+
 '<p class="muted form-note">Use a nickname, not a PIN, password, card number or banking credential.</p>'+actionsHtml(existing?'Save storage':'Create storage'),d=>{
  const opening=Number(d.get('opening'));if(!Number.isSafeInteger(opening)||Math.abs(opening)>MAX_AMOUNT)return toast('Enter a valid whole rupiah opening balance.');
  const w=readWallet(d,'wallet',existing,opening);if(!w)return;
  state.wallets=existing?wallets().map(x=>x.id===existing.id?w:x):[...wallets(),w];commit('Storage saved');
 });
 $('form-walletKind').onchange=()=>updateStorageKind('wallet');updateStorageKind('wallet');
}
function deleteWallet(id){
 const w=wallets().find(x=>x.id===id);if(!w)return;
 if(w.opening!==0||state.tx.some(t=>transactionUsesWallet(t,id)))return toast('Storage has an opening balance or linked records. Keep it to preserve your history.');
 confirmAction('Delete money storage','Remove '+w.name+'? Only unused zero-opening storage can be deleted.',()=>{
  const latest=wallets().find(x=>x.id===id);if(!latest||latest.opening!==0||state.tx.some(t=>transactionUsesWallet(t,id)))return toast('Storage is now in use. It was not deleted.');
  state.wallets=wallets().filter(x=>x.id!==id);commit('Storage deleted');
 });
}
function transferForm(existing,from){
 if(wallets().length===0)return toast('Create at least one named storage account first.');
 const source=existing?.fromWalletId??(from===UNASSIGNED||wallets().some(w=>w.id===from)?from:UNASSIGNED);
 const target=existing?.toWalletId??'';
 modal(existing?'Edit transfer':'Transfer between storage accounts',
 '<p class="muted form-note">Transfers move money between your own storage accounts without changing total income, expenses or balance.</p>'+
 '<div class="field"><label for="form-from">From storage</label><select id="form-from" name="from" autocomplete="off" required>'+walletOptions(source)+'</select></div>'+
 '<div class="field"><label for="form-to">To storage</label><select id="form-to" name="to" autocomplete="off" required>'+walletOptions(target,{placeholder:true,exclude:source})+'</select></div>'+
 field('Description','name','text',existing?.name??'Transfer','maxlength="80"')+
 '<div class="modal-row">'+field('Amount (Rp)','amount','number',existing?.amount,'min="1" max="999999999999" step="1"')+field('Date','date','date',existing?.date||relativeDate(0),'max="'+relativeDate(0)+'"')+'</div>'+actionsHtml(existing?'Save changes':'Record transfer'),d=>{
  const row={id:existing?.id??uid(),type:'transfer',cat:'Transfer',fromWalletId:d.get('from'),toWalletId:d.get('to'),name:String(d.get('name')??'').trim(),amount:Number(d.get('amount')),date:d.get('date')};
  if(!row.name||!Number.isSafeInteger(row.amount)||row.amount<=0||!row.toWalletId||row.fromWalletId===row.toWalletId)return toast('Choose different storage accounts and a valid whole rupiah amount.');
  if(!existing&&state.tx.length>=MAX_TRANSACTIONS)return toast('Vault transaction limit reached.');
  state.tx=existing?state.tx.map(t=>t.id===existing.id?row:t):[...state.tx,row];commit(existing?'Transfer updated':'Transfer recorded');
 });
 $('form-from').onchange=()=>{const sel=$('form-to'),val=sel.value;sel.innerHTML=walletOptions(val===$('form-from').value?'':val,{placeholder:true,exclude:$('form-from').value});if(val===$('form-from').value)sel.value='';};
}
function transactionForm(existing){
 if(existing?.type==='transfer')return transferForm(existing);
 let type=existing?.type||'expense';
 const selectedWallet=existing?walletIdOf(existing):'';
 modal(existing?'Edit transaction':'New transaction',
 '<div class="type-select"><button type="button" data-type="expense" class="'+(type==='expense'?'active':'')+'" aria-pressed="'+String(type==='expense')+'">Expense</button><button type="button" data-type="income" class="'+(type==='income'?'active':'')+'" aria-pressed="'+String(type==='income')+'">Income</button></div>'+
 field('Description','name','text',existing?.name,'maxlength="80" placeholder="e.g. Groceries"')+
 '<div class="modal-row">'+field('Amount (Rp)','amount','number',existing?.amount,'step="1" min="1" max="999999999999" placeholder="0"')+field('Date','date','date',existing?.date||relativeDate(0),'max="'+relativeDate(0)+'"')+'</div>'+
 '<div class="field"><label for="form-cat">Category</label><select id="form-cat" name="cat" autocomplete="off" required>'+categories(type==='income'?incCats:expCats,existing?.cat)+'</select></div>'+categoryDetailFields(existing)+
 field(type==='income'?'Received from':'Paid to / used at','counterparty','text',existing?.counterparty,'maxlength="80" placeholder="e.g. Employer, shop, person or purpose"')+
 '<div class="field"><label id="storageFieldLabel" for="form-walletId">'+(type==='income'?'Deposited into':'Paid from')+'</label><select id="form-walletId" name="walletId" autocomplete="off" required>'+walletOptions(selectedWallet,{placeholder:true,addNew:true})+'</select></div>'+
 '<div id="newStorageFields" class="inline-storage" hidden>'+storageFields('inlineWallet')+'<p class="muted form-note">New storage starts at Rp 0. This transaction will be applied to it.</p></div>'+
 actionsHtml(existing?'Save changes':'Add transaction'),d=>{
  const row={id:existing?.id||uid(),type,name:String(d.get('name')??'').trim(),amount:Number(d.get('amount')),cat:d.get('cat'),date:d.get('date'),counterparty:String(d.get('counterparty')??'').trim(),walletId:d.get('walletId')};
  if(row.cat==='Other')row.otherDetail=String(d.get('otherDetail')??'').trim();
  if(!row.name||!Number.isSafeInteger(row.amount)||row.amount<=0)return toast('Enter a valid description and whole rupiah amount.');
  if(!row.counterparty)return toast('Enter where the money came from or was paid to.');
  if(row.cat==='Other'&&!row.otherDetail)return toast('Add the details for Other.');
  if(!row.walletId)return toast('Choose where the money is stored.');
  if(!existing&&state.tx.length>=MAX_TRANSACTIONS)return toast('Vault transaction limit reached. Export a backup before removing old records.');
  if(row.walletId===NEW_WALLET){const w=readWallet(d,'inlineWallet',null);if(!w)return;state.wallets=[...wallets(),w];row.walletId=w.id;}
  state.tx=existing?state.tx.map(t=>t.id===existing.id?row:t):[...state.tx,row];commit(existing?'Transaction updated':'Transaction added');
 });
 const updateInline=()=>{const show=$('form-walletId').value===NEW_WALLET;toggleGroup('newStorageFields',show);updateStorageKind('inlineWallet',show);};
 $('form-walletId').onchange=updateInline;$('form-inlineWalletKind').onchange=updateInline;updateInline();
 $('form-cat').onchange=updateOtherCategory;updateOtherCategory();
 $('modalForm').querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{
  type=b.dataset.type;$('modalForm').querySelectorAll('[data-type]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});
  const select=$('form-cat'),old=select.value,list=type==='income'?incCats:expCats;
  select.innerHTML=categories(list,list.includes(old)?old:undefined);
  $('modalForm').querySelector('label[for="form-counterparty"]').textContent=type==='income'?'Received from':'Paid to / used at';
  $('storageFieldLabel').textContent=type==='income'?'Deposited into':'Paid from';updateOtherCategory();
 });
}
function budgetForm(existing){
 if(!existing&&state.budgets.length>=MAX_BUDGETS)return toast('Budget limit reached.');
 const available=expCats.filter(c=>c==='Other'||!state.budgets.some(b=>b.cat===c&&b.id!==existing?.id));
 modal(existing?'Edit budget':'New budget','<div class="field"><label for="form-cat">Category</label><select id="form-cat" name="cat" autocomplete="off" required>'+categories(available,existing?.cat)+'</select></div>'+categoryDetailFields(existing)+field('30-day limit (Rp)','limit','number',existing?.limit,'min="1" max="999999999999" step="1"')+
 '<p class="muted form-note">For Other, use the same detail as in your expenses. Matching ignores capitalization.</p>'+actionsHtml(),d=>{
  const row={id:existing?.id||uid(),cat:d.get('cat'),limit:Number(d.get('limit'))};
  if(row.cat==='Other')row.otherDetail=String(d.get('otherDetail')??'').trim();
  if(!Number.isSafeInteger(row.limit)||row.limit<=0)return toast('Enter a positive whole rupiah limit.');
  if(row.cat==='Other'&&!row.otherDetail)return toast('Enter your Other category details.');
  if(state.budgets.some(b=>b.id!==row.id&&categoryKey(b.cat,b.otherDetail)===categoryKey(row.cat,row.otherDetail)))return toast('A budget already exists for that category detail.');
  state.budgets=existing?state.budgets.map(b=>b.id===existing.id?row:b):[...state.budgets,row];commit('Budget saved');
 });
 $('form-cat').onchange=updateOtherCategory;updateOtherCategory();
}
function goalForm(existing){modal(existing?'Edit goal':'New savings goal',field('Goal name','name','text',existing?.name,'maxlength="80" placeholder="e.g. Emergency fund"')+field('Target amount','target','number',existing?.target,'min="1" max="999999999999" step="1"')+field('Amount saved','saved','number',existing?.saved||0,'min="0" max="999999999999" step="1"')+actionsHtml(),d=>{const row={id:existing?.id||uid(),name:d.get('name').trim(),target:Number(d.get('target')),saved:Number(d.get('saved'))};if(!row.name||row.target<=0||row.saved<0)return toast('Enter a valid goal.');if(!existing&&state.goals.length>=MAX_GOALS)return toast('Savings goal limit reached.');if(existing)state.goals=state.goals.map(g=>g.id===existing.id?row:g);else state.goals.push(row);commit('Goal saved')})}
function contribution(goal){modal('Add savings','<p class="muted">'+esc(goal.name)+' · '+fmt(goal.saved)+' saved</p>'+field('Amount to add','amount','number','','min="1" max="999999999999" step="1"')+actionsHtml('Add savings'),d=>{const a=Number(d.get('amount'));const current=state.goals.find(g=>g.id===goal.id);if(!current)return toast('That goal no longer exists.');if(a<=0||!Number.isSafeInteger(a)||current.saved+a>MAX_AMOUNT)return toast('Enter a valid amount within the vault limit.');current.saved+=a;commit('Savings progress updated')})}
function confirmAction(title,msg,callback){modal(title,'<p class="muted" style="line-height:1.65">'+esc(msg)+'</p>'+actionsHtml('Confirm'),()=>{callback()})}
const csvCell=v=>{let s=String(v);if(/^[\s\u0000-\u001f]*[=+@\-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
function downloadBackup(){
  const blob=new Blob([JSON.stringify({format:'zainifinance-idr-v2',exportedAt:new Date().toISOString(),state},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='zainifinance-backup-'+relativeDate()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Vault backup prepared');
}
$('backupInput').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  if(file.size>MAX_BYTES*3)return toast('Backup exceeds the vault capacity.');
  try{
    const doc=JSON.parse(await file.text());
    if(!['zainifinance-idr-v1','zainifinance-idr-v2'].includes(doc.format)||!validateState(doc.state))throw Error('Invalid backup');
    confirmAction('Restore full vault','Replace every current record with the backup? This will also sync the restored records to the cloud.',()=>{state=doc.state;commit('Vault restored')});
  }catch{toast('This is not a valid ZainiFinance IDR backup.');}
};
function downloadCSV(rows=sorted(),name='transactions-'+relativeDate()){
 const text=[['Date','Description','Category','Other details','Type','Amount','Currency','Received from / Paid to','Storage name','Storage type','Transfer from name','Transfer from type','Transfer to name','Transfer to type'],
 ...rows.map(t=>[t.date,t.name,t.cat,t.otherDetail??'',t.type,t.amount,state.currency,t.counterparty??'',t.type==='transfer'?'':storageName(walletIdOf(t)),t.type==='transfer'?'':storageType(walletIdOf(t)),t.type==='transfer'?storageName(t.fromWalletId):'',t.type==='transfer'?storageType(t.fromWalletId):'',t.type==='transfer'?storageName(t.toWalletId):'',t.type==='transfer'?storageType(t.toWalletId):''])].map(r=>r.map(csvCell).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8;'}));let a=document.createElement('a');a.href=url;a.download='zainifinance-'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('CSV export prepared');
}
async function signOut(){
  if(exiting)return;
  await sync.cycle();
  if(exiting)return;
  if(sync.hasPending()){
    modal('Unsynced changes','<p class="muted" style="line-height:1.65">Your changes have not reached the cloud. Download a backup before signing out. If you continue, pending data will remain in this browser for your account and retry the next time you sign in. On a shared device, stay signed in until syncing finishes or export a backup and clear the draft after confirming the cloud copy.</p><button type="button" class="btn secondary" data-action="backup">Download backup</button>'+actionsHtml('Sign out anyway'),()=>void finishSignOut());
  }else await finishSignOut();
}
async function finishSignOut(){
  if(exiting)return;
  exiting=true;
  try{
    const r=await accountFetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    if(!r.ok)throw Error('Unable to sign out. Check your connection.');
    if(!sync.hasPending()){try{localStorage.removeItem(cacheKey)}catch{}}
    try{localStorage.setItem('zf-session-change',crypto.randomUUID())}catch{}
    $('dashboardShell').hidden=true;$('modalBackdrop').classList.remove('open');location.reload();
  }catch(e){exiting=false;toast(e.message);}
}
function rotateRecovery(){
  modal('Generate recovery code','<p class="muted">Your current recovery code will stop working. Save the new code somewhere safe.</p>'+field('Current password','password','password','','maxlength="128" autocomplete="current-password"')+actionsHtml('Generate new code'),async d=>{
    const submit=$('modalForm').querySelector('button[type=submit]');submit.disabled=true;
    try{
      const r=await accountFetch('/api/auth/recovery-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:d.get('password')})});
      const v=await r.json();if(!r.ok)throw Error(v.error||'Unable to create code.');
      $('modalTitle').textContent='Save your recovery code';
      $('modalForm').innerHTML='<p class="muted">Your old code is no longer valid. Copy this code before closing.</p><div class="recovery-code" id="rotatedCode">'+esc(v.recoveryCode)+'</div><button type="button" class="btn secondary" id="copyRotatedCode">Copy code</button><button type="button" class="btn" data-action="cancel">Done</button>';
      $('copyRotatedCode').onclick=async()=>{try{await navigator.clipboard.writeText(v.recoveryCode);toast('Code copied');}catch{toast('Select and copy the code manually.')}};
    }catch(e){submit.disabled=false;toast(e.message);}
  });
}
async function verifyIdentity(){
  if(exiting)return;
  try{
    const r=await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'});
    if(r.status===401||(r.ok&&(await r.json()).account?.id!==account.id)){
      exiting=true;$('dashboardShell').hidden=true;$('modalBackdrop').classList.remove('open');location.reload();
    }
  }catch{/* Offline edits can continue in the already authenticated tab. */}
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.page)return navigate(b.dataset.page);if(b.dataset.nav)return navigate(b.dataset.nav);if(b.dataset.days){days=Number(b.dataset.days);document.querySelectorAll('.range').forEach(x=>x.classList.toggle('active',x===b));return chart()}let id=b.dataset.id;const a=b.dataset.action;if(!a)return;switch(a){case 'privacyAll':togglePrivacyAll();break;case 'privacyValue':if(b.dataset.privacyKey)togglePrivacy(b.dataset.privacyKey);break;case 'cancel':closeModal();break;
case 'syncNow':void sync.cycle();break;case 'signout':void signOut();break;case 'rotateRecovery':rotateRecovery();break;case 'exportReport':downloadCSV(reportRows(),'report-'+$('reportMonth').value);break;
case 'backup':downloadBackup();break;
case 'restore':$('backupInput').click();break;
case 'resolveCloud':confirmAction('Use cloud records','Discard unsynced local changes and load the cloud version? Download a local backup first if you need those edits.',()=>{sync.resolve('cloud');closeModal();toast('Cloud records loaded')});break;
case 'resolveLocal':confirmAction('Keep local records','Replace the newer cloud version with this device’s local records? This will be uploaded as a new revision.',()=>{sync.resolve('local');closeModal();toast('Local records queued for upload')});break;
case 'export':downloadCSV();break;case 'addWallet':walletForm();break;case 'editWallet':{const w=wallets().find(x=>x.id===id);if(w)walletForm(w);break;}case 'deleteWallet':deleteWallet(id);break;case 'transfer':transferForm(null,id);break;case 'walletTransactions':$('search').value='';$('filterType').value='all';$('filterCategory').value='all';$('filterOther').value='';$('filterWallet').value=id;renderTransactions();navigate('transactions');break;case 'editTransaction':transactionForm(state.tx.find(t=>t.id===id));break;case 'deleteTransaction':confirmAction('Delete transaction','Remove this transaction permanently?',()=>{state.tx=state.tx.filter(t=>t.id!==id);commit('Transaction deleted')});break;case 'addBudget':budgetForm();break;case 'editBudget':budgetForm(state.budgets.find(x=>x.id===id));break;case 'deleteBudget':confirmAction('Delete budget','Remove this budget? Your transactions will not be affected.',()=>{state.budgets=state.budgets.filter(x=>x.id!==id);commit('Budget deleted')});break;case 'addGoal':goalForm();break;case 'editGoal':goalForm(state.goals.find(x=>x.id===id));break;case 'contribute':contribution(state.goals.find(x=>x.id===id));break;case 'deleteGoal':confirmAction('Delete goal','Remove this savings goal?',()=>{state.goals=state.goals.filter(x=>x.id!==id);commit('Goal deleted')});break;case 'opening':modal('Unassigned opening balance',field('Opening balance (Rp)','opening','number',state.opening,'step="1" max="999999999999" min="-999999999999"')+'<p class="muted form-note">This is the original amount not assigned to named storage. Move recorded money with a transfer; do not enter it again as a new opening balance.</p>'+actionsHtml(),d=>{state.opening=Number(d.get('opening'));commit('Opening balance updated')});break;case 'clear':confirmAction('Clear all data','This removes every record from the vault and syncs the empty vault to the cloud. Back up your records first.',()=>{state=emptyState();commit('Workspace cleared')});break;case 'demo':confirmAction('Load sample data','Replace your current records with fictional demonstration data?',()=>{state=demo();commit('Sample data loaded')});break;}});
$('newTransaction').onclick=()=>transactionForm();
$('modalClose').onclick=closeModal;
// Keep unfinished forms open. Only explicit X/Cancel or completed actions dismiss the dialog.
// A pointer-down on the backdrop must not steal focus from a field inside the dialog.
$('modalBackdrop').addEventListener('pointerdown',e=>{
  if(e.target===$('modalBackdrop'))e.preventDefault();
});
document.addEventListener('keydown',e=>{
  const backdrop=$('modalBackdrop');
  if(!backdrop.classList.contains('open')||e.key!=='Tab')return;
  const focusable=[...backdrop.querySelectorAll('button,input,select')].filter(el=>!el.disabled&&!el.closest('[hidden]'));
  if(!focusable.length)return;
  if(!focusable.includes(document.activeElement)){
    e.preventDefault();(e.shiftKey?focusable.at(-1):focusable[0]).focus();
  }else if(e.shiftKey&&document.activeElement===focusable[0]){
    e.preventDefault();focusable.at(-1).focus();
  }else if(!e.shiftKey&&document.activeElement===focusable.at(-1)){
    e.preventDefault();focusable[0].focus();
  }
});
['search','filterType','filterCategory','filterWallet','filterOther'].forEach(id=>$(id).addEventListener(id==='search'||id==='filterOther'?'input':'change',renderTransactions));
$('clock').textContent=new Date().toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'}).toUpperCase();window.addEventListener('resize',chart);
window.addEventListener('online',()=>void sync.cycle());
window.addEventListener('focus',()=>{void verifyIdentity();void sync.cycle()});
window.addEventListener('storage',e=>{if(e.key==='zf-session-change')void verifyIdentity()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){void verifyIdentity();void sync.cycle()}});
setInterval(()=>{if(sync.hasPending())void sync.cycle()},15000);
$('accountName').textContent=account.displayName;$('accountUsername').textContent='@'+account.username;
$('accountAvatar').textContent=account.displayName.trim().slice(0,2).toUpperCase();$('settingsName').textContent=account.displayName;$('settingsUsername').textContent='@'+account.username;
$('overviewSubtitle').textContent='Welcome, '+account.displayName+'. Your personal financial overview.';
$('reportMonth').value=relativeDate().slice(0,7);$('reportMonth').addEventListener('change',renderReports);
window.addEventListener('pageshow',()=>{void verifyIdentity();void sync.cycle()});
render();sync.report();void sync.cycle();
}
