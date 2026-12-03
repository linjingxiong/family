import {useState,type FormEvent} from 'react';
import {ArrowUpRight,Cake,CalendarDays,ChevronRight,ChevronLeft,Clapperboard,Heart,Plus,Sparkles,Tent,Utensils} from 'lucide-react';
import type {CalendarEvent,Family,Plan} from './domain';
import {newId} from './id';
import {Card,Drawer,monthLabel,shortDate} from './ui';

export type CalendarChange={operation:'save';event:CalendarEvent}|{operation:'remove';id:string;version?:number};
const kinds={ritual:'家庭约定',anniversary:'纪念日',birthday:'生日'} as const;
const repeats={none:'仅这一天',weekly:'每周',monthly:'每月',yearly:'每年'} as const;
const weekdays=['一','二','三','四','五','六','日'];
const holidays:Record<string,string>={'01-01':'元旦','05-01':'劳动节','10-01':'国庆节','12-25':'圣诞节','12-31':'跨年夜'};
const lunarHolidays:Record<string,string>={'1-1':'春节','1-15':'元宵节','5-5':'端午节','8-15':'中秋节','9-9':'重阳节'};
const lunarCalendar=new Intl.DateTimeFormat('en-u-ca-chinese',{month:'numeric',day:'numeric',timeZone:'UTC'});
const presets=[
  {title:'周四加餐',weekday:3,theme:'dinner',icon:Utensils},
  {title:'电影夜',weekday:4,theme:'movie',icon:Clapperboard},
  {title:'周末时光',weekday:5,theme:'outdoor',icon:Tent},
] as const;
const parse=(key:string)=>new Date(key+'T00:00:00Z');
const keyOf=(date:Date)=>date.toISOString().slice(0,10);
const shift=(key:string,n:number)=>{const date=parse(key);date.setUTCDate(date.getUTCDate()+n);return keyOf(date);};
const weekday=(key:string)=>(parse(key).getUTCDay()+6)%7;
const weekStart=(key:string)=>shift(key,-weekday(key));
const monthEnd=(key:string)=>{const date=parse(key.slice(0,7)+'-01');date.setUTCMonth(date.getUTCMonth()+1,0);return date.getUTCDate();};

function occurs(event:CalendarEvent,day:string){
  if(day===event.date)return true;
  if(day<event.date)return false;
  const number=Number(day.slice(8));
  switch(event.repeat){
    case 'weekly':return weekday(day)===weekday(event.date);
    case 'monthly':return number===Math.min(Number(event.date.slice(8)),monthEnd(day));
    case 'yearly':return day.slice(5,7)===event.date.slice(5,7)&&number===Math.min(Number(event.date.slice(8)),monthEnd(day));
    default:return false;
  }
}

type Item={key:string;title:string;tone:string;event?:CalendarEvent;plan?:Plan;preset?:typeof presets[number]};
function CalendarMark({item}:{item:Item}){
  const theme=item.event?.theme??item.preset?.theme;
  const artwork=theme??(item.tone==='anniversary'?'anniversary':item.title==='圣诞节'?'christmas':item.title==='跨年夜'?'fireworks':item.tone==='plan'?'outdoor':undefined);
  if(artwork)return <span className={'life-mark '+item.tone+' has-art'}><img src={import.meta.env.BASE_URL+'images/life-calendar/icon-'+artwork+'.webp'} alt="" width={40} height={40}/></span>;
  const icon=item.tone==='birthday'?Cake:item.tone==='anniversary'?Heart:item.tone==='holiday'?Sparkles:CalendarDays;
  const Icon=icon;
  return <span className={'life-mark '+item.tone}><Icon size={19} strokeWidth={1.65} aria-hidden="true"/></span>;
}

export function LifeCalendar({family,today,save,onPlan,onView}:{family:Family;today:string;save:(change:CalendarChange)=>Promise<void>;onPlan:(date:string,name?:string)=>void;onView:(id:string)=>void}){
  const [day,setDay]=useState(today);
  const [week,setWeek]=useState(false);
  const [editor,setEditor]=useState<CalendarEvent>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [removing,setRemoving]=useState(false);
  const events=family.calendar??[];
  const suggestions=presets.filter(preset=>!events.some(event=>event.theme===preset.theme));
  const plans=family.plans.filter(plan=>['approved','executing','completed'].includes(plan.status));
  const month=day.slice(0,7);
  const start=weekStart(week?day:month+'-01');
  const end=month+'-'+monthEnd(day);
  const days=Array.from({length:week?7:Math.round((+parse(weekStart(end))-+parse(start))/86400000)+7},(_,i)=>shift(start,i));
  function items(date:string):Item[]{
    const lunar=lunarCalendar.formatToParts(parse(date));
    const lunarKey=lunar.find(part=>part.type==='month')?.value+'-'+lunar.find(part=>part.type==='day')?.value;
    const dayHolidays=[holidays[date.slice(5)],lunarHolidays[lunarKey]].filter(Boolean);
    const saved:Item[]=[
      ...events.filter(item=>occurs(item,date)).map(event=>({key:event.id,title:event.title,tone:event.kind,event})),
      ...plans.filter(plan=>date>=plan.date&&date<=(plan.endDate??plan.date)).map(plan=>({key:plan.id,title:plan.name,tone:'plan',plan})),
      ...dayHolidays.map(title=>({key:title,title,tone:'holiday'})),
    ];
    if(saved.length)return saved;
    const suggestion=suggestions.find(preset=>date===shift(today,(preset.weekday-weekday(today)+7)%7));
    return suggestion?[{key:'suggestion-'+suggestion.theme,title:suggestion.title,tone:'suggestion',preset:suggestion}]:[];
  }
  const selected=items(day);
  const seen=new Set<string>();
  const upcoming=Array.from({length:45},(_,i)=>shift(day,i+1)).flatMap(date=>items(date).flatMap(item=>{
    if(seen.has(item.key))return [];
    seen.add(item.key);
    return [{date,item}];
  })).slice(0,4);
  const focus=selected[0];
  const isDinner=(focus?.event?.theme??focus?.preset?.theme)==='dinner';
  const image=isDinner?'images/life-calendar/dinner.webp':undefined;
  function move(amount:number){
    if(week){setDay(shift(day,amount*7));return;}
    const date=parse(month+'-01');
    date.setUTCMonth(date.getUTCMonth()+amount);
    setDay(keyOf(date));
  }
  function edit(event:CalendarEvent){setError('');setRemoving(false);setEditor(event);}
  function add(preset?:typeof presets[number],repeat:CalendarEvent['repeat']=preset?'weekly':'none'){
    const next=preset?shift(day,(preset.weekday-weekday(day)+7)%7):day;
    edit({id:newId(),date:next,title:preset?.title??'',kind:'ritual',repeat,theme:preset?.theme,note:''});
  }
  async function commit(change:CalendarChange){
    setBusy(true);setError('');
    try{await save(change);if(change.operation==='save')setDay(change.event.date);setEditor(undefined);}
    catch(ex){setError(ex instanceof Error?ex.message:'保存失败，请重试。');}
    finally{setBusy(false);}
  }
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!editor||busy)return;
    const data=new FormData(event.currentTarget);
    const title=String(data.get('title')).trim();
    if(!title){setError('请输入日期名称。');return;}
    void commit({operation:'save',event:{...editor,title,date:String(data.get('date')),kind:data.get('kind') as CalendarEvent['kind'],repeat:data.get('repeat') as CalendarEvent['repeat'],note:String(data.get('note')).trim()}});
  }
  return <div className="life-calendar">
    <header className="life-heading"><div><h1>生活日历</h1><p>属于我们家的生活仪式与特别时刻</p></div><button className="button primary" onClick={()=>add()}><Plus size={17}/>添加日期</button></header>
    <div className="life-layout">
      <div className="life-main">
        <Card className="life-board">
          <div className="life-toolbar"><button className="icon-button" aria-label={week?'上一周':'上个月'} onClick={()=>move(-1)}><ChevronLeft size={19}/></button><h2>{week?shortDate(start)+' – '+shortDate(days[6]):monthLabel(month)}</h2><button className="icon-button" aria-label={week?'下一周':'下个月'} onClick={()=>move(1)}><ChevronRight size={19}/></button>
            <div className="life-period" aria-label="日历视图"><button aria-pressed={!week} onClick={()=>setWeek(false)}>月</button><button aria-pressed={week} onClick={()=>setWeek(true)}>周</button></div><button className="button outline" onClick={()=>setDay(today)}>今天</button>
          </div>
          <div className="life-grid">
            {weekdays.map(label=><span className="life-weekday" key={label}>{label}</span>)}
            {days.map(date=>{const found=items(date);return <button type="button" className={'life-day'+(date.slice(0,7)!==month?' outside':'')+(found[0]?' event-'+found[0].tone:'')} key={date} aria-label={date+(found.length?' '+found.map(item=>item.title).join('、'):'')+(found[0]?.preset?'（推荐）':'')} aria-pressed={day===date} aria-current={date===today?'date':undefined} onClick={()=>setDay(date)}>
              <span className="life-date-number">{Number(date.slice(8))}</span>
              {found[0]&&<span className="life-day-feature"><CalendarMark item={found[0]}/><span>{found[0].title}{found.length>1?' +'+(found.length-1):''}</span></span>}
            </button>;})}
          </div>
        </Card>
        <Card className="life-themes"><h2><Heart size={19}/>我的主题</h2><div>
          {events.filter(event=>event.repeat!=='none').map(event=><button key={event.id} className="life-theme" onClick={()=>edit(event)}><CalendarMark item={{key:event.id,title:event.title,tone:event.kind,event}}/><span><strong>{event.title}</strong><small>{repeats[event.repeat]}</small></span></button>)}
          {suggestions.map(preset=><button key={preset.theme} className="life-theme" onClick={()=>add(preset)}><CalendarMark item={{key:preset.theme,title:preset.title,tone:'suggestion',preset}}/><span><strong>{preset.title}</strong><small>添加每周主题</small></span></button>)}
          <button className="life-theme life-theme-new" onClick={()=>add(undefined,'weekly')}><Plus size={17}/>新建主题</button>
        </div></Card>
      </div>
      <aside className="life-aside" aria-label="选中日期和近期安排">
        <section className={'life-today'+(image?' with-image':'')}>
          {image&&<img src={import.meta.env.BASE_URL+image} alt=""/>}
          <span>{focus?.preset?'主题推荐 · ':''}{shortDate(day)} · 周{weekdays[weekday(day)]}</span>
          <h2>{focus?.title??'这一天还没有安排'}</h2>
          <p>{focus?.event?.note||(isDinner?'给平凡的工作日，加一点酥脆的快乐。':focus?.event?repeats[focus.event.repeat]:null)}</p>
          <button className="button primary" onClick={()=>focus?.plan?onView(focus.plan.id):onPlan(day,focus?.title)}>{focus?.plan?'查看计划':'发起计划'}<ArrowUpRight size={15}/></button>
        </section>
        {selected.some(item=>item.event||item.plan&&item!==focus)&&<Card className="life-selected">
          {selected.map(item=>item.event?<button key={item.key} className="life-upcoming-row" onClick={()=>edit(item.event!)}><CalendarMark item={item}/><strong>{item.title}</strong><span>编辑</span></button>:
            item.plan&&item!==focus?<button key={item.key} className="life-upcoming-row" onClick={()=>onView(item.plan!.id)}><CalendarMark item={item}/><strong>{item.title}</strong><span>查看计划</span></button>:null)}
        </Card>}
        <Card className="life-upcoming"><h2>近期安排</h2>{upcoming.length?upcoming.map(({item,date})=><button key={date+item.key} className="life-upcoming-row" onClick={()=>setDay(date)}><CalendarMark item={item}/><span><small>{shortDate(date)} · 周{weekdays[weekday(date)]}{item.preset?' · 推荐':''}</small><strong>{item.title}</strong></span><ChevronRight size={16}/></button>):<p className="muted">暂时没有新的安排。</p>}</Card>
      </aside>
    </div>
    {editor&&<Drawer title={editor.version?'编辑日期':'添加日期'} onClose={()=>{if(!busy)setEditor(undefined);}} footer={<>{editor.version&&<button type="button" className="button outline life-remove" disabled={busy} onClick={()=>removing?void commit({operation:'remove',id:editor.id,version:editor.version}):setRemoving(true)}>{removing?'确认删除':'删除'}</button>}<button className="button primary" type="submit" form="life-event-form" disabled={busy}>保存日期</button></>}>
      <form id="life-event-form" className="life-editor" onSubmit={submit}>
        <label>名称<input name="title" defaultValue={editor.title} required maxLength={40}/></label>
        <label>日期<input name="date" type="date" defaultValue={editor.date} min="1900-01-01" max="9999-12-31" required/></label>
        <label>类型<select name="kind" defaultValue={editor.kind}>{Object.entries(kinds).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label>重复<select name="repeat" defaultValue={editor.repeat}>{Object.entries(repeats).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label>备注（可选）<textarea name="note" defaultValue={editor.note} maxLength={200}/></label>
      </form>{error&&<p className="form-error" role="alert">{error}</p>}
    </Drawer>}
  </div>;
}
