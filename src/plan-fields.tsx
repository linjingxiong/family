import React, {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {CalendarDays,ChevronDown,ChevronLeft,ChevronRight,Plus,Trash2} from 'lucide-react';
import {cents,type Plan,type PlanCost} from './domain';
import {newId} from './id';
import {Amount,monthLabel,shortDate} from './ui';

const weekdays=['一','二','三','四','五','六','日'];
const dateKey=(date:Date)=>date.toISOString().slice(0,10);

export function planDateLabel(plan:Pick<Plan,'date'|'endDate'>,full=false){
  const start=full?plan.date:shortDate(plan.date);
  if(!plan.endDate||plan.endDate===plan.date)return start;
  const end=full||plan.date.slice(0,4)!==plan.endDate.slice(0,4)?plan.endDate:shortDate(plan.endDate);
  return start+' — '+end;
}

type DateSelection={start:string;end:string};
export function PlanDateRange({today,startDate='',endDate=startDate,label='计划日期',single=false,allowSingle=false,inline=false,value,onChange}:{today:string;startDate?:string;endDate?:string;label?:string;single?:boolean;allowSingle?:boolean;inline?:boolean;value?:DateSelection;onChange?:(selection:DateSelection)=>void}){
  const [stored,setRange]=useState({start:startDate,end:endDate});
  const range=value??stored;
  const [pending,setPending]=useState(range);
  const [month,setMonth]=useState((startDate||today).slice(0,7));
  const [expanded,setOpen]=useState(false);
  const open=inline||expanded;
  const root=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const panelId=useId();
  const first=new Date(month+'-01T00:00:00Z');
  const endOfMonth=new Date(first);
  endOfMonth.setUTCMonth(first.getUTCMonth()+1,0);
  const leading=(first.getUTCDay()+6)%7;
  const caption=single||allowSingle?'选择日期':label==='计划日期'?'选择出发和返回日期':'选择起止日期';

  useLayoutEffect(()=>{
    if(!open||inline)return;
    const popover=panel.current;
    if(!popover)return;
    function position(){
      if(!popover||!trigger.current||typeof popover.showPopover!=='function')return;
      const dialog=trigger.current.closest('dialog')?.getBoundingClientRect();
      const button=trigger.current.getBoundingClientRect();
      if(!dialog)return;
      const width=Math.min(304,innerWidth-24);
      const x=dialog.right+12+width<=innerWidth-12?dialog.right+12:
        dialog.left-12-width>=12?dialog.left-12-width:
        value?Math.max(12,Math.min(button.left,innerWidth-width-12)):undefined;
      if(x===undefined){
        if(popover.matches(':popover-open'))popover.hidePopover();
        popover.removeAttribute('popover');
        delete popover.dataset.floating;
        return;
      }
      popover.setAttribute('popover','manual');
      popover.dataset.floating='true';
      if(!popover.matches(':popover-open'))popover.showPopover();
      popover.style.left=x+'px';
      const narrow=value&&x>=dialog.left&&x<dialog.right;
      const top=narrow?(button.bottom+popover.offsetHeight+6<=innerHeight-12?button.bottom+6:button.top-popover.offsetHeight-6):button.top;
      popover.style.top=Math.max(12,Math.min(top,innerHeight-popover.offsetHeight-12))+'px';
    }
    position();
    if(!popover.dataset.floating)popover.scrollIntoView({block:'nearest'});
    window.addEventListener('resize',position);
    document.addEventListener('scroll',position,true);
    return ()=>{
      window.removeEventListener('resize',position);
      document.removeEventListener('scroll',position,true);
      if(popover.matches(':popover-open'))popover.hidePopover();
    };
  },[month,open,inline,Boolean(value)]);

  useEffect(()=>{
    if(!open||inline)return;
    function outside(event:PointerEvent){if(!root.current?.contains(event.target as Node))setOpen(false);}
    document.addEventListener('pointerdown',outside);
    return ()=>document.removeEventListener('pointerdown',outside);
  },[open,inline]);

  function dismiss(){setOpen(false);trigger.current?.focus();}
  function pick(value:string){
    if(single)setPending({start:value,end:value});
    else if(!pending.start||pending.end||value<pending.start)setPending({start:value,end:''});
    else setPending({...pending,end:value});
  }
  function step(offset:number){
    const next=new Date(first);
    next.setUTCMonth(next.getUTCMonth()+offset);
    const year=next.getUTCFullYear();
    if(year>=1&&year<=9999)setMonth(dateKey(next).slice(0,7));
  }

  return <div className="plan-date-range" ref={root} onKeyDown={event=>{
    if(event.key==='Escape'&&open&&!inline){event.preventDefault();event.stopPropagation();dismiss();}
  }}>
    {!inline&&<label htmlFor={panelId+'-trigger'}>{label}</label>}
    {!onChange&&<><input type="hidden" name="date" value={range.start}/><input type="hidden" name="endDate" value={range.end}/></>}
    {!inline&&<button className="plan-date-trigger" type="button" id={panelId+'-trigger'} ref={trigger} aria-expanded={open} aria-controls={open?panelId:undefined} onClick={()=>{
      if(open){dismiss();return;}
      setPending(range);setMonth((range.start||today).slice(0,7));setOpen(true);
    }}><CalendarDays size={18} aria-hidden="true"/><span>{range.start?planDateLabel({date:range.start,endDate:range.end}):caption}</span><ChevronDown size={15} aria-hidden="true"/></button>}
    {open&&<div className="plan-date-panel" id={panelId} ref={panel} role="group" aria-label={caption}>
      {!single&&<div className="plan-date-endpoints" aria-live="polite"><span>{allowSingle||label==='计划日期'?'出发':'开始'} <strong>{pending.start?shortDate(pending.start):'待选择'}</strong></span><span>{allowSingle||label==='计划日期'?'返回':'结束'} <strong>{pending.end?shortDate(pending.end):allowSingle&&pending.start?'当天往返':'待选择'}</strong></span></div>}
      <header className="month-panel-head"><button type="button" aria-label="日历上个月" onClick={()=>step(-1)}><ChevronLeft size={18}/></button><strong aria-live="polite">{monthLabel(month)}</strong><button type="button" aria-label="日历下个月" onClick={()=>step(1)}><ChevronRight size={18}/></button></header>
      <div className="plan-day-grid">
        {weekdays.map(day=><span key={day} className="plan-weekday">{day}</span>)}
        {Array.from({length:leading},(_,index)=><span key={'blank-'+index} aria-hidden="true"/>)}
        {Array.from({length:endOfMonth.getUTCDate()},(_,index)=>{
          const day=index+1;
          const value=month+'-'+String(day).padStart(2,'0');
          const endpoint=value===pending.start||value===pending.end;
          const within=Boolean(pending.end&&value>pending.start&&value<pending.end);
          return <button type="button" key={value} aria-label={value} aria-pressed={endpoint||within} aria-current={value===today?'date':undefined}
            className={endpoint?'range-endpoint':within?'range-inside':undefined} onClick={()=>pick(value)}>{day}</button>;
        })}
      </div>
      <div className="plan-date-actions"><button type="button" className="button outline" onClick={()=>{const empty={start:'',end:''};setPending(empty);if(onChange){onChange(empty);dismiss();}}}>清空</button><button type="button" className="button primary" disabled={!pending.start||(!pending.end&&!allowSingle)} onClick={()=>{const selection={...pending,end:pending.end||pending.start};if(onChange)onChange(selection);else setRange(selection);dismiss();}}>确认日期</button></div>
    </div>}
  </div>;
}

type CostRow={id:string;name:string;amount:string};
const emptyCost=():CostRow=>({id:newId(),name:'',amount:''});

export function PlanCostFields({plan,onTotal}:{plan?:Plan;onTotal?:(total:number)=>void}){
  const [rows,setRows]=useState<CostRow[]>(()=>plan
    ?(plan.costs??[{name:'计划费用',amount:plan.amount}]).map(cost=>({id:newId(),name:cost.name,amount:(cost.amount/100).toFixed(2)}))
    :[emptyCost()]);
  const total=rows.reduce((sum,row)=>{try{return sum+cents(row.amount);}catch{return sum;}},0);
  useEffect(()=>{onTotal?.(total);},[onTotal,total]);
  function update(id:string,field:'name'|'amount',value:string){
    setRows(current=>current.map(row=>row.id===id?{...row,[field]:value}:row));
  }
  return <section className="wide plan-cost-fields" aria-label="费用明细">
    <h3>费用明细</h3>
    <div className="plan-cost-grid plan-cost-labels" aria-hidden="true"><span>费用项目</span><span>金额（元）</span></div>
    {rows.map((row,i)=><div className="plan-cost-grid" key={row.id}>
      <input name="costName" aria-label={'费用项目 '+(i+1)} value={row.name} onChange={event=>update(row.id,'name',event.target.value)} maxLength={40} placeholder="例如：房费"/>
      <input name="costAmount" aria-label={'费用金额（元） '+(i+1)} value={row.amount} onChange={event=>update(row.id,'amount',event.target.value)} inputMode="decimal" placeholder="0.00"/>
      <button type="button" className="icon-button plan-cost-remove" aria-label={'移除费用明细 '+(i+1)} onClick={()=>setRows(current=>current.length===1?[emptyCost()]:current.filter(item=>item.id!==row.id))}><Trash2 size={16}/></button>
    </div>)}
    <button type="button" className="text-button plan-cost-add" onClick={()=>setRows(current=>[...current,emptyCost()])}><Plus size={16}/>添加明细</button>
    <div className="plan-cost-total"><span>申请金额</span><strong><Amount n={total}/></strong></div>
  </section>;
}

export function readPlanDetails(data:FormData){
  const date=String(data.get('date')??''), endDate=String(data.get('endDate')??'');
  if(!date||!endDate||endDate<date)throw Error('请确认出发和返回日期。');
  const amounts=data.getAll('costAmount');
  const costs:PlanCost[]=data.getAll('costName').flatMap((value,index)=>{
    const name=String(value).trim(), amount=String(amounts[index]??'').trim();
    if(!name&&!amount)return [];
    if(!name)throw Error('请填写每项费用的名称。');
    return [{name,amount:cents(amount)}];
  });
  if(!costs.length)throw Error('请填写至少一项费用明细。');
  return {date,endDate,costs,amount:costs.reduce((sum,cost)=>sum+cost.amount,0)};
}
