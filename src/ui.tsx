import {createContext,useContext,useEffect,useId,useLayoutEffect,useRef,type CSSProperties,type ReactNode} from 'react';
import {Activity,ArrowDownLeft,ArrowLeftRight,ArrowUpRight,Bell,CalendarDays,Car,ChartColumn,ChartPie,Check,ChevronRight,ClipboardCheck,Coffee,Gamepad2,House,Layers3,LockKeyhole,Plane,Plus,ReceiptText,Settings,ShoppingBag,Utensils,Wallet,X} from 'lucide-react';
import {categoryName,memberName,money,statusLabels,totals,type Family,type Member,type Bill,type Plan,type BudgetRow,type PlanStatus} from './domain';

export const icons={home:House,book:ReceiptText,budget:ClipboardCheck,pool:Layers3,plan:CalendarDays,analysis:ChartColumn,settings:Settings,food:Utensils,shop:ShoppingBag,car:Car,game:Gamepad2,income:ArrowDownLeft,expense:ArrowUpRight,transfer:ArrowLeftRight,lock:LockKeyhole,bell:Bell,check:Check,activity:Activity,chart:ChartPie,plane:Plane,coffee:Coffee,wallet:Wallet,plus:Plus};
export type IconName=keyof typeof icons;
function imageSource(source:string){return source.startsWith('/images/')?import.meta.env.BASE_URL+source.slice(1):source;}
export function Icon({name,size=20}:{name:string;size?:number}){const Element=icons[name as IconName]??Wallet;return <Element size={size} strokeWidth={1.85} aria-hidden="true"/>;}
export function IconTile({name,tone='purple'}:{name:string;tone?:string}){return <span className={'icon-tile '+tone}><Icon name={name}/></span>;}
export function Avatar({member,size=34}:{member?:Member;size?:number}){return <span className="avatar" style={{width:size,height:size}} title={member?.name}>{member?.photo?<img src={imageSource(member.photo)} alt=""/>:member?.name.slice(0,1)??'家'}</span>;}
export function Badge({status}:{status:PlanStatus}){return <span className={'badge status-'+status}>{statusLabels[status]}</span>;}
export function Card({children,className=''}:{children:ReactNode;className?:string}){return <section className={'card '+className}>{children}</section>;}
export function CardHead({title,children}:{title:ReactNode;children?:ReactNode}){return <div className="card-head"><h2>{title}</h2>{children}</div>;}
export function TextButton({children,onClick}:{children:ReactNode;onClick:()=>void}){return <button className="text-button" onClick={onClick}>{children}<ChevronRight size={16}/></button>;}
export function Primary({children,onClick,disabled=false}:{children:ReactNode;onClick:()=>void;disabled?:boolean}){return <button className="button primary" onClick={onClick} disabled={disabled}>{children}</button>;}
export function InterfaceMark({name}:{name:'brand'|'budget-empty'}){
  const brand=name==='brand';
  const asset=brand?'brand-folded-ledger.webp':'budget-empty-open-ledger.webp';
  return <img className={'interface-mark interface-mark-'+name} src={imageSource('/images/interface-marks/'+asset)} alt="" width={brand?36:88} height={brand?36:64}/>;
}
export function Empty({title,detail,children,mark}:{title:string;detail:string;children?:ReactNode;mark?:ReactNode}){return <div className="empty">{mark}<h3>{title}</h3><p>{detail}</p>{children}</div>;}
export function Meta({label,value}:{label:string;value:ReactNode}){return <div className="meta"><span>{label}</span><strong>{value}</strong></div>;}
export const monthLabel=(m:string)=>m.slice(0,4)+' 年 '+Number(m.slice(5,7))+' 月';
export const shortDate=(d:string)=>Number(d.slice(5,7))+'月'+Number(d.slice(8,10))+'日';
export function Amount({n,compact=false}:{n:number;compact?:boolean}){return <span className="amount">{money(n,compact)}</span>;}
export function PlanPhoto({plan,banner=false,omitFallback=false}:{plan:Plan;banner?:boolean;omitFallback?:boolean}){
  const attachment=plan.attachment?.data;
  const uploaded=attachment&&/^data:image\/(?:jpeg|png|webp|avif|gif);base64,/i.test(attachment)?attachment:undefined;
  const sample=plan.id==='coffee'&&plan.image==='/images/coffee.jpg'?'/images/plan-covers/coffee.webp'
    :plan.id==='winter'&&plan.image==='/images/trip.jpg'?'/images/plan-covers/winter.webp'
    :plan.image;
  const source=uploaded??sample;
  if(source)return <img className={banner?'plan-cover-banner':'plan-photo'} src={imageSource(source)} alt=""/>;
  return banner||omitFallback?null:<span className="plan-photo fallback"><Icon name={plan.category==='travel'?'plane':'plan'} size={27}/></span>;
}
export function PlanRow({plan,f,onClick,omitFallback=false}:{plan:Plan;f:Family;onClick:()=>void;omitFallback?:boolean}){return <button className="plan-row" onClick={onClick}><PlanPhoto plan={plan} omitFallback={omitFallback}/><span className="row-main"><strong>{plan.name}</strong><small>申请金额 <Amount n={plan.amount} compact/> · 申请人：{memberName(f,plan.author)}</small></span><Badge status={plan.status}/><ChevronRight className="row-chevron" size={16}/></button>;}
const categoryArtwork = new Set(['food','shop','car','game','home']);

export function CategoryArtwork({name}:{name?:string}){
  const asset=name&&categoryArtwork.has(name)?name:'other';
  return <img className="category-artwork" src={imageSource('/images/editorial-categories/'+asset+'.webp')} alt="" width={28} height={28}/>;
}

export function BillRow({bill,f,onClick,showDate=true,highlight=false}:{bill:Bill;f:Family;onClick:()=>void;showDate?:boolean;highlight?:boolean}){const cat=f.categories.find(c=>c.id===bill.category);return <button className={'bill-row'+(highlight?' just-saved':'')} onClick={onClick}>{!bill.plan&&cat?<CategoryArtwork name={cat.icon}/>:<IconTile name={bill.plan?'plane':bill.type} tone="purple"/>}<span className="row-main"><strong>{bill.note||categoryName(f,bill.category)}</strong><small>{bill.plan?'家庭计划':categoryName(f,bill.category)} · {memberName(f,bill.member)}{showDate?' · '+shortDate(bill.date):''}</small></span><strong className={(bill.type==='income'||bill.type==='refund')?'positive':''}>{bill.type==='expense'?'− ':bill.type==='transfer'?'':'+ '}<Amount n={bill.amount}/></strong></button>;}
export function CategoryRows({rows,f,onClick}:{rows:BudgetRow[];f:Family;onClick?:(id:string)=>void}){
  return <div className="category-list">{rows.map((row,index)=>{
    const percent=row.limit?Math.round(row.spent/row.limit*100):0;
    const content=<><CategoryArtwork name={f.categories.find(category=>category.id===row.id)?.icon}/><span>{categoryName(f,row.id)}</span><div className="progress" aria-label={percent+'%'}><i style={{width:Math.max(0,Math.min(100,percent))+'%'}} className={row.over?'over':index%4?'soft':''}/></div><small>{percent}%</small></>;
    return onClick?<button className="category-row" key={row.id} onClick={()=>onClick(row.id)}>{content}</button>:<div className="category-row" key={row.id}>{content}</div>;
  })}</div>;
}
export function Ring({percent,label='已使用',scale=158}:{percent:number;label?:string;scale?:number}) {
  const length=2*Math.PI*51;return <div className="ring" style={{maxWidth:scale}} role="img" aria-label={label+' '+percent+'%'}><svg viewBox="0 0 130 130" aria-hidden="true"><circle cx="65" cy="65" r="51" className="ring-track"/><circle cx="65" cy="65" r="51" className="ring-progress" strokeDasharray={length*Math.max(0,Math.min(percent,100))/100+' '+length} transform="rotate(-90 65 65)"/></svg><div><strong>{percent}<small>%</small></strong><span>{label}</span></div></div>;
}
export function barsFor(f:Family,m:string,count=6){const [year,mm]=m.split('-').map(Number);return Array.from({length:count},(_,i)=>{const d=new Date(Date.UTC(year,mm-count+i,1));const key=d.toISOString().slice(0,7);return {label:(d.getUTCMonth()+1)+'月',...totals(f,key)};});}
export function BarGraph({data,solo=false}:{data:{label:string;income:number;expense?:number}[];solo?:boolean}){
  const peak=Math.max(...data.flatMap(a=>[a.income,a.expense??0]),10000);const step=10**Math.floor(Math.log10(peak/3));const max=Math.ceil(peak/(step*3))*step*3;
  return <div className="bar-graph" role="img" aria-label={data.map(a=>a.label+' '+money(a.income)+(solo?'':' / '+money(a.expense??0))).join('，')}><div className="axis">{[1,2/3,1/3,0].map(i=><span key={i}>{Math.round(max*i/100).toLocaleString('zh-CN')}</span>)}</div><div className="plot"><div className="plot-grid">{[0,1,2,3].map(i=><i key={i}/>)}</div><div className="columns">{data.map((d,i)=><div className={'column '+(i===data.length-1?'latest':'')} key={d.label}><div className="column-bars"><i title={d.label+' '+money(d.income)} style={{height:Math.max(0,d.income/max)*100+'%'}}/>{!solo&&<i title={d.label+' '+money(d.expense??0)} style={{height:Math.max(0,(d.expense??0)/max)*100+'%'}}/>}</div><span>{d.label}</span></div>)}</div></div></div>;
}
export function Legend(){return <div className="legend"><span><i/>收入</span><span><i/>支出</span></div>;}
export type DialogPresentation = 'approval' | 'trip-approval' | 'plan-form' | 'onboarding' | 'quick-bill' | 'budget-editor' | 'theme-review' | 'theme-travel' | 'receipt-review';
export const TourDialog = createContext<{kicker:string;detail:string;footer:ReactNode;exit:()=>void;intro?:boolean}|null>(null);
export function Drawer({title,titleIcon,kicker,children,onClose,footer,presentation,detail,onCloseDetail,contentWidth}:{title:string;titleIcon?:ReactNode;kicker?:string;children:ReactNode;onClose:()=>void;footer?:ReactNode;presentation?:DialogPresentation;detail?:ReactNode;onCloseDetail?:()=>void;contentWidth?:number}){
  const tour=useContext(TourDialog);
  const ref=useRef<HTMLDialogElement>(null);
  const titleId=useId();
  useEffect(()=>{const node=ref.current;if(node&&!node.open)node.showModal();return()=>{if(node?.open)node.close();};},[]);
  const tourStep=tour?.kicker;
  const tourIntro=tour?.intro;
  useEffect(()=>{
    if(tourStep)ref.current?.querySelector<HTMLElement>(tourIntro?'.drawer-head h2':'.tour-actions .primary')?.focus({preventScroll:true});
  },[tourStep,tourIntro]);
  const close=tour?.exit??onClose;
  const label=tour?.kicker??kicker;
  return <dialog ref={ref} className={'drawer centered-modal'+(presentation?' '+presentation+'-modal':'')+(tour?' tour-modal':'')+(tourIntro?' tour-intro-modal':'')+(detail?' with-detail':'')+(contentWidth?' tpl-sized-dialog':'')+(contentWidth&&contentWidth>726?' tpl-wide-dialog':'')} aria-labelledby={titleId}
    style={contentWidth?{'--tpl-dialog-width':contentWidth+34+'px'} as CSSProperties:undefined}
    onKeyDown={e=>{if(e.key==='Escape'&&detail&&onCloseDetail){e.preventDefault();onCloseDetail();}}}
    onCancel={e=>{e.preventDefault();(detail&&onCloseDetail?onCloseDetail:close)();}}
    onClick={e=>{if(!tour&&e.target===e.currentTarget)(detail&&onCloseDetail?onCloseDetail:close)();}}>
    <div className="drawer-wrap"><header className="drawer-head"><div>{label&&<span>{label}</span>}<h2 id={titleId} tabIndex={tourIntro?-1:undefined}>{titleIcon}{title}</h2></div><button className="icon-button" type="button" aria-label={tour?'退出演示':'关闭'} onClick={close}><X size={22}/></button></header>
    <div className="drawer-body">{children}</div>
    {(tour||footer)&&<footer className="drawer-footer">{tour?<div className="tour-modal-footer">{!tourIntro&&<p>{tour.detail}</p>}{tour.footer}</div>:footer}</footer>}</div>
    {detail}
  </dialog>;
}

export function DetailPane({title,icon,children,footer,onClose}:{title:string;icon:ReactNode;children:ReactNode;footer?:ReactNode;onClose:()=>void}){
  const heading=useRef<HTMLHeadingElement>(null);
  const body=useRef<HTMLDivElement>(null);
  const id=useId();
  useLayoutEffect(()=>{
    heading.current?.focus({preventScroll:true});
    if(body.current)body.current.scrollTop=0;
  },[title]);
  return <aside className="workspace-detail" aria-labelledby={id}>
    <header><h2 id={id} ref={heading} tabIndex={-1}>{icon}{title}</h2><button type="button" className="icon-button" aria-label="关闭详情" onClick={onClose}><X size={20}/></button></header>
    <div className="workspace-detail-body" ref={body}>{children}</div>
    {footer&&<footer>{footer}</footer>}
  </aside>;
}
