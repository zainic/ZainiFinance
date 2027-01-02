// Shared client/server record validation. Monetary values are whole Indonesian rupiah.
export const MAX_AMOUNT = 999999999999;
export const MAX_BYTES = 900000;
export const MAX_TRANSACTIONS = 4000;
export const MAX_GOALS = 200;
export const MAX_WALLETS = 100;
export const MAX_BUDGETS = 100;
export const EXPENSE_CATS = ['Housing','Food','Transport','Shopping','Entertainment','Health','Utilities','Other'];
export const INCOME_CATS = ['Salary','Freelance','Gift','Other'];
export const WALLET_KINDS = ['Bank','E-wallet','E-money','Cash','Other'];
export const UNASSIGNED = 'unassigned';
export const VAULT_VERSION = '2';
export const emptyState = () => ({currency:'IDR',opening:0,demo:false,tx:[],budgets:[],goals:[],wallets:[]});
const obj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const id = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
const name = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 80;
const amount = (v,min=0) => Number.isSafeInteger(v) && v >= min && v <= MAX_AMOUNT;
const date = v => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v+'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === v;
};
const unique = (arr, key) => new Set(arr.map(x=>x[key])).size === arr.length;
export const validToken = id;
export const normalizeDetail = v => String(v??'').trim().normalize('NFKC').toLowerCase();
export const categoryKey = (cat,detail) => cat==='Other' ? 'Other:'+normalizeDetail(detail) : cat;
export const categoryLabel = (cat,detail) => cat==='Other' && detail ? 'Other · '+detail : cat==='Other' ? 'Other (unspecified)' : cat;
export const walletKey = w => JSON.stringify([w.kind,normalizeDetail(w.kindDetail),normalizeDetail(w.name)]);
export const walletKindLabel = w => w.kind==='Other'?'Other · '+w.kindDetail:w.kind;
export const walletIdOf = t => t.walletId??UNASSIGNED;
export const signedAmount = t => t.type==='income'?t.amount:t.type==='expense'?-t.amount:0;
export const totalOpening = s => s.opening+(s.wallets??[]).reduce((sum,w)=>sum+w.opening,0);
export const totalBalance = s => totalOpening(s)+s.tx.reduce((sum,t)=>sum+signedAmount(t),0);
export function walletBalances(s,rows=s.tx,includeOpening=true){
  const values=new Map([[UNASSIGNED,includeOpening?s.opening:0],...(s.wallets??[]).map(w=>[w.id,includeOpening?w.opening:0])]);
  for(const t of rows){
    if(t.type==='transfer'){
      values.set(t.fromWalletId,(values.get(t.fromWalletId)??0)-t.amount);
      values.set(t.toWalletId,(values.get(t.toWalletId)??0)+t.amount);
    }else{
      const w=walletIdOf(t);values.set(w,(values.get(w)??0)+signedAmount(t));
    }
  }
  return values;
}
export const transactionUsesWallet = (t,w) => t.type==='transfer'?(t.fromWalletId===w||t.toWalletId===w):walletIdOf(t)===w;
export const matchesBudget = (t,b) => t.type==='expense'&&categoryKey(t.cat,t.otherDetail)===categoryKey(b.cat,b.otherDetail);
const detailOK = x => x.cat==='Other' ? (x.otherDetail===undefined || name(x.otherDetail)) : x.otherDetail===undefined;
export function validateState(s) {
  if (!obj(s) || s.currency !== 'IDR' || typeof s.demo !== 'boolean' ||
      !amount(s.opening,-MAX_AMOUNT) || !Array.isArray(s.tx) ||
      !Array.isArray(s.budgets) || !Array.isArray(s.goals) ||
      s.tx.length > MAX_TRANSACTIONS || s.budgets.length > MAX_BUDGETS ||
      s.goals.length > MAX_GOALS || (s.wallets!==undefined&&!Array.isArray(s.wallets))) return false;
  // Old snapshots had no storage array; they remain readable without guessing where money was held.
  const wallets=s.wallets??[];
  if(wallets.length>MAX_WALLETS||!wallets.every(w=>obj(w)&&id(w.id)&&![UNASSIGNED,'all','__new_storage__'].includes(w.id)&&
    name(w.name)&&WALLET_KINDS.includes(w.kind)&&amount(w.opening,-MAX_AMOUNT)&&
    (w.kind==='Other'?name(w.kindDetail):w.kindDetail===undefined))||
    !unique(wallets,'id')||new Set(wallets.map(walletKey)).size!==wallets.length)return false;
  const refs=new Set([UNASSIGNED,...wallets.map(w=>w.id)]);
  if (!s.tx.every(t=>{
    if(!obj(t)||!id(t.id)||!name(t.name)||!amount(t.amount,1)||!date(t.date))return false;
    if(t.type==='transfer')return t.cat==='Transfer'&&refs.has(t.fromWalletId)&&refs.has(t.toWalletId)&&
      t.fromWalletId!==t.toWalletId&&t.walletId===undefined&&t.otherDetail===undefined&&t.counterparty===undefined;
    if(t.type!=='income'&&t.type!=='expense')return false;
    return (t.type==='income'?INCOME_CATS:EXPENSE_CATS).includes(t.cat)&&detailOK(t)&&
      (t.counterparty===undefined||name(t.counterparty))&&
      (t.walletId===undefined||refs.has(t.walletId))&&t.fromWalletId===undefined&&t.toWalletId===undefined;
  })) return false;
  if (!s.budgets.every(b=>obj(b)&&id(b.id)&&EXPENSE_CATS.includes(b.cat)&&detailOK(b)&&amount(b.limit,1))) return false;
  if (!s.goals.every(g=>obj(g)&&id(g.id)&&name(g.name)&&amount(g.target,1)&&amount(g.saved))) return false;
  if (!unique(s.tx,'id')||!unique(s.budgets,'id')||new Set(s.budgets.map(b=>categoryKey(b.cat,b.otherDetail))).size!==s.budgets.length||!unique(s.goals,'id')) return false;
  try { return new TextEncoder().encode(JSON.stringify(s)).length <= MAX_BYTES; } catch { return false; }
}
