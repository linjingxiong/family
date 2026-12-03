import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {test} from 'node:test';
import {guideKey,onboardingStage} from '../src/onboarding';
import {actual,approvedAmount,atomic,budgetRows,cents,demo,newFamily,planHeld,planPayment,pool,saveBill,savePlan,settleBudget,submitSupplement,summation,supplementPlan,threshold,transition,vote,yuan,type Family,type PlanInput} from '../src/domain';

if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto});
test('共享引导根据真实数据推进，不因删掉最后一笔账重新开始',()=>{
  const {family}=newFamily('空账本','管理员');
  assert.equal(onboardingStage(false,'',null,false),'auth');
  assert.equal(onboardingStage(true,'',null,true),'family');
  assert.equal(onboardingStage(true,family.id,null,true),'loading');
  assert.equal(onboardingStage(true,'other',family,true),'loading');
  assert.equal(onboardingStage(true,family.id,family,true),'goal');
  assert.equal(onboardingStage(true,family.id,family,false),'first-bill');
  family.goal={kind:'travel',name:'家庭出游',amount:100000,targetDate:'2027-08-01'};
  assert.equal(onboardingStage(true,family.id,family,true),'first-bill');
  family.hasRecordedBill=true;
  assert.equal(onboardingStage(true,family.id,family,true),'ready');
  assert.notEqual(guideKey('a',family.id,'goal'),guideKey('b',family.id,'goal'));
  assert.notEqual(guideKey('a',family.id,'goal'),guideKey('a','another','goal'));
  assert.equal(guideKey('a',family.id,'family'),guideKey('a','','family'));
});
const applicant='dad';
const plan=(id:string,amount=3000):PlanInput=>({id,name:'计划 '+id,amount:yuan(amount),author:applicant,category:'travel',date:'2026-12-01',reason:'全家出行',description:''});
const payment=(id:string,amount:number,refundOf?:string)=>({id,amount:yuan(amount),member:applicant,account:'card',date:'2026-11-30',category:'travel',note:'费用',type:refundOf?'refund' as const:'expense' as const,refundOf});
const approve=(f:Family,id:string)=>{vote(f,id,'mom',true);vote(f,id,'daughter',true);};

test('演示数据与预算、现金账本、预备池一致',()=>{
  const {family:f}=demo();
  assert.deepEqual(pool(f),{total:yuan(12850),locked:yuan(3000),available:yuan(9850)});
  const b=f.budgets.find(x=>x.month==='2026-11')!;
  assert.deepEqual(summation(budgetRows(f,b)),{limit:yuan(10000),spent:yuan(7250),left:yuan(2750),over:0});
  for(const row of f.budgets.filter(b=>b.status==='closed'))assert.equal(f.ledger.find(e=>e.ref===row.month)?.total,summation(row.snapshot!).left);
});
test('月末正结余只转入一次且不与超支互相抵消',()=>{
  const {family:f}=demo();
  const budget=f.budgets.find(x=>x.month==='2026-11')!;
  budget.items.food=yuan(2600);
  const sum=summation(budgetRows(f,budget));
  assert.equal(sum.over,yuan(10));assert.equal(sum.left,yuan(2360));
  settleBudget(f,'2026-11','mom');settleBudget(f,'2026-11','mom');
  assert.equal(f.ledger.filter(e=>e.ref==='2026-11').length,1);
  assert.equal(pool(f).total,yuan(15210));
  assert.throws(()=>saveBill(f,{...f.bills[0],id:'late',date:'2026-11-01'}),/已结算/);
});
test('两人、三人、四人家庭的严格多数与申请人排除',()=>{
  assert.deepEqual([1,2,3].map(threshold),[1,2,2]);
  for(const count of [1,2,3]){
    const {family:f}=demo();
    if(count===1)f.members[2].active=false;
    if(count===3)f.members.push({id:'new',name:'新成员',role:'成员',active:true});
    savePlan(f,plan('new'),true);
    assert.throws(()=>vote(f,'new',applicant,true),/资格/);
    assert.equal(planHeld(f,'new'),0);
    vote(f,'new','mom',true);
    if(count>1){assert.equal(planHeld(f,'new'),0);vote(f,'new','daughter',true);}
    assert.equal(planHeld(f,'new'),yuan(3000));
  }
});
test('平票无共识、严格多数反对拒绝，空投票组保持待审批',()=>{
  const {family:f}=demo();
  savePlan(f,plan('tie'),true);vote(f,'tie','mom',true);
  assert.throws(()=>vote(f,'tie','mom',false),/一次/);vote(f,'tie','daughter',false);
  assert.equal(f.plans.find(x=>x.id==='tie')?.status,'noConsensus');
  savePlan(f,plan('no'),true);vote(f,'no','mom',false);vote(f,'no','daughter',false);
  assert.equal(f.plans.find(x=>x.id==='no')?.status,'rejected');
  f.members.forEach(m=>{if(m.id!==applicant)m.active=false;});
  savePlan(f,plan('alone'),true);
  assert.equal(f.plans.find(x=>x.id==='alone')?.status,'voting');assert.equal(planHeld(f,'alone'),0);
});
test('竞争申请复核额度，后一个通过投票也不会超锁',()=>{
  const {family:f}=demo();
  savePlan(f,plan('first',6000),true);savePlan(f,plan('second',6000),true);
  approve(f,'first');approve(f,'second');
  assert.equal(planHeld(f,'first'),yuan(6000));assert.equal(planHeld(f,'second'),0);
  assert.equal(f.plans.find(x=>x.id==='second')?.status,'insufficient');
  assert.equal(pool(f).available,yuan(3850));
});
test('逐笔扣款、退款幂等，结算只释放锁定',()=>{
  const {family:f}=demo();
  savePlan(f,plan('travel'),true);approve(f,'travel');transition(f,'travel',applicant,'start');
  const bill=payment('new-bill',2800);
  planPayment(f,'travel',bill);planPayment(f,'travel',bill);
  assert.equal(actual(f,'travel'),yuan(2800));assert.equal(planHeld(f,'travel'),yuan(200));
  assert.equal(pool(f).available,yuan(6850));
  planPayment(f,'travel',payment('refund',100,'new-bill'));
  assert.equal(planHeld(f,'travel'),yuan(300));
  transition(f,'travel',applicant,'complete');
  assert.equal(planHeld(f,'travel'),0);
  assert.equal(pool(f).available,yuan(7150));
  planPayment(f,'travel',payment('post',200,'new-bill'));planPayment(f,'travel',payment('post',200,'new-bill'));
  assert.equal(pool(f).available,yuan(7350));assert.equal(planHeld(f,'travel'),0);
  assert.throws(()=>planPayment(f,'travel',payment('over',2501,'new-bill')),/退款/);
});
test('追加独立审批，未批准不能消费，取消保留已花金额',()=>{
  const {family:f}=demo();
  assert.throws(()=>planPayment(f,'winter',payment('too-high',3100)),/追加/);
  supplementPlan(f,'winter',applicant,yuan(1500),'增加行程');
  const p=f.plans.find(p=>p.id==='winter')!;
  const extra=p.supplements[0];
  assert.throws(()=>transition(f,'winter',applicant,'complete'),/追加/);
  vote(f,p.id,'mom',false,extra.id);vote(f,p.id,'daughter',false,extra.id);
  assert.equal(approvedAmount(f,p.id),yuan(4000));
  supplementPlan(f,p.id,applicant,yuan(1000),'调整请求',false);
  const draft=p.supplements[1];
  submitSupplement(f,p.id,draft.id,applicant);
  vote(f,p.id,'mom',true,draft.id);vote(f,p.id,'daughter',true,draft.id);
  assert.equal(approvedAmount(f,p.id),yuan(5000));
  const before=pool(f).total;
  transition(f,p.id,applicant,'cancel');
  assert.equal(actual(f,p.id),yuan(1000));assert.equal(pool(f).total,before);assert.equal(planHeld(f,p.id),0);
});
test('工作区隔离、整数分校验和原子操作回滚',()=>{
  const {family:f}=demo();const other=newFamily('新家庭','测试').family;
  assert.deepEqual(pool(other),{total:0,locked:0,available:0});
  assert.equal(cents('17.08'),1708);assert.throws(()=>cents('17.008'));
  assert.throws(()=>atomic(f,'rollback',next=>{next.name='被回滚';throw Error('失败');}));
  assert.equal(f.name,'Lawrence 家庭');
  const modified=atomic(f,'change',next=>{next.name='新名称';});
  assert.equal(atomic(modified,'change',()=>assert.fail('重复操作执行')),modified);
});
