import React from 'react';
import {createRoot} from 'react-dom/client';
import {PlanDateRange} from '../src/plan-fields';
import '../src/plan-date.css';

type Selection = {start:string;end:string};

export function mountCalendar(element:HTMLElement, options:{
  start:string;
  end:string;
  single:boolean;
  onSelect:(selection:Selection)=>void;
}) {
  const root=createRoot(element);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  root.render(<PlanDateRange today={today} startDate={options.start} endDate={options.end}
    label={options.single?'日期':'计划日期'} single={options.single} inline onChange={options.onSelect}/>);
  return ()=>root.unmount();
}
