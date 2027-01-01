import {emptyState,validateState,MAX_AMOUNT,MAX_BYTES,MAX_TRANSACTIONS,MAX_GOALS} from './schema.js';
import {createVaultSync,accountCacheKey} from './sync.js';
export function startApp(account){
const $=id=>document.getElementById(id);
const cats={Housing:{color:'#e9fa45',icon:'⌂'},Food:{color:'#39e5d5',icon:'◒'},Transport:{color:'#72a4ff',icon:'↔'},Shopping:{color:'#aa8dff',icon:'◇'},Entertainment:{color:'#ff6380',icon:'▷'},Health:{color:'#42c9a0',icon:'+'},Utilities:{color:'#ffc478',icon:'ϟ'},Other:{color:'#97a7b4',icon:'•'},Salary:{color:'#39e5d5',icon:'+'},Freelance:{color:'#77b9f8',icon:'⌘'},Gift:{color:'#aa8dff',icon:'✦'}};
const expCats=['Housing','Food','Transport','Shopping','Entertainment','Health','Utilities','Other'],incCats=['Salary','Freelance','Gift','Other'];
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const dateStr=(date)=>{const d=new Date(date);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const relativeDate=(ago=0)=>{const d=new Date();d.setDate(d.getDate()-ago);return dateStr(d)};
const dateDisplay=v=>new Date(v+'T12:00:00').toLocaleDateString('id-ID',{month:'short',day:'numeric'});
const demo=()=>({currency:'IDR',opening:9240000,demo:true,tx:[
['Monthly salary','Salary',8500000,'income',0],['Monthly rent','Housing',2250000,'expense',1],['Groceries','Food',340000,'expense',2],['Transport top-up','Transport',150000,'expense',3],['Design project','Freelance',1250000,'income',4],['Streaming','Entertainment',65000,'expense',5],['Tech accessories','Shopping',375000,'expense',7],['Dinner','Food',145000,'expense',9],['Internet plan','Utilities',350000,'expense',12],['Electricity','Utilities',275000,'expense',14],['Groceries','Food',286000,'expense',17],['Coffee shops','Food',115000,'expense',19],['Ride share','Transport',85000,'expense',22],['Cinema','Entertainment',95000,'expense',25],['Freelance project','Freelance',600000,'income',27]].map(([name,cat,amount,type,ago])=>({id:uid(),name,cat,amount,type,date:relativeDate(ago)})),budgets:[['Housing',2800000],['Food',1800000],['Transport',800000],['Shopping',900000],['Entertainment',450000],['Utilities',800000]].map(([cat,limit])=>({id:uid(),cat,limit})),goals:[{id:uid(),name:'Emergency fund',target:15000000,saved:9250000},{id:uid(),name:'Future upgrade',target:8000000,saved:3450000}]});
let page='overview',days=30;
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
const signed=t=>t.type==='income'?t.amount:-t.amount;
const balance=()=>state.opening+state.tx.reduce((s,t)=>s+signed(t),0);
const spent=cat=>state.tx.filter(t=>t.type==='expense'&&t.cat===cat&&within(t)).reduce((s,t)=>s+t.amount,0);
const sorted=()=>[...state.tx].sort((a,b)=>b.date.localeCompare(a.date));
const categories=(list,selected)=>list.map(c=>'<option '+(c===selected?'selected':'')+' value="'+esc(c)+'">'+esc(c)+'</option>').join('');
const empty=msg=>'<div class="empty-state">'+esc(msg)+'</div>';
function decor(){return '<div class="decor" aria-hidden="true">'+[10,15,9,22,28,16,33,25,39,30].map(h=>'<i style="height:'+h+'px"></i>').join('')+'</div>'}
function renderStats(){const inc=total('income'),out=total('expense'),net=inc-out;
$('stats').innerHTML='<article class="panel stat balance"><div class="statlabel"><span class="glyph">▰</span> Total balance</div><div class="value">'+fmt(balance())+'</div><div class="statnote"><span class="indicator '+(net>=0?'positive':'negative')+'">'+(net>=0?'+':'−')+fmt(Math.abs(net))+'</span> net flow · last 30 days</div></article>'+
'<article class="panel stat"><div class="statlabel"><span class="glyph">↙</span> Income</div><div class="value positive">'+fmt(inc)+'</div><div class="statnote">Last 30 days</div>'+decor()+'</article>'+
'<article class="panel stat"><div class="statlabel"><span class="glyph" style="color:var(--red)">↗</span> Expenses</div><div class="value negative">'+fmt(out)+'</div><div class="statnote">Last 30 days</div>'+decor()+'</article>';
$('dataNote').textContent=(state.demo?'Sample rupiah data is active. Clear it in Settings to start your own ledger. ':state.tx.length?'Rupiah vault · back up all records in Settings.':'Start with your opening balance and add a transaction. Try the sample workspace in Settings.');}
function progress(value,color){return '<div class="progress" style="--color:'+color+'"><i style="width:'+Math.max(0,Math.min(100,value))+'%"></i></div>'}
function renderBudgets(){const limit=state.budgets.reduce((sum,b)=>sum+b.limit,0),used=state.budgets.reduce((sum,b)=>sum+spent(b.cat),0),pct=limit?used/limit*100:0;
$('budgetSummary').innerHTML=state.budgets.length?'<div class="budget-total"><strong>'+fmt(used)+'</strong><span class="muted mono">of '+fmt(limit)+'</span></div><div class="muted" style="font-size:12px">'+Math.round(pct)+'% of tracked limits used · 30 days</div><div class="budgettotalbar"><i class="'+(pct>100?'over':'')+'" style="width:'+Math.min(100,pct)+'%"></i></div>'+state.budgets.slice(0,5).map(b=>{const s=spent(b.cat),p=s/b.limit*100,c=cats[b.cat];return '<div class="budget-item '+(p>100?'over':'')+'"><div class="budget-row"><span class="budget-name"><i class="dot" style="--color:'+c.color+'"></i>'+esc(b.cat)+'</span><span class="amount">'+fmt(s)+' / '+fmt(b.limit)+'</span></div>'+progress(p,p>100?'var(--red)':c.color)+'</div>'}).join(''):empty('No budgets yet. Set a spending limit to start.');
$('budgetCards').innerHTML=state.budgets.length?state.budgets.map(b=>{const s=spent(b.cat),p=s/b.limit*100,c=cats[b.cat],rem=b.limit-s;return '<article class="panel detail-card"><div class="budget-row"><span class="budget-name"><i class="dot" style="--color:'+c.color+'"></i><strong>'+esc(b.cat)+'</strong></span><span class="mono '+(p>100?'negative':'positive')+'">'+Math.round(p)+'%</span></div><div class="value">'+fmt(s)+'</div><p class="muted">of '+fmt(b.limit)+' limit</p>'+progress(p,p>100?'var(--red)':c.color)+'<p class="muted" style="margin-top:10px;color:'+(rem<0?'var(--red)':'var(--muted)')+'">'+fmt(Math.abs(rem))+(rem<0?' over limit':' remaining')+'</p><div class="card-actions"><button class="btn secondary small" data-action="editBudget" data-id="'+b.id+'">Edit limit</button><button class="btn danger small" data-action="deleteBudget" data-id="'+b.id+'">Delete</button></div></article>'}).join(''):empty('No budgets yet. Add a limit to start tracking spending.');}
function renderGoals(){const item=g=>{const p=g.target?g.saved/g.target*100:0;return '<div class="goal"><div class="goal-top"><strong>'+esc(g.name)+'</strong><span class="percent">'+Math.round(p)+'%</span></div>'+progress(p,'var(--cyan)')+'<div class="goal-bottom"><span>'+fmt(g.saved)+' / '+fmt(g.target)+'</span><button data-action="contribute" data-id="'+g.id+'">＋ Add</button></div></div>'};
$('goalsSummary').innerHTML=state.goals.length?state.goals.slice(0,3).map(item).join(''):empty('Create a savings goal to track your progress.');
$('goalCards').innerHTML=state.goals.length?state.goals.map(g=>{let p=g.saved/g.target*100;return '<article class="panel detail-card"><div class="budget-row"><strong>'+esc(g.name)+'</strong><span class="mono positive">'+Math.round(p)+'%</span></div><div class="value positive">'+fmt(g.saved)+'</div><p class="muted">Target: '+fmt(g.target)+'</p>'+progress(p,'var(--cyan)')+'<p class="muted" style="margin-top:10px">'+(p>=100?'Target reached!':fmt(g.target-g.saved)+' to go')+'</p><div class="card-actions"><button class="btn small" data-action="contribute" data-id="'+g.id+'">＋ Add savings</button><button class="btn secondary small" data-action="editGoal" data-id="'+g.id+'">Edit</button><button class="btn danger small" data-action="deleteGoal" data-id="'+g.id+'">Delete</button></div></article>'}).join(''):empty('No goals yet. Set your first savings target.');}
function table(rows,full=false){if(!rows.length)return empty('No matching transactions.');return '<table class="transactions"><thead><tr><th>Transaction</th><th class="cell-cat">Category</th><th>Date</th><th style="text-align:right">Amount</th>'+(full?'<th>Actions</th>':'')+'</tr></thead><tbody>'+rows.map(t=>{let c=cats[t.cat]||cats.Other;return '<tr><td><div class="txn-title"><span class="txn-icon" style="--color:'+c.color+'">'+c.icon+'</span><div><b>'+esc(t.name)+'</b><small>'+esc(t.cat)+'</small></div></div></td><td class="cell-cat">'+esc(t.cat)+'</td><td class="muted mono" style="font-size:12px">'+dateDisplay(t.date)+'</td><td class="txn-amount '+(t.type==='income'?'positive':'negative')+'" style="text-align:right">'+(t.type==='income'?'+':'−')+fmt(t.amount)+'</td>'+(full?'<td><div class="table-actions"><button class="icon-btn" aria-label="Edit '+esc(t.name)+'" data-action="editTransaction" data-id="'+t.id+'">✎</button><button class="icon-btn delete" aria-label="Delete '+esc(t.name)+'" data-action="deleteTransaction" data-id="'+t.id+'">×</button></div></td>':'')+'</tr>'}).join('')+'</tbody></table>'}
function renderTransactions(){let q=$('search').value.trim().toLowerCase(),typ=$('filterType').value,cat=$('filterCategory').value;let rows=sorted().filter(t=>(typ==='all'||t.type===typ)&&(cat==='all'||t.cat===cat)&&(!q||(t.name+' '+t.cat).toLowerCase().includes(q)));$('transactionTable').innerHTML=table(rows,true);$('resultCount').textContent=rows.length+' result'+(rows.length!==1?'s':'');$('recentTransactions').innerHTML=table(sorted().slice(0,5))}
$('filterCategory').innerHTML='<option value="all">All categories</option>'+categories(Object.keys(cats));
function chart(){if(page!=='overview')return;const c=$('chart'),rect=c.getBoundingClientRect();if(!rect.width)return;const dpr=window.devicePixelRatio||1;c.width=rect.width*dpr;c.height=rect.height*dpr;const ctx=c.getContext('2d');ctx.scale(dpr,dpr);const w=rect.width,h=rect.height;const data=[];for(let i=days-1;i>=0;i--){const date=relativeDate(i);data.push({date,value:state.opening+state.tx.filter(t=>t.date<=date).reduce((s,t)=>s+signed(t),0)})}const values=data.map(d=>d.value),lo=Math.min(...values),hi=Math.max(...values),span=Math.max(hi-lo,Math.abs(hi)*.07,1),min=lo-span*.15,max=hi+span*.15;const left=76,right=w-10,top=9,bottom=h-28;const X=i=>left+(right-left)*i/(data.length-1),Y=v=>bottom-(v-min)/(max-min)*(bottom-top);ctx.font='11px Consolas, monospace';ctx.textBaseline='middle';ctx.lineWidth=1;
for(let i=0;i<5;i++){const v=min+(max-min)*i/4,y=Y(v);ctx.strokeStyle='#2a353e';ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#92a2ae';ctx.textAlign='right';ctx.fillText(compact(v),left-9,y)}
let labels=days===7?4:5;for(let i=0;i<labels;i++){const idx=Math.round((data.length-1)*i/(labels-1)),x=X(idx);ctx.fillStyle='#92a2ae';ctx.textAlign=i===0?'left':i===labels-1?'right':'center';ctx.fillText(dateDisplay(data[idx].date),x,h-9)}
const gradient=ctx.createLinearGradient(0,top,0,bottom);gradient.addColorStop(0,'rgba(57,229,213,.27)');gradient.addColorStop(1,'rgba(57,229,213,0)');ctx.beginPath();ctx.moveTo(X(0),Y(data[0].value));data.forEach((p,i)=>ctx.lineTo(X(i),Y(p.value)));ctx.lineTo(right,bottom);ctx.lineTo(left,bottom);ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
ctx.beginPath();data.forEach((p,i)=>i?ctx.lineTo(X(i),Y(p.value)):ctx.moveTo(X(i),Y(p.value)));ctx.lineWidth=2.3;ctx.strokeStyle='#39e5d5';ctx.shadowBlur=10;ctx.shadowColor='#39e5d566';ctx.stroke();ctx.shadowBlur=0;ctx.beginPath();ctx.arc(X(data.length-1),Y(data.at(-1).value),4,0,Math.PI*2);ctx.fillStyle='#e9fa45';ctx.fill();const start=state.opening+state.tx.filter(t=>t.date<data[0].date).reduce((s,t)=>s+signed(t),0),change=data.at(-1).value-start;
$('chartBalance').textContent=fmt(data.at(-1).value);$('chartChange').textContent=(change>=0?'+':'−')+fmt(Math.abs(change))+' / '+days+' days';$('chartChange').className='mono '+(change>=0?'positive':'negative');$('chartPeriod').textContent=dateDisplay(data[0].date)+' — '+dateDisplay(data.at(-1).date);c.setAttribute('aria-label','Closing balance from '+dateDisplay(data[0].date)+' to '+dateDisplay(data.at(-1).date)+', ending at '+fmt(data.at(-1).value));}
function reportRows(){return sorted().filter(t=>t.date.startsWith($('reportMonth').value+'-'))}
function renderReports(){
  const rows=reportRows(),inc=rows.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0),out=rows.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0),net=inc-out;
  $('reportStats').innerHTML=[['Net cash flow',net,net<0?'negative':'positive'],['Income',inc,'positive'],['Expenses',out,'negative']].map(([label,v,c])=>'<article class="panel stat"><div class="statlabel">'+esc(label)+'</div><div class="value '+c+'">'+fmt(v)+'</div><div class="statnote">Selected month</div></article>').join('');
  const parts=expCats.map(cat=>({cat,amount:rows.filter(t=>t.cat===cat&&t.type==='expense').reduce((s,t)=>s+t.amount,0)})).filter(p=>p.amount>0).sort((a,b)=>b.amount-a.amount);
  $('reportCategories').innerHTML=parts.length?parts.map(p=>'<div class="budget-item"><div class="budget-row"><span class="budget-name"><i class="dot" style="--color:'+cats[p.cat].color+'"></i>'+esc(p.cat)+'</span><span class="amount">'+fmt(p.amount)+' · '+Math.round(p.amount/out*100)+'%</span></div>'+progress(p.amount/out*100,cats[p.cat].color)+'</div>').join(''):empty('No expenses recorded for this month.');
  $('reportTransactions').innerHTML=table(rows);
}
function render(){renderStats();renderBudgets();renderGoals();renderTransactions();renderReports();$('openingButton').textContent=fmt(state.opening)+' · Edit';chart()}
function navigate(name){page=name;document.querySelectorAll('.page').forEach(e=>e.classList.toggle('active',e.id===name));document.querySelectorAll('.navbutton').forEach(e=>{e.classList.toggle('active',e.dataset.page===name);e.setAttribute('aria-current',e.dataset.page===name?'page':'false')});$('crumb').textContent=name.toUpperCase();window.scrollTo(0,0);if(name==='overview')requestAnimationFrame(chart)}
let toastTimer;function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600)}
let lastFocus=null;function modal(title,body,onSubmit){lastFocus=document.activeElement;$('modalTitle').textContent=title;$('modalForm').innerHTML=body;$('modalBackdrop').classList.add('open');document.body.style.overflow='hidden';$('modalForm').onsubmit=e=>{e.preventDefault();onSubmit(new FormData(e.currentTarget))};requestAnimationFrame(()=>($('modalForm').querySelector('input,select,button')||$('modalClose')).focus())}
function closeModal(){$('modalBackdrop').classList.remove('open');document.body.style.overflow='';lastFocus?.focus();lastFocus=null}
function commit(message){if(!save())return;closeModal();render();toast(message)}
const actionsHtml=(label='Save')=>'<div class="modal-actions"><button type="button" class="btn secondary" data-action="cancel">Cancel</button><button class="btn" type="submit">'+esc(label)+'</button></div>';
const field=(label,name,type,value,extra='')=>'<div class="field"><label for="form-'+name+'">'+esc(label)+'</label><input name="'+name+'" id="form-'+name+'" type="'+type+'" value="'+esc(value??'')+'" '+extra+' required></div>';
function transactionForm(existing){let type=existing?.type||'expense';modal(existing?'Edit transaction':'New transaction','<div class="type-select"><button type="button" data-type="expense" class="'+(type==='expense'?'active':'')+'">Expense</button><button type="button" data-type="income" class="'+(type==='income'?'active':'')+'">Income</button></div>'+field('Description','name','text',existing?.name,'maxlength="80" placeholder="e.g. Groceries"')+'<div class="modal-row">'+field('Amount','amount','number',existing?.amount,'step="1" min="1" max="999999999999" placeholder="0"')+field('Date','date','date',existing?.date||relativeDate(0),'max="'+relativeDate(0)+'"')+'</div><div class="field"><label for="form-cat">Category</label><select id="form-cat" name="cat">'+categories(type==='income'?incCats:expCats,existing?.cat)+'</select></div>'+actionsHtml(existing?'Save changes':'Add transaction'),d=>{let row={id:existing?.id||uid(),type,name:d.get('name').trim(),amount:Number(d.get('amount')),cat:d.get('cat'),date:d.get('date')};if(!row.name||!Number.isFinite(row.amount)||row.amount<=0)return toast('Enter a valid description and amount.');if(!existing&&state.tx.length>=MAX_TRANSACTIONS)return toast('Vault transaction limit reached. Export a backup before removing old records.');if(existing)state.tx=state.tx.map(t=>t.id===existing.id?row:t);else state.tx.push(row);commit(existing?'Transaction updated':'Transaction added')});
$('modalForm').querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{type=b.dataset.type;$('modalForm').querySelectorAll('[data-type]').forEach(x=>x.classList.toggle('active',x===b));$('form-cat').innerHTML=categories(type==='income'?incCats:expCats,existing?.cat)})}
function budgetForm(existing){const available=expCats.filter(c=>!state.budgets.some(b=>b.cat===c&&b.id!==existing?.id));if(!available.length)return toast('All categories already have a budget.');modal(existing?'Edit budget':'New budget','<div class="field"><label for="form-cat">Category</label><select id="form-cat" name="cat">'+categories(available,existing?.cat)+'</select></div>'+field('30-day limit','limit','number',existing?.limit,'min="1" max="999999999999" step="1"')+actionsHtml(),d=>{const row={id:existing?.id||uid(),cat:d.get('cat'),limit:Number(d.get('limit'))};if(!Number.isFinite(row.limit)||row.limit<=0)return toast('Enter a positive limit.');if(existing)state.budgets=state.budgets.map(b=>b.id===existing.id?row:b);else state.budgets.push(row);commit('Budget saved')})}
function goalForm(existing){modal(existing?'Edit goal':'New savings goal',field('Goal name','name','text',existing?.name,'maxlength="80" placeholder="e.g. Emergency fund"')+field('Target amount','target','number',existing?.target,'min="1" max="999999999999" step="1"')+field('Amount saved','saved','number',existing?.saved||0,'min="0" max="999999999999" step="1"')+actionsHtml(),d=>{const row={id:existing?.id||uid(),name:d.get('name').trim(),target:Number(d.get('target')),saved:Number(d.get('saved'))};if(!row.name||row.target<=0||row.saved<0)return toast('Enter a valid goal.');if(!existing&&state.goals.length>=MAX_GOALS)return toast('Savings goal limit reached.');if(existing)state.goals=state.goals.map(g=>g.id===existing.id?row:g);else state.goals.push(row);commit('Goal saved')})}
function contribution(goal){modal('Add savings','<p class="muted">'+esc(goal.name)+' · '+fmt(goal.saved)+' saved</p>'+field('Amount to add','amount','number','','min="1" max="999999999999" step="1"')+actionsHtml('Add savings'),d=>{const a=Number(d.get('amount'));const current=state.goals.find(g=>g.id===goal.id);if(!current)return toast('That goal no longer exists.');if(a<=0||!Number.isSafeInteger(a)||current.saved+a>MAX_AMOUNT)return toast('Enter a valid amount within the vault limit.');current.saved+=a;commit('Savings progress updated')})}
function confirmAction(title,msg,callback){modal(title,'<p class="muted" style="line-height:1.65">'+esc(msg)+'</p>'+actionsHtml('Confirm'),()=>{callback()})}
const csvCell=v=>{let s=String(v);if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
function downloadBackup(){
  const blob=new Blob([JSON.stringify({format:'zainifinance-idr-v1',exportedAt:new Date().toISOString(),state},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='zainifinance-backup-'+relativeDate()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Vault backup prepared');
}
$('backupInput').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  if(file.size>MAX_BYTES*3)return toast('Backup exceeds the vault capacity.');
  try{
    const doc=JSON.parse(await file.text());
    if(doc.format!=='zainifinance-idr-v1'||!validateState(doc.state))throw Error('Invalid backup');
    confirmAction('Restore full vault','Replace every current record with the backup? This will also sync the restored records to the cloud.',()=>{state=doc.state;commit('Vault restored')});
  }catch{toast('This is not a valid ZainiFinance IDR backup.');}
};
function downloadCSV(rows=sorted(),name='transactions-'+relativeDate()){const text=[['Date','Description','Category','Type','Amount','Currency'],...rows.map(t=>[t.date,t.name,t.cat,t.type,t.amount,state.currency])].map(r=>r.map(csvCell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8;'}));let a=document.createElement('a');a.href=url;a.download='zainifinance-'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('CSV export prepared')}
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
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.page)return navigate(b.dataset.page);if(b.dataset.nav)return navigate(b.dataset.nav);if(b.dataset.days){days=Number(b.dataset.days);document.querySelectorAll('.range').forEach(x=>x.classList.toggle('active',x===b));return chart()}let id=b.dataset.id;const a=b.dataset.action;if(!a)return;switch(a){case 'cancel':closeModal();break;
case 'syncNow':void sync.cycle();break;case 'signout':void signOut();break;case 'rotateRecovery':rotateRecovery();break;case 'exportReport':downloadCSV(reportRows(),'report-'+$('reportMonth').value);break;
case 'backup':downloadBackup();break;
case 'restore':$('backupInput').click();break;
case 'resolveCloud':confirmAction('Use cloud records','Discard unsynced local changes and load the cloud version? Download a local backup first if you need those edits.',()=>{sync.resolve('cloud');closeModal();toast('Cloud records loaded')});break;
case 'resolveLocal':confirmAction('Keep local records','Replace the newer cloud version with this device’s local records? This will be uploaded as a new revision.',()=>{sync.resolve('local');closeModal();toast('Local records queued for upload')});break;
case 'export':downloadCSV();break;case 'editTransaction':transactionForm(state.tx.find(t=>t.id===id));break;case 'deleteTransaction':confirmAction('Delete transaction','Remove this transaction permanently?',()=>{state.tx=state.tx.filter(t=>t.id!==id);commit('Transaction deleted')});break;case 'addBudget':budgetForm();break;case 'editBudget':budgetForm(state.budgets.find(x=>x.id===id));break;case 'deleteBudget':confirmAction('Delete budget','Remove this budget? Your transactions will not be affected.',()=>{state.budgets=state.budgets.filter(x=>x.id!==id);commit('Budget deleted')});break;case 'addGoal':goalForm();break;case 'editGoal':goalForm(state.goals.find(x=>x.id===id));break;case 'contribute':contribution(state.goals.find(x=>x.id===id));break;case 'deleteGoal':confirmAction('Delete goal','Remove this savings goal?',()=>{state.goals=state.goals.filter(x=>x.id!==id);commit('Goal deleted')});break;case 'opening':modal('Opening balance',field('Opening balance','opening','number',state.opening,'step="1" max="999999999999" min="-999999999999"')+actionsHtml(),d=>{state.opening=Number(d.get('opening'));commit('Opening balance updated')});break;case 'clear':confirmAction('Clear all data','This removes every record from the vault and syncs the empty vault to the cloud. Back up your records first.',()=>{state=emptyState();commit('Workspace cleared')});break;case 'demo':confirmAction('Load sample data','Replace your current records with fictional demonstration data?',()=>{state=demo();commit('Sample data loaded')});break;}});
$('newTransaction').onclick=()=>transactionForm();$('modalClose').onclick=closeModal;$('modalBackdrop').onclick=e=>{if(e.target===$('modalBackdrop'))closeModal()};document.addEventListener('keydown',e=>{if(!$('modalBackdrop').classList.contains('open'))return;if(e.key==='Escape')closeModal();if(e.key==='Tab'){const focusable=[...$('modalBackdrop').querySelectorAll('button,input,select')];if(e.shiftKey&&document.activeElement===focusable[0]){e.preventDefault();focusable.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===focusable.at(-1)){e.preventDefault();focusable[0].focus()}}});
['search','filterType','filterCategory'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',renderTransactions));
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
