// Shared client/server record validation. Monetary values are whole Indonesian rupiah.
export const MAX_AMOUNT = 999999999999;
export const MAX_BYTES = 900000;
export const MAX_TRANSACTIONS = 4000;
export const MAX_GOALS = 200;
export const EXPENSE_CATS = ['Housing','Food','Transport','Shopping','Entertainment','Health','Utilities','Other'];
export const INCOME_CATS = ['Salary','Freelance','Gift','Other'];
export const emptyState = () => ({currency:'IDR',opening:0,demo:false,tx:[],budgets:[],goals:[]});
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
export function validateState(s) {
  if (!obj(s) || s.currency !== 'IDR' || typeof s.demo !== 'boolean' ||
      !amount(s.opening,-MAX_AMOUNT) || !Array.isArray(s.tx) ||
      !Array.isArray(s.budgets) || !Array.isArray(s.goals) ||
      s.tx.length > MAX_TRANSACTIONS || s.budgets.length > EXPENSE_CATS.length ||
      s.goals.length > MAX_GOALS) return false;
  if (!s.tx.every(t=>obj(t)&&id(t.id)&&name(t.name)&&amount(t.amount,1)&&date(t.date)&&
      (t.type==='income'?INCOME_CATS.includes(t.cat):t.type==='expense'&&EXPENSE_CATS.includes(t.cat)))) return false;
  if (!s.budgets.every(b=>obj(b)&&id(b.id)&&EXPENSE_CATS.includes(b.cat)&&amount(b.limit,1))) return false;
  if (!s.goals.every(g=>obj(g)&&id(g.id)&&name(g.name)&&amount(g.target,1)&&amount(g.saved))) return false;
  if (!unique(s.tx,'id')||!unique(s.budgets,'id')||!unique(s.budgets,'cat')||!unique(s.goals,'id')) return false;
  try { return new TextEncoder().encode(JSON.stringify(s)).length <= MAX_BYTES; } catch { return false; }
}
