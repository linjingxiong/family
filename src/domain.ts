import {newId} from './id';
export type Money = number;
export type BillType = 'expense' | 'income' | 'transfer' | 'refund';
export type PlanStatus = 'draft' | 'voting' | 'approved' | 'executing' | 'completed' | 'rejected' | 'noConsensus' | 'expired' | 'cancelled' | 'insufficient';
export type Member = {id: string; name: string; role: '管理员' | '成员'; active: boolean; photo?: string};
export type Category = {id:string; name:string; icon:string; tone:string};
export type Account = {id:string; name:string};
export type Attachment = {name:string; data:string};
export type ReceiptItem = {name:string; qty:string; unit:number|null; subtotal:number|null; image?:string; spec?:string};
export type BillReceipt = {merchant:string; branch:string; platform:string; payment:string; discount:number|null; items:ReceiptItem[]; merchantIcon?:string; platformIcon?:string};
export type MerchantReview = {member:string; merchant:string; stars:number; comment:string};
export type Bill = {receipt?:BillReceipt;id:string; type:BillType; amount:Money; category:string; member:string; date:string; account:string; toAccount?:string; note:string; attachment?:Attachment; plan?:string; refundOf?:string; removed?:boolean};
export type Budget = {month:string; status:'draft'|'active'|'closed'; items:Record<string,Money>; snapshot?: BudgetRow[]; version?:number; changes:{date:string; text:string}[]};
export type Ballot = {members:string[]; votes:Record<string, boolean>};
export type Supplement = {id:string; amount:Money; reason:string; author:string; status:PlanStatus; ballot:Ballot};
export type PlanCost = {name:string;amount:Money};
export type TripReference = {kind:'costs'|'highlights';index:number;label:string};
export type TripComment = {id:string;author:string;at:string;body:string;photo?:string;replyTo?:string;reference?:TripReference;templateReference?:string;reactions?:Record<string,'like'|'heart'>};
export type TripPhoto = {url:string; page:string; author:string; license:string};
export type TripHighlight = {title:string; detail:string; photo?:string; hearts?:string[]};
export type PlanTrip = {destination:string; activity:string; cover?:TripPhoto|'atmosphere'|{upload:string}; highlights?:TripHighlight[]};
export type Plan = {id:string; name:string; category:string; amount:Money; author:string; date:string; endDate?:string; costs?:PlanCost[]; reason:string; description:string; status:PlanStatus; ballot:Ballot; supplements:Supplement[]; attachment?:Attachment; participants?:string[]; image?:string; trip?:PlanTrip; tripComments?:TripComment[];templateProposal?:import('./template-model').Proposal;templatePolls?:Record<string,Record<string,number>>};
export type EntryKind = 'MONTHLY_SURPLUS'|'APPLICATION_LOCK'|'APPLICATION_RELEASE'|'PLAN_EXPENSE'|'PLAN_REFUND'|'ADJUSTMENT';
export type Entry = {id:string; kind:EntryKind; total:Money; locked:Money; date:string; note:string; actor:string; ref?:string; beforeT:Money; beforeL:Money};
export type GoalKind = 'buffer'|'travel'|'purchase'|'other';
export type LedgerGoal = {kind:GoalKind; name:string; amount:Money; targetDate:string};
export type CalendarEvent = {id:string; title:string; date:string; kind:'ritual'|'anniversary'|'birthday'; repeat:'none'|'weekly'|'monthly'|'yearly'; note:string; theme?:'dinner'|'movie'|'outdoor'; version?:number};
export type Family = {reviews?:MerchantReview[];id:string; name:string; demo:boolean; members:Member[]; categories:Category[]; accounts:Account[]; bills:Bill[]; budgets:Budget[]; plans:Plan[]; ledger:Entry[]; processed:string[]; goal?:LedgerGoal|null;hasRecordedBill?:boolean;budgetDate?:string;calendar?:CalendarEvent[]};
export type Workspace = {family:Family; member:string};
export type BudgetRow = {id:string; limit:Money; spent:Money; left:Money; over:Money};
export const date = '2026-11-30';
export const month = '2026-11';
export function today(f:Family) {
  if(f.demo)return date;
  const now=new Date();
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
}
export function monthEnd(m:string) {
  const [year,num]=m.split('-').map(Number);
  return new Date(Date.UTC(year,num,0)).toISOString().slice(0,10);
}
export const yuan = (n: number) => Math.round(n * 100);
export const money = (n: Money, compact = false) => '¥' + (n / 100).toLocaleString('zh-CN', {minimumFractionDigits: compact && n % 100 === 0 ? 0 : 2, maximumFractionDigits:2});
export const threshold = (n:number) => Math.floor(n/2)+1;
export const statusLabels: Record<PlanStatus,string> = {draft:'草稿',voting:'待审批',approved:'已批准',executing:'执行中',completed:'已完成',rejected:'已拒绝',noConsensus:'未达共识',expired:'已超时',cancelled:'已取消',insufficient:'资金不足'};
export const billLabels:Record<BillType,string> = {expense:'支出',income:'收入',transfer:'转账',refund:'退款'};
export const entryLabels:Record<EntryKind,string> = {MONTHLY_SURPLUS:'月度结余转入',APPLICATION_LOCK:'审批锁定',APPLICATION_RELEASE:'释放额度',PLAN_EXPENSE:'计划支出',PLAN_REFUND:'计划退款',ADJUSTMENT:'调整'};
export function cents(value: FormDataEntryValue | null, zero = false): Money {
  const text = String(value ?? '').trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text) || (!zero && Number(text) === 0)) throw Error('请输入有效人民币金额，最多两位小数。');
  const [whole, fraction = ''] = text.split('.');
  return Number(whole)*100 + Number(fraction.padEnd(2,'0'));
}
export function pool(f:Family) {
  const sums = f.ledger.reduce((a,e)=>({total:a.total+e.total,locked:a.locked+e.locked}),{total:0,locked:0});
  return {...sums, available:sums.total-sums.locked};
}
export const planHeld = (f:Family,id:string) => f.ledger.filter(e=>e.ref===id).reduce((sum,e)=>sum+e.locked,0);
export const approvedAmount = (f:Family,id:string) => f.ledger.filter(e=>e.ref===id&&e.kind==='APPLICATION_LOCK').reduce((sum,e)=>sum+e.locked,0);
export const planBills = (f:Family,id:string) => f.bills.filter(b=>b.plan===id&&!b.removed);
export const actual = (f:Family,id:string) => planBills(f,id).reduce((sum,b)=>sum+(b.type==='refund'?-b.amount:b.amount),0);
export const memberName = (f:Family,id:string) => f.members.find(m=>m.id===id)?.name ?? '已归档成员';
export const categoryName = (f:Family,id:string) => f.categories.find(c=>c.id===id)?.name ?? (id==='income'?'收入':id==='transfer'?'账户转账':'其他');
export const visibleBills = (f:Family) => f.bills.filter(b=>!b.removed);
export function totals(f:Family, prefix:string) {
  const bills = visibleBills(f).filter(b=>b.date.startsWith(prefix));
  const income = bills.filter(b=>b.type==='income').reduce((s,b)=>s+b.amount,0);
  const expense = bills.reduce((s,b)=>s+(b.type==='expense'?b.amount:b.type==='refund'?-b.amount:0),0);
  return {income,expense,balance:income-expense};
}
export function budgetRows(f:Family, b:Budget): BudgetRow[] {
  if (b.snapshot) return b.snapshot;
  return Object.entries(b.items).map(([id,limit])=>{
    const spent = visibleBills(f).filter(t=>!t.plan&&t.category===id&&t.date.startsWith(b.month)).reduce((s,t)=>s+(t.type==='expense'?t.amount:t.type==='refund'?-t.amount:0),0);
    return {id,limit,spent,left:Math.max(0,limit-spent),over:Math.max(0,spent-limit)};
  });
}
export const summation = (rows:BudgetRow[]) => rows.reduce((a,b)=>({limit:a.limit+b.limit,spent:a.spent+b.spent,left:a.left+b.left,over:a.over+b.over}),{limit:0,spent:0,left:0,over:0});
const active = (f:Family,id:string) => f.members.some(m=>m.id===id&&m.active);
function requireActive(f:Family,id:string) { if(!active(f,id)) throw Error('请使用有效家庭成员。'); }
function ledger(f:Family, kind:EntryKind, total:Money, locked:Money, note:string, actor:string, ref?: string, at=today(f)) {
  const b=pool(f);
  if (b.total+total < 0 || b.locked+locked < 0 || b.available+total-locked < 0) throw Error('预备池额度不足或状态已变化。');
  f.ledger.push({id:newId(),kind,total,locked,note,actor,ref,date:at,beforeT:b.total,beforeL:b.locked});
}
const emptyBallot = ():Ballot => ({members:[],votes:{}});
const voters = (f:Family,author:string):Ballot => ({members:f.members.filter(m=>m.active&&m.id!==author).map(m=>m.id),votes:{}});
const get = (f:Family,id:string) => {const p=f.plans.find(p=>p.id===id); if(!p) throw Error('申请不存在。'); return p;};
const budget = (f:Family,m:string) => {const b=f.budgets.find(b=>b.month===m); if(!b) throw Error('请先创建预算。'); return b;};
const pending = (p:Plan) => p.supplements.some(v=>v.status==='voting');
export const unfinishedSupplement = (p:Plan) => p.supplements.some(v=>v.status==='voting'||v.status==='draft');
const assertMoney = (n:number, zero=false) => {if(!Number.isSafeInteger(n)||n<(zero?0:1))throw Error('金额必须为有效的整数分。');};
export function atomic(f:Family,key:string,update:(next:Family)=>void):Family {
  if(f.processed.includes(key)) return f;
  const next=structuredClone(f);
  update(next);
  next.processed.push(key);
  return next;
}
export function saveBill(f:Family,b:Bill) {
  assertMoney(b.amount);
  requireActive(f,b.member);
  if(!/^\d{4}-\d{2}-\d{2}/.test(b.date)) throw Error('请选择交易日期。');
  if(!f.accounts.some(x=>x.id===b.account)) throw Error('请选择支付账户。');
  if (b.type==='transfer'&&(!f.accounts.some(x=>x.id===b.toAccount)||b.toAccount===b.account)) throw Error('转入账户必须与转出账户不同。');
  if((b.type==='expense'||b.type==='refund')&&!f.categories.some(x=>x.id===b.category))throw Error('请选择账单分类。');
  const previous=f.bills.find(x=>x.id===b.id);
  if(previous?.plan||b.plan) throw Error('请在关联计划里记录消费或退款。');
  if(f.budgets.some(x=>x.status==='closed'&&(b.date.startsWith(x.month)||previous?.date.startsWith(x.month)))) throw Error('已结算月份保留原始账单。历史调整规则待确认。');
  if(previous) Object.assign(previous,b); else f.bills.push(b);
}
export function removeBill(f:Family,id:string) {
  const b=f.bills.find(x=>x.id===id);
  if(!b||b.plan) throw Error('请在计划内处理关联账单。');
  if(f.budgets.some(x=>x.status==='closed'&&b.date.startsWith(x.month))) throw Error('该月份已结算，历史调整规则待确认。');
  b.removed=true;
}
export function setBudget(f:Family,m:string,items:Budget['items'],publish:boolean) {
  if(!/^\d{4}-\d{2}$/.test(m)) throw Error('月份格式无效。');
  const current=f.budgets.find(x=>x.month===m);
  if(current?.status==='closed') throw Error('历史预算保留结算快照。');
  for(const amount of Object.values(items))assertMoney(amount,true);
  if(publish&&!Object.values(items).some(n=>n>0)) throw Error('请设置至少一个类别的预算。');
  const b=current??{month:m,items:{},status:'draft' as const,changes:[]};
  b.items=items;
  if(publish)b.status='active';
  b.changes.push({date:today(f),text:publish?'发布月度预算':current?'调整分类预算':'创建预算草稿'});
  if(!current)f.budgets.push(b);
}
export function moveBudget(f:Family,m:string,from:string,to:string,amount:Money) {
  assertMoney(amount);
  const b=budget(f,m);
  if(b.status!=='active'||from===to||b.items[from]===undefined||b.items[to]===undefined||b.items[from]<amount) throw Error('请检查调拨分类和来源额度。');
  b.items[from]-=amount;
  b.items[to]+=amount;
  b.changes.push({date:today(f),text:categoryName(f,from)+' → '+categoryName(f,to)+' '+money(amount)});
}
export function settleBudget(f:Family,m:string,actor:string) {
  const b=budget(f,m);
  if(b.status==='closed')return;
  if(b.status!=='active'||monthEnd(m)>today(f))throw Error('已发布预算可在当月最后一天或之后结算。');
  b.snapshot=budgetRows(f,b);
  b.status='closed';
  ledger(f,'MONTHLY_SURPLUS',summation(b.snapshot).left,0,m+' 分类结余转入',actor,m);
}
export type PlanInput = Omit<Plan,'status'|'ballot'|'supplements'>;
export function savePlan(f:Family,p:PlanInput,submit:boolean) {
  assertMoney(p.amount);
  if(!p.name.trim()||!p.category||!p.reason.trim()||!p.date) throw Error('填写名称、分类、执行时间与申请理由后继续。');
  if(p.endDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(p.endDate)||p.endDate<p.date))throw Error('返回日期须在出发日期当天或之后。');
  if(p.costs){
    if(!p.costs.length)throw Error('请填写至少一项费用明细。');
    for(const cost of p.costs){
      if(!cost.name.trim()||cost.name.length>40)throw Error('请填写有效的费用项目名称。');
      assertMoney(cost.amount);
    }
    if(p.costs.reduce((sum,cost)=>sum+cost.amount,0)!==p.amount)throw Error('申请金额须等于费用明细合计。');
  }
  requireActive(f,p.author);
  const old=f.plans.find(x=>x.id===p.id);
  if(old&&(!['draft','insufficient'].includes(old.status)||p.author!==old.author)) throw Error('该申请现在无法编辑。');
  const plan:Plan={...p,status:submit?'voting':'draft',ballot:submit?voters(f,p.author):emptyBallot(),supplements:[]};
  if(old)Object.assign(old,plan);else f.plans.push(plan);
}
export function vote(f:Family, id:string, member:string, yes:boolean, supplement?:string, at=today(f)) {
  requireActive(f,member);
  const p=get(f,id);
  const voting=supplement?p.supplements.find(s=>s.id===supplement):p;
  if(!voting||voting.status!=='voting'||!voting.ballot.members.includes(member)||member===voting.author) throw Error('当前成员没有此申请的投票资格。');
  if(Object.hasOwn(voting.ballot.votes,member))throw Error('每位成员只能投票一次。');
  const b=voting.ballot;
  b.votes[member]=yes;
  const values=Object.values(b.votes), approvals=values.filter(Boolean).length, needed=threshold(b.members.length);
  if(approvals>=needed){
    if(pool(f).available<voting.amount){voting.status='insufficient';return;}
    ledger(f,'APPLICATION_LOCK',0,voting.amount,(supplement?'追加批准 · ':'计划批准 · ')+p.name,member,p.id,at);
    voting.status='approved';
  } else if(values.length-approvals>=needed) voting.status='rejected';
  else if(values.length===b.members.length) voting.status='noConsensus';
}
export function supplementPlan(f:Family,id:string,actor:string,amount:Money,reason:string,submit=true) {
  const p=get(f,id);
  assertMoney(amount);
  if(!reason.trim()||p.author!==actor||!['executing','approved'].includes(p.status)||unfinishedSupplement(p))throw Error('只有申请人可提交追加，且须先处理未完成的追加。');
  p.supplements.push({id:newId(),amount,reason,author:actor,status:submit?'voting':'draft',ballot:submit?voters(f,actor):emptyBallot()});
}
export function submitSupplement(f:Family,id:string,sid:string,actor:string) {
  const p=get(f,id), s=p.supplements.find(x=>x.id===sid);
  if(!s||s.author!==actor||!['draft','insufficient'].includes(s.status)||!['approved','executing'].includes(p.status)||pending(p))throw Error('此追加申请当前不可提交。');
  s.status='voting'; s.ballot=voters(f,actor);
}
export function withdrawSupplement(f:Family,id:string,sid:string,actor:string) {
  const p=get(f,id), s=p.supplements.find(x=>x.id===sid);
  if(!s||s.author!==actor||!['draft','voting'].includes(s.status))throw Error('此追加申请不可撤回。');
  s.status='cancelled';
}
export function transition(f:Family,id:string,actor:string,operation:'start'|'cancel'|'complete') {
  const p=get(f,id);
  if(p.author!==actor)throw Error('请切换到计划申请人。');
  if(operation==='start'){
    if(p.status!=='approved')throw Error('计划通过审批后才能开始执行。');
    p.status='executing';return;
  }
  if(operation==='complete'&&(p.status!=='executing'||unfinishedSupplement(p)))throw Error('请先处理未完成的追加审批。');
  if(operation==='cancel'&&!['voting','approved','executing'].includes(p.status))throw Error('该计划无法取消。');
  const held=planHeld(f,id);
  if(held>0)ledger(f,'APPLICATION_RELEASE',0,-held,'计划'+(operation==='complete'?'结算':'取消')+' · '+p.name,actor,id);
  if(operation==='cancel')p.supplements.filter(s=>s.status==='voting'||s.status==='draft').forEach(s=>s.status='cancelled');
  p.status=operation==='complete'?'completed':'cancelled';
}
export function planPayment(f:Family,id:string,b:Bill) {
  const p=get(f,id);
  if(f.bills.some(x=>x.id===b.id))return;
  assertMoney(b.amount);requireActive(f,b.member);
  if(!f.accounts.some(a=>a.id===b.account)||!b.date)throw Error('请填写交易日期与账户。');
  if(b.type==='expense'){
    if(p.status!=='executing')throw Error('请先开始执行计划。');
    if(b.amount>planHeld(f,id))throw Error('金额超出剩余批准额度，请先发起追加申请并通过审批。');
    ledger(f,'PLAN_EXPENSE',-b.amount,-b.amount,b.note||p.name,b.member,id,b.date);
  }else if(b.type==='refund'){
    const source=planBills(f,id).find(x=>x.id===b.refundOf&&x.type==='expense');
    const refunded=planBills(f,id).filter(x=>x.type==='refund'&&x.refundOf===b.refundOf).reduce((s,x)=>s+x.amount,0);
    if(!source||refunded+b.amount>source.amount||!['executing','completed','cancelled'].includes(p.status))throw Error('退款不能超过对应支出的可退金额。');
    ledger(f,'PLAN_REFUND',b.amount,p.status==='executing'?b.amount:0,b.note||'退款 · '+p.name,b.member,id,b.date);
  }else throw Error('计划仅支持费用和对应退款。');
  f.bills.push({...b,plan:id,category:p.category});
}
export const standardCategories:Category[]=[
  {id:'food',name:'餐饮美食',icon:'food',tone:'peach'},{id:'shop',name:'日常购物',icon:'shop',tone:'purple'},
  {id:'travel',name:'交通出行',icon:'car',tone:'blue'},{id:'fun',name:'休闲娱乐',icon:'game',tone:'rose'},
  {id:'home',name:'家庭生活',icon:'home',tone:'mint'}
];
export function newFamily(name:string,owner:string):Workspace {
  if(!name.trim()||!owner.trim())throw Error('请填写家庭名称和姓名。');
  return {family:{id:newId(),name,demo:false,members:[{id:'owner',name:owner,role:'管理员',active:true}],categories:structuredClone(standardCategories),accounts:[],bills:[],budgets:[],plans:[],ledger:[],processed:[]},member:'owner'};
}
export function demo():Workspace {
  const members:Member[]=[{id:'mom',name:'妈妈',role:'管理员',active:true,photo:'/images/mom.jpg'},{id:'dad',name:'爸爸',role:'成员',active:true,photo:'/images/dad.jpg'},{id:'daughter',name:'小禾',role:'成员',active:true,photo:'/images/daughter.jpg'}];
  const f:Family={id:'demo',name:'Lawrence 家庭',demo:true,members,categories:structuredClone(standardCategories),accounts:[{id:'card',name:'家庭银行卡'},{id:'wallet',name:'微信钱包'},{id:'cash',name:'现金'}],bills:[],budgets:[],plans:[],ledger:[],processed:[]};
  const ids=['food','shop','travel','fun','home'];
  const items=Object.fromEntries(ids.map((id,i)=>[id,yuan([3000,2500,1500,1200,1800][i])]));
  const bill=(id:string,type:BillType,amount:number,category:string,day:string,note:string, who='mom')=>f.bills.push({id,type,amount:yuan(amount),category,date:day,note,member:who,account:'card'});
  const histories=[[8200,5600],[8800,6300],[9600,7100],[10300,7800],[10050,6250]];
  histories.forEach(([income,out],i)=>{
    const m='2026-'+String(i+6).padStart(2,'0');
    bill(m+'-income','income',income,'income',m+'-05','家庭月度收入','dad');
    const allocated=[.34,.24,.15,.10].map(ratio=>Math.floor(out*ratio));
    ids.forEach((id,n)=>bill(m+id,'expense',allocated[n]??out-allocated.reduce((a,b)=>a+b,0),id,m+'-'+(12+n),['餐饮消费','日用品采购','通勤费用','家庭娱乐','住房与水电'][n],n%2?'mom':'dad'));
    const lastDay=new Date(Date.UTC(2026,i+6,0)).toISOString().slice(0,10);
    const b:Budget={month:m,status:'active',items:{...items},changes:[]};f.budgets.push(b);b.snapshot=budgetRows(f,b);b.status='closed';
    if(i===3){
      const amount=yuan(3100);
      f.plans.push({id:'summer',name:'秋季家庭短途游',category:'travel',amount,author:'dad',date:'2026-09-27',reason:'全家周末短途旅行。',description:'',status:'completed',ballot:{members:['mom','daughter'],votes:{mom:true,daughter:true}},supplements:[],image:'/images/trip.jpg'});
      ledger(f,'APPLICATION_LOCK',0,amount,'计划批准 · 秋季家庭短途游','mom','summer','2026-09-24');
      ledger(f,'PLAN_EXPENSE',-amount,-amount,'秋季旅行费用','dad','summer','2026-09-27');
      f.bills.push({id:'summer-out',type:'expense',amount,category:'travel',member:'dad',date:'2026-09-27',account:'card',note:'秋季旅行费用',plan:'summer'});
    }
    ledger(f,'MONTHLY_SURPLUS',summation(b.snapshot).left,0,m+' 分类结余转入','mom',m,lastDay);
  });
  f.budgets.push({month,status:'active',items,changes:[{date:'2026-11-01',text:'发布月度预算'}]});
  bill('salary','income',11900,'income','2026-11-05','家庭月度收入','dad');
  [['food',2342,'家庭餐饮','07'],['shop',1384,'日常物品采购','09'],['travel',1050,'公共交通与加油','12'],['fun',720,'电影和周末活动','15'],['home',1360,'住房与水电','19']].forEach(([id,value,note,d],i)=>bill('daily-'+id,'expense',Number(value),String(id),'2026-11-'+d,String(note),i%2?'mom':'dad'));
  bill('recent-food','expense',268,'food','2026-11-26','家庭聚餐','dad');
  bill('recent-shop','expense',126,'shop','2026-11-28','超市采购');
  const specs=[['trip','元旦家庭旅行','travel',3000,'dad','2027-01-01','一起去厦门过元旦，额度包含往返机票和两晚住宿。','/images/trip.jpg'],['coffee','购买家庭咖啡机','home',3000,'mom','2026-12-15','购置一台家用半自动咖啡机，满足日常使用。','/images/coffee.jpg'],['winter','冬日亲子出游','travel',4000,'dad','2026-12-05','周末参观展馆，额度用于交通与住宿。','/images/trip.jpg']] as const;
  for(const [id,name,category,amount,author,on,reason,image] of specs)savePlan(f,{id,name,category,amount:yuan(amount),author,date:on,reason,image,description:'',participants:members.map(m=>m.id)},true);
  f.plans.find(p=>p.id==='trip')!.ballot.votes.daughter=true;
  vote(f,'winter','mom',true,undefined,'2026-11-21');
  vote(f,'winter','daughter',true,undefined,'2026-11-22');
  transition(f,'winter','dad','start');
  planPayment(f,'winter',{id:'flight',type:'expense',amount:yuan(1000),category:'travel',member:'dad',date:'2026-11-25',account:'card',note:'机票定金'});
  return {family:f,member:'mom'};
}
