import {useEffect,useRef,useState,type FormEvent} from 'react';
import {CalendarDays,Check,ChevronLeft,ChevronRight} from 'lucide-react';
import {cents,money,type GoalKind,type LedgerGoal} from './domain';
import {Card,Drawer,IconTile} from './ui';

const choices: {id:GoalKind;name:string;detail:string;icon:string}[]=[
  {id:'buffer',name:'家庭备用金',detail:'为意外开销留一笔余量',icon:'pool'},
  {id:'travel',name:'家庭旅行',detail:'为一次共同出行做准备',icon:'plane'},
  {id:'purchase',name:'家庭大件',detail:'为家电或家具预留资金',icon:'shop'},
  {id:'other',name:'自定义目标',detail:'从一件家人想完成的事开始',icon:'plan'},
];
const steps=['选择目标','金额与日期','确认目标'];
function installments(date:string,today:string){
  const [year,month]=date.split('-').map(Number);
  const [currentYear,currentMonth]=today.split('-').map(Number);
  return Math.max(1,(year-currentYear)*12+month-currentMonth+1);
}
export function GoalCard({goal,onOpen}:{goal?:LedgerGoal|null;onOpen?:()=>void}){
  if(!goal&&!onOpen)return null;
  const choice=choices.find(item=>item.id===goal?.kind);
  return <Card className="goal-card">
    <IconTile name={choice?.icon??'plan'}/>
    <div className="goal-summary"><span>家庭目标</span><strong>{goal?.name??'设定第一个家庭目标'}</strong>
      {goal?<small><CalendarDays size={14}/>{goal.targetDate} · 目标金额 <b>{money(goal.amount)}</b></small>:<small>用三个步骤，把想做的事变成清晰的金额和日期。</small>}</div>
    {onOpen&&<button className="button outline" onClick={onOpen}>{goal?'编辑目标':'开始设置'}<ChevronRight size={15}/></button>}
  </Card>;
}

export function GoalWizard({existing,today,close,save,finish,previewStep}:{existing?:LedgerGoal|null;today:string;close:()=>void;save:(goal:LedgerGoal)=>void|Promise<void>;finish:()=>void;previewStep?:0|1|2}){
  const [currentStep,setStep]=useState(0),[kind,setKind]=useState<GoalKind|undefined>(existing?.kind);
  const step=previewStep??currentStep;
  const preview=previewStep!==undefined;
  const [name,setName]=useState(existing?.name??''),[amount,setAmount]=useState(existing?String(existing.amount/100):'');
  const [targetDate,setDate]=useState(existing?.targetDate??''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [review,setReview]=useState<LedgerGoal|undefined>(preview?existing??undefined:undefined);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(!preview)heading.current?.focus({preventScroll:true});},[step,preview]);
  function select(next:typeof choices[number]){
    setKind(next.id);
    setName(previous=>!previous||choices.some(c=>c.name===previous)?next.id==='other'?'':next.name:previous);
  }
  async function advance(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    setError('');
    if(step===0){if(kind)setStep(1);return;}
    if(step===1){
      try{
        if(!kind||!name.trim()||targetDate<today)throw Error('请填写目标名称，并选择今天或之后的日期。');
        setReview({kind,name:name.trim(),amount:cents(amount),targetDate});setStep(2);
      }catch(ex){setError(ex instanceof Error?ex.message:'请检查目标信息。');}
      return;
    }
    if(!review||busy)return;
    setBusy(true);
    try{await save(review);finish();}catch(ex){setError(ex instanceof Error?ex.message:'暂时无法保存，请重试。');}finally{setBusy(false);}
  }
  const months=review?installments(review.targetDate,today):1;
  return <Drawer presentation="onboarding" title={existing&&!preview?'编辑家庭目标':'设置家庭目标'} onClose={()=>{if(!busy)close();}}
    footer={<><button className="button outline" disabled={busy} onClick={()=>{if(step){setError('');setStep(step-1);}else close();}}>{step>0&&<ChevronLeft size={16}/>} {step?'上一步':existing?'取消':'稍后设置'}</button>
      <button form="goal-wizard" type="submit" className="button primary" disabled={busy||(step===0&&!kind)}>{busy?'保存中…':step===2?'保存目标':'下一步'}{step===2?<Check size={16}/>:<ChevronRight size={16}/>}</button></>}>
    <ol className="goal-steps" aria-label="设置进度">{steps.map((label,index)=><li key={label} className={step===index?'current':step>index?'done':''} aria-current={step===index?'step':undefined}><span>{step>index?<Check size={14}/>:index+1}</span>{label}</li>)}</ol>
    <form id="goal-wizard" className="goal-form" data-step={step} onSubmit={advance}>
      <h3 ref={heading} tabIndex={-1}>{['想先完成哪件事？','把目标写成金额和日期','确认你的家庭目标'][step]}</h3>
      {step===0&&<fieldset className="goal-choices" aria-label="目标类型" disabled={preview}>{choices.map(choice=><label className={kind===choice.id?'selected':''} key={choice.id}><input type="radio" name="goal-kind" checked={kind===choice.id} onChange={()=>select(choice)}/><IconTile name={choice.icon}/><span><strong>{choice.name}</strong><small>{choice.detail}</small></span></label>)}</fieldset>}
      {step===1&&<div className="goal-fields"><label>目标名称<input name="name" required maxLength={40} value={name} readOnly={preview} onChange={e=>setName(e.target.value)}/></label><label>目标金额（元）<input name="amount" required inputMode="decimal" placeholder="例如 3000" value={amount} readOnly={preview} onChange={e=>setAmount(e.target.value)}/></label><label>希望完成的日期<input name="date" type="date" required min={today} value={targetDate} readOnly={preview} onChange={e=>setDate(e.target.value)}/></label></div>}
      {step===2&&review&&<div className="goal-review"><div className="goal-review-main"><span>{review.name}</span><strong>{money(review.amount)}</strong></div><div className="detail-line"><span>目标日期</span><strong>{review.targetDate}</strong></div><div className="detail-line"><span>每月参考储蓄</span><strong>{money(Math.ceil(review.amount/months))}</strong></div><p className="muted">按本月到目标月共 {months} 个月平均分摊。设置目标不会生成账单或锁定预备池。</p></div>}
      {error&&<p role="alert" className="form-error">{error}</p>}
    </form>
  </Drawer>;
}
