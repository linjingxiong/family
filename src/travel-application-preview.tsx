import {useLayoutEffect,useRef,useState,type FormEvent,type MouseEvent,type ReactNode} from 'react';
import {ArrowUpRight,BedDouble,CloudSun,Heart,ImagePlus,Smile,CalendarDays,CarFront,Camera,Check,ChevronLeft,ChevronRight,Coffee,FileText,Footprints,MapPin,MessageSquare,Mountain,Plus,Send,UsersRound,Utensils} from 'lucide-react';
import {Amount,Avatar,DetailPane,Drawer} from './ui';
import {coverSource,InvitationMap,resizeCover} from './trip-cover';
import {money,yuan,type Family,type Member,type Plan,type TripReference} from './domain';
import {newId} from './id';
import type {SharedPlanAction} from './panels';
import {planDateLabel} from './plan-fields';

const image=(path:string)=>import.meta.env.BASE_URL+'images/'+path;
function HotSpringMark({size=24}:{size?:number}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" aria-hidden="true"><path d="M5.7 14.5C3.4 15.2 2 16.1 2 17.2 2 19.3 6.5 21 12 21s10-1.7 10-3.8c0-1.1-1.4-2-3.7-2.7M8 13c2-2.4-2-3.7 0-6.5M12 13c2.4-3-2.4-4.5 0-8M16 13c2-2.4-2-3.7 0-6.5"/></svg>;
}
const members:Member[]=[
  {id:'bear',name:'小熊爸爸',photo:'/images/avatars/bear.webp',role:'管理员',active:true},
  {id:'rabbit',name:'小兔妈妈',photo:'/images/avatars/rabbit.webp',role:'管理员',active:true},
  {id:'child',name:'小禾',photo:'/images/daughter.jpg',role:'成员',active:true},
  {id:'grandma',name:'奶奶',role:'成员',active:true},
];
const highlights=[
  {title:'品尝砂锅粥',detail:'来一碗热气腾腾的海鲜粥',path:'plan-covers/trip-preview-congee.webp',icon:Utensils},
  {title:'山景温泉泡汤',detail:'在自然中放松身心',path:'plan-covers/hot-spring.webp',icon:HotSpringMark},
  {title:'舒适度假住宿',detail:'享受一场完整的休息',path:'plan-covers/trip-preview-linen.webp',icon:BedDouble},
  {title:'山林漫步',detail:'沿着林间小径慢慢走',path:'approval-themes/forest-walk.webp',icon:Footprints},
  {title:'山间午茶',detail:'坐在山边喝杯热茶',path:'approval-themes/mountain-tea.webp',icon:Coffee},
  {title:'旅途合影',detail:'拍张全家福留作纪念',path:'approval-themes/trip-camera.webp',icon:Camera},
];
const costs=[
  {title:'住宿（1晚）',detail:'温泉度假酒店 · 大床房',amount:yuan(480),mark:'M3 19V7m18 12v-7M3 16h18v-4H3m2 0V9a1 1 0 0 1 1-1h4v4m2 0V8h6a2 2 0 0 1 2 2v2'},
  {title:'交通（往返）',detail:'预计油费、过路费',amount:yuan(200),mark:'M4 17v2m16-2v2M3 16v-5l2-1 2-4h10l2 4 2 1v5H3Zm2-6h14M6 13h2m8 0h2'},
  {title:'餐饮（2天）',detail:'午餐、晚餐及次日早餐',amount:yuan(220),mark:'M5 4v5c0 1.5 1.3 2.5 3 2.5s3-1 3-2.5V4M8 4v16m9-1V4c-2 1-3 3.4-3 6v3h3'},
  {title:'门票 / 温泉',detail:'温泉体验（2人）',amount:yuan(100),mark:'M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6Zm8 3v1m0 4v1'},
  {title:'山间下午茶',detail:'山间午茶和茶点',amount:yuan(80),mark:'M4 7h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V7Zm13 2h2a2 2 0 0 1 0 4h-2M3 21h18'},
  {title:'备用费用',detail:'停车及小额预留',amount:yuan(120),mark:'M5 5h14v14H5zM10 16v-8h3a2 2 0 0 1 0 4h-3'},
];
const routeUrl='https://uri.amap.com/search?'+new URLSearchParams({keyword:'龙门温泉',view:'map',src:'jiayouyu',callnative:'0'});
const reactionLabels={like:'赞',heart:'喜欢'} as const;
type Reaction=keyof typeof reactionLabels;
const reactionMarks={like:'👍',heart:'♥'} as const;
type Discussion={id:string;author:string;time:string;body:string;photo?:string;replyTo?:string;reference?:TripReference;counts:Record<Reaction,number>;mine?:Reaction};
const initialMessages:Discussion[]=[
  {id:'route',author:'bear',time:'10:24',body:'温泉和美食都安排上了，大家还有什么建议？',counts:{like:2,heart:0}},
  {id:'room',author:'rabbit',time:'10:36',body:'我觉得大床房很合适，看起来也很舒服。',counts:{like:0,heart:1}},
  {id:'photo',author:'child',time:'11:02',body:'太好了，我还想在温泉旁边拍张合照！',counts:{like:1,heart:0}},
];

type SharedTravel = {
  plan:Plan; members:Member[]; member:string; available:number; save:(action:SharedPlanAction)=>Promise<Family>;
  footer:ReactNode; extra:ReactNode; notice:ReactNode; mayVote:boolean; canEdit:boolean; edit:()=>void; replace?:(file:File)=>Promise<void>;
};
type Pane='costs'|'highlights'|'discussion'|'route'|'members'|'weather'|'approval'|'budget';
const paneInfo={costs:['费用明细',FileText],highlights:['这次的小期待',Mountain],discussion:['家庭讨论',MessageSquare],
  route:['旅行路线',MapPin],members:['出行成员',UsersRound],weather:['目的地天气',CloudSun],approval:['申请说明与审批',Check],budget:['申请额度',FileText]} as const;
const colors=['#8850ef','#82b6f3','#ee87be','#f6c267','#92bd70','#a6a2b9'];
const formatTime=(at:string)=>new Date(at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
function CostBar({items,total}:{items:{title:string;amount:number}[];total:number}){
  return <div className="travel-cost-bar" aria-label="费用占比">{items.map((item,index)=><span key={index} title={item.title+' '+money(item.amount)} style={{flex:item.amount,background:colors[index%colors.length]}}/>)}{!total&&<span/>}</div>;
}

export function TravelApplicationPreview({close,shared}:{close:()=>void;shared?:SharedTravel}){
  const plan=shared?.plan;
  const trip=plan?.trip;
  const people=shared?.members??members;
  const [selected,setSelected]=useState(['bear','rabbit','child']);
  const [sampleHearts,setSampleHearts]=useState<number[]>([]);
  const [pane,setPane]=useState<Pane>();
  const [focusItem,setFocusItem]=useState<number>();
  const opener=useRef<HTMLElement>();
  const track=useRef<HTMLDivElement>(null);
  const [edges,setEdges]=useState({start:true,end:false});
  const [submitted,setSubmitted]=useState(false);
  const [sampleMessages,setSampleMessages]=useState(initialMessages);
  const [draft,setDraft]=useState('');
  const [photo,setPhoto]=useState<string>();
  const [reference,setReference]=useState<TripReference>();
  const [reply,setReply]=useState<Discussion>();
  const [newestFirst,setNewestFirst]=useState(false);
  const [lastRead,setLastRead]=useState<string>();
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const inFlight=useRef(false);
  const [localCosts,setLocalCosts]=useState(costs);
  const [editing,setEditing]=useState(false);
  const [costIndex,setCostIndex]=useState<number>();
  const baseCosts=useRef<{name:string;amount:number}[]>([]);
  const [costName,setCostName]=useState('');
  const [costAmount,setCostAmount]=useState('');
  const costItems=plan?(plan.costs??[]).map((item)=>({title:item.name,detail:'',amount:item.amount,mark:''})):localCosts;
  const total=plan?.amount??costItems.reduce((sum,item)=>sum+item.amount,0);
  const available=shared?.available??yuan(9800);
  const share=available>0?(100*total/available).toFixed(1):undefined;
  const cards=trip?(trip.highlights??[]).map(item=>({title:item.title,detail:item.detail,src:item.photo,icon:Mountain,hearts:item.hearts})):
    highlights.map(item=>({...item,src:image(item.path),hearts:undefined}));
  const messages:Discussion[]=shared?(plan?.tripComments??[]).map(item=>({id:item.id,author:item.author,time:formatTime(item.at),body:item.body,photo:item.photo,replyTo:item.replyTo,reference:item.reference,
    mine:item.reactions?.[shared.member],counts:{like:Object.entries(item.reactions??{}).filter(([id,r])=>id!==shared.member&&r==='like').length,heart:Object.entries(item.reactions??{}).filter(([id,r])=>id!==shared.member&&r==='heart').length}})):sampleMessages;
  const participantIds=Array.from(new Set(messages.map(item=>item.author)));
  const travellers=people.filter(person=>plan?(plan.participants??[plan.author]).includes(person.id):selected.includes(person.id));
  const name=(id:string)=>people.find(person=>person.id===id)?.name??'家庭成员';
  const latest=messages.at(-1);
  const unread=Boolean(shared&&latest&&latest.author!==shared.member&&latest.id!==lastRead&&pane!=='discussion');
  const latestText=latest&&(latest.body||(latest.photo?'分享了一张图片':latest.reference?'引用了'+latest.reference.label:''));
  const destination=trip?.destination??'龙门温泉';
  const mapUrl='https://www.amap.com/ssr/embed/search?'+new URLSearchParams({keyword:destination,platform:'pc'});
  const cover=trip?coverSource(trip.cover??(/温泉|泡汤/.test(destination+trip.activity)?'atmosphere':undefined)):image('approval-themes/autumn-hot-spring.webp');
  const nights=plan?Math.round((Date.parse(plan.endDate??plan.date)-Date.parse(plan.date))/86400000):1;
  const voteActions=shared?.footer;
  function open(next:Pane,event?:MouseEvent<HTMLElement>,item?:number){
    if(event)opener.current=event.currentTarget;
    if(next==='discussion')setLastRead(latest?.id);
    setPane(next);setFocusItem(item);setError('');
  }
  function closePane(){
    if(pane==='discussion')setLastRead(latest?.id);
    setPane(undefined);
    requestAnimationFrame(()=>opener.current?.focus({preventScroll:true}));
  }
  useLayoutEffect(()=>{
    if(focusItem===undefined)return;
    document.getElementById('travel-detail-item-'+focusItem)?.scrollIntoView({block:'nearest'});
  },[pane,focusItem]);
  useLayoutEffect(()=>{
    const row=track.current;
    if(!row)return;
    const update=()=>setEdges({start:row.scrollLeft<2,end:row.scrollWidth-row.clientWidth-row.scrollLeft<2});
    update();
    const observer=new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener('scroll',update);
    return ()=>{observer.disconnect();row.removeEventListener('scroll',update);};
  },[cards.length]);
  async function write(action:()=>Promise<unknown>,complete?:()=>void){
    if(inFlight.current)return;
    inFlight.current=true;setPending(true);setError('');
    try{await action();complete?.();}
    catch(ex){setError(ex instanceof Error?ex.message:'操作失败，请重试。');}
    finally{inFlight.current=false;setPending(false);}
  }
  function publish(event:FormEvent){
    event.preventDefault();
    const body=draft.trim();
    if(!body&&!photo&&!reference)return;
    const id=newId();
    const clear=()=>{setDraft('');setPhoto(undefined);setReply(undefined);setReference(undefined);};
    if(shared&&plan){void write(()=>shared.save({operation:'trip-comment',id:plan.id,message:id,body,photo,reference,replyTo:reply?.id}),clear);return;}
    setSampleMessages(items=>[...items,{id,author:'bear',time:formatTime(new Date().toISOString()),body,photo,reference,replyTo:reply?.id,counts:{like:0,heart:0}}]);
    clear();
  }
  function react(item:Discussion,choice:Reaction){
    const next=item.mine===choice?undefined:choice;
    if(shared&&plan){void write(()=>shared.save({operation:'trip-comment-react',id:plan.id,message:item.id,reaction:next??null}));return;}
    setSampleMessages(items=>items.map(entry=>entry.id===item.id?{...entry,mine:next}:entry));
  }
  function move(direction:number){
    const row=track.current;
    const step=row?.firstElementChild?.getBoundingClientRect().width;
    if(row&&step)row.scrollBy({left:direction*(step+8),behavior:'smooth'});
  }
  function editCost(index?:number){
    const item=index===undefined?undefined:costItems[index];
    baseCosts.current=plan?.costs??[];
    setCostName(item?.title??'');setCostAmount(item?(item.amount/100).toFixed(2):'');
    setCostIndex(index);setEditing(true);
  }
  function commitCost(remove=false){
    const amount=yuan(Number(costAmount));
    if(!remove&&(!costName.trim()||!Number.isSafeInteger(amount)||amount<=0))return;
    const next=[...costItems];
    if(remove&&costIndex!==undefined)next.splice(costIndex,1);
    else if(costIndex!==undefined)next[costIndex]={...next[costIndex],title:costName.trim(),amount};
    else next.push({title:costName.trim(),detail:'',amount,mark:''});
    if(shared&&plan){void write(()=>shared.save({operation:'trip-costs',id:plan.id,previous:baseCosts.current,costs:next.map(item=>({name:item.title,amount:item.amount}))}),()=>setEditing(false));return;}
    setLocalCosts(next);setEditing(false);
  }
  const costsList=(all:boolean)=><ul className="travel-cost-list">{(all?costItems:costItems.slice(0,4)).map(({title,detail,amount,mark},index)=>
    <li key={index} id={all?'travel-detail-item-'+index:undefined} className={all&&focusItem===index?'detail-target':undefined}>
      <button type="button" onClick={event=>{if(!all)open('costs',event,index);else if(!shared||shared.canEdit)editCost(index);else setFocusItem(index);}}>
        <span className="application-cost-icon" style={{color:colors[index%colors.length]}}>{mark?<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={mark}/></svg>:<FileText size={18}/>}</span>
        <span><strong>{title}</strong>{detail&&<small>{detail}</small>}</span><Amount n={amount}/><ChevronRight size={14}/>
      </button>
    </li>)}</ul>;
  const errorMessage=error&&<p className="form-error" role="alert">{error}</p>;
  const referenceItems={costs:costItems,highlights:cards};
  function referenceTarget(item:TripReference){
    const entries=referenceItems[item.kind];
    if(entries[item.index]?.title===item.label)return item.index;
    const matching=entries.flatMap((entry,index)=>entry.title===item.label?[index]:[]);
    return matching.length===1?matching[0]:undefined;
  }
  const discussionComposer=<form className="travel-compose" onSubmit={publish} aria-busy={pending}>
    {reply&&<button className="text-button" type="button" onClick={()=>setReply(undefined)}>回复 {name(reply.author)} ×</button>}
    <textarea aria-label="家庭讨论留言" value={draft} disabled={pending} maxLength={500} onChange={event=>setDraft(event.currentTarget.value)} placeholder="和家人一起讨论…"/>
    {photo&&<button className="text-button" type="button" onClick={()=>setPhoto(undefined)}>移除已选图片 ×</button>}
    <div><select className="travel-reference" aria-label="引用费用或小期待" disabled={pending} value={reference?reference.kind+':'+reference.index:''} onChange={event=>{
      const options=event.currentTarget.value.split(':');
      const kind=options[0], index=Number(options[1]);
      setReference(kind==='costs'||kind==='highlights'?{kind,index,label:referenceItems[kind][index].title}:undefined);
    }}><option value="">引用内容</option>{(Object.keys(referenceItems) as TripReference['kind'][]).map(kind=>
      <optgroup key={kind} label={paneInfo[kind][0]}>{referenceItems[kind].map((entry,index)=><option key={index} value={kind+':'+index}>{entry.title}</option>)}</optgroup>)}</select>
      <label className="travel-photo-picker"><ImagePlus size={18}/><input type="file" aria-label="添加留言图片" accept="image/*" disabled={pending}
      onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void write(async()=>setPhoto(await resizeCover(file,true)));}}/></label>
      <select className="travel-reference travel-mention" aria-label="提及成员" value="" onChange={event=>{
        const person=people.find(item=>item.id===event.currentTarget.value);
        if(person)setDraft(value=>(value+' @'+person.name+' ').slice(0,500));
      }}><option value="">＠</option>{people.filter(person=>person.active).map(person=><option value={person.id} key={person.id}>{person.name}</option>)}</select>
      <button aria-label="添加表情" type="button" className="text-button" onClick={()=>setDraft(value=>value+' 😊')}><Smile size={19}/></button>
      <button aria-label="发送讨论" className="button primary" type="submit" disabled={pending||(!draft.trim()&&!photo&&!reference)}><Send size={17}/></button></div>
    {errorMessage}
  </form>;
  let content:ReactNode;
  switch(pane){
    case 'costs':content=<><div className="travel-panel-total"><small>预计总费用 · 共 {costItems.length} 项</small><strong><Amount n={total}/></strong></div>
      <CostBar items={costItems} total={total}/><div className="travel-legend">{costItems.map((item,index)=><span key={index}><i style={{background:colors[index%colors.length]}}/>{item.title} {total?Math.round(item.amount/total*100):0}%</span>)}</div>
      {costItems.length?costsList(true):<p>暂无费用明细。</p>}
      {(!shared||shared.canEdit)&&(!editing?<button className="travel-add" type="button" onClick={()=>editCost()}><Plus size={18}/> 添加费用</button>:
        <form className="travel-cost-form" onSubmit={event=>{event.preventDefault();commitCost();}}>
          <label>费用名称<input required maxLength={40} value={costName} onChange={event=>setCostName(event.currentTarget.value)}/></label>
          <label>金额（元）<input type="number" required min=".01" step=".01" value={costAmount} onChange={event=>setCostAmount(event.currentTarget.value)}/></label>
          <div className="button-row"><button className="button outline" type="button" onClick={()=>setEditing(false)}>取消</button>
            {costIndex!==undefined&&costItems.length>1&&<button className="button outline" type="button" disabled={pending} onClick={()=>commitCost(true)}>删除该项</button>}
            <button className="button primary" type="submit" disabled={pending}>{costIndex===undefined?'添加':'保存费用'}</button></div></form>)}{errorMessage}</>;break;
    case 'highlights':content=<><p className="travel-panel-note">共 {cards.length} 项体验</p><div className="travel-highlight-grid">{cards.map(({title,detail,src,icon:Icon,hearts},index)=>
      <article key={index} id={'travel-detail-item-'+index} className={focusItem===index?'detail-target':undefined}>
        {src?<img src={src} alt="" referrerPolicy="no-referrer"/>:<div className="travel-no-photo"><Icon size={28}/></div>}
        <div><strong><Icon size={17}/>{title}</strong>{detail&&<small>{detail}</small>}</div>
        {(!shared||(plan&&(plan.status==='voting'||plan.status==='approved')&&plan.ballot.members.includes(shared.member)))&&
          <button type="button" className="travel-heart" aria-label={'喜欢 '+title} aria-pressed={shared?hearts?.includes(shared.member)??false:sampleHearts.includes(index)} disabled={pending}
            onClick={()=>{if(shared&&plan)void write(()=>shared.save({operation:'trip-reaction',id:plan.id,index,liked:!hearts?.includes(shared.member)}));
              else setSampleHearts(items=>items.includes(index)?items.filter(item=>item!==index):[...items,index]);}}><Heart size={18}/>{hearts?.length||''}</button>}
      </article>)}</div>{!cards.length&&<p>暂无旅行体验。</p>}
      {shared?.canEdit&&<button type="button" className="travel-add" onClick={shared.edit}><Plus size={18}/> 编辑小期待</button>}{errorMessage}</>;break;
    case 'discussion':content=<><div className="travel-discussion-meta"><span>{messages.length} 条留言 · {participantIds.length} 位成员参与</span>
      <button className="text-button" type="button" onClick={()=>setNewestFirst(value=>!value)}>{newestFirst?'最新优先':'按时间排序'} {newestFirst?'↑':'↓'}</button></div>
      <ul className="travel-message-list">{(newestFirst?[...messages].reverse():messages).map(item=><li key={item.id}>
        <Avatar member={people.find(person=>person.id===item.author)} size={38}/><div>
          <strong>{name(item.author)}</strong> <time>{item.time}</time>
          {(item.body||item.replyTo)&&<p>{item.replyTo&&<small>回复 {name(messages.find(entry=>entry.id===item.replyTo)?.author??'')} · </small>}{item.body}</p>}
          {item.reference&&<button className="travel-message-reference" type="button" disabled={referenceTarget(item.reference)===undefined} onClick={()=>{
            const target=item.reference;if(target)open(target.kind,undefined,referenceTarget(target));
          }}>{paneInfo[item.reference.kind][0]} · {item.reference.label} <ChevronRight size={14}/></button>}
          {item.photo&&<img className="travel-message-photo" src={item.photo} alt="家庭讨论附件"/>}
          <div className="application-message-actions">{(Object.keys(reactionLabels) as Reaction[]).map(choice=><button type="button" key={choice}
            aria-label={reactionLabels[choice]+' '+item.body} aria-pressed={item.mine===choice} disabled={pending} onClick={()=>react(item,choice)}>
            {reactionMarks[choice]} {item.counts[choice]+Number(item.mine===choice)||''}</button>)}
            <button type="button" onClick={()=>setReply(item)}>回复</button></div>
        </div></li>)}</ul>{!messages.length&&<p>还没有留言，和家人聊聊这次出游吧。</p>}</>;break;
    case 'route':content=<><p className="travel-panel-note">目的地 · {destination}</p><iframe className="travel-map-frame" title="高德目的地地图" src={mapUrl} referrerPolicy="no-referrer"/>
      <p className="travel-panel-note">地图未显示时，可在高德地图中查看目的地。</p>
      {!shared&&<dl className="travel-route-meta"><dt>出发地</dt><dd>广州</dd><dt>出行方式</dt><dd>自驾</dd><dt>预计时间</dt><dd>约 1 小时 40 分钟</dd><dt>单程距离</dt><dd>约 120 公里</dd><dt>交通费用</dt><dd>¥200.00（往返）</dd></dl>}
      <a className="button outline" href={'https://uri.amap.com/search?'+new URLSearchParams({keyword:destination,view:'map',src:'jiayouyu',callnative:'0'})} target="_blank" rel="noreferrer">在高德地图打开 <ArrowUpRight size={15}/></a></>;break;
    case 'members':content=<ul className="travel-people-list">{(shared?travellers:people).map(person=><li key={person.id}><Avatar member={person} size={35}/>{person.name}
      {!shared&&<input type="checkbox" aria-label={person.name} checked={selected.includes(person.id)} onChange={event=>{const checked=event.currentTarget.checked;setSelected(items=>checked?[...items,person.id]:items.filter(id=>id!==person.id));}}/>}</li>)}</ul>;break;
    case 'weather':content=shared?<p>暂未接入此行程的目的地预报。</p>:<p>示例预报 · 16–23°C，多云，适合出游。</p>;break;
    case 'approval':content=shared?.extra;break;
    case 'budget':content=<><p>当前可申请额度 <strong><Amount n={available}/></strong></p><p>审批通过后才锁定额度。</p></>;break;
  }
  const active=pane?paneInfo[pane]:undefined;
  const PaneIcon=active?.[1];
  return <Drawer title={shared?.mayVote?'出行计划审批':'出行计划申请'} titleIcon={<CalendarDays size={23}/>} presentation="theme-travel" onClose={close}
    onCloseDetail={closePane} detail={active&&PaneIcon&&<DetailPane title={active[0]} icon={<PaneIcon size={23}/>} onClose={closePane} footer={pane==='discussion'?discussionComposer:undefined}>{content}</DetailPane>}
    footer={<><div className="application-actions">
      <button type="button" className="application-total" onClick={event=>open('budget',event)}><span>申请总额</span><strong><Amount n={total}/></strong><small>{share===undefined?'当前无可用额度':'占可用预备池 '+share+'%'}</small></button>
      {shared?voteActions:submitted?<div className="application-receipt" role="status"><Check size={19}/>示例计划已发起</div>:<>
        <button type="button" className="button outline" onClick={close}>再想想</button>
        <button type="button" className="button primary" onClick={()=>setSubmitted(true)}>发起计划</button></>}
    </div></>}>
    <section className="application-hero" aria-label="出游概况">
      {cover&&<img className="application-hero-cover" src={cover} alt="" referrerPolicy="no-referrer"/>}
      <div className="application-hero-content">
        <span className="application-tag"><CalendarDays size={16}/>家庭旅行计划</span>
        <h3>{plan?.name??'惠州 · 龙门温泉之旅'}</h3>
        <p>{trip?[trip.destination,trip.activity].filter(Boolean).join(' · '):'周末泡汤 · 放松身心'}</p>
        <div className="application-meta">
          <div><CalendarDays size={24}/><span><strong>{plan?planDateLabel(plan):'12月5日 – 12月6日'}</strong><small>{nights?'共 '+(nights+1)+' 天 '+nights+' 晚':'当天往返'}</small></span></div>
          <button type="button" className="application-weather" onClick={event=>open('weather',event)}>{shared?<CloudSun size={24}/>:<img src={image('approval-themes/partly-cloudy.webp')} alt=""/>}<span><strong>{shared?'目的地天气':'16–23°C'}</strong><small>{shared?'暂无预报':'多云 · 示例预报'}</small></span></button>
          <button type="button" className="application-people" onClick={event=>open('members',event)}><UsersRound size={21}/><span>{travellers.length} 位成员</span><span className="application-avatars">{travellers.slice(0,3).map(person=><Avatar key={person.id} member={person} size={25}/>)}</span></button>
        </div>
      </div>
    </section>
    {trip?.cover&&typeof trip.cover==='object'&&'url' in trip.cover&&<small className="travel-credit"><a target="_blank" rel="noreferrer" href={trip.cover.page}>{trip.cover.author} · {trip.cover.license}</a></small>}
    {shared?.replace&&<label className="travel-credit text-button">更换封面<input type="file" accept="image/*" disabled={pending} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void write(()=>shared.replace!(file));}}/></label>}
    <section className="application-highlights">
      <header><h3><Mountain size={21}/>这次的小期待</h3><div><button type="button" className="travel-count" aria-pressed={pane==='highlights'} onClick={event=>open('highlights',event)}>共 {cards.length} 项 <ChevronRight size={14}/></button>
        <button type="button" aria-label="上一张体验" disabled={edges.start} onClick={()=>move(-1)}><ChevronLeft size={14}/></button>
        <button type="button" aria-label="下一张体验" disabled={edges.end} onClick={()=>move(1)}><ChevronRight size={14}/></button></div></header>
      <div className={'application-highlight-track'+(cards.length===2?' two-highlights':'')} ref={track}>{cards.map(({title,detail,src,icon:Icon},index)=><article key={index}>
        {src&&<img src={src} alt=""/>}<button type="button" aria-label={title} onClick={event=>open('highlights',event,index)}><Icon size={22}/><span><strong>{title}</strong><small>{detail}</small></span></button></article>)}</div>
      {!cards.length&&<p className="travel-empty">暂无旅行体验</p>}
    </section>
    <div className="application-details">
      <section className={pane==='route'?'pane-selected':undefined}><h3><MapPin size={21}/>旅行路线 <button className="text-button" type="button" onClick={event=>open('route',event)}>查看完整路线 <ArrowUpRight size={13}/></button></h3>
        {shared?<button className="travel-map-placeholder" type="button" onClick={event=>open('route',event)}><MapPin size={23}/>{destination}<small>查看目的地地图</small></button>:<><InvitationMap href={routeUrl} origin="广州" terrain={image('approval-themes/terrain-map.webp')}/>
          <div className="application-distance"><span><CarFront size={17}/>约 1 小时 40 分钟</span><span><MapPin size={17}/>约 120 公里</span></div></>}
      </section>
      <section className={pane==='costs'?'pane-selected':undefined}><h3><FileText size={21}/>费用明细 <small>共 {costItems.length} 项 · <strong><Amount n={total}/></strong></small></h3>
        {costsList(false)}
        <div className="application-cost-more"><CostBar items={costItems} total={total}/><button type="button" className="text-button" onClick={event=>open('costs',event)}>查看全部 {costItems.length} 项 <ChevronRight size={13}/></button></div>
      </section>
    </div>
    <button className={'travel-discussion-summary'+(pane==='discussion'?' pane-selected':'')} type="button" aria-pressed={pane==='discussion'} onClick={event=>open('discussion',event)}>
      <MessageSquare size={22}/><span><strong>家庭讨论 · {messages.length} 条留言 {unread&&<span className="travel-unread">新留言</span>}</strong><small>{latest?name(latest.author)+'：'+latestText:'和家人聊聊这次出游'}</small></span>
      <span className="travel-summary-people">{participantIds.slice(0,3).map(id=><Avatar member={people.find(person=>person.id===id)} size={26} key={id}/>)}<small>{participantIds.length} 位成员参与</small></span><ChevronRight size={17}/>
    </button>
    {shared&&<button className="text-button travel-approval-link" type="button" onClick={event=>open('approval',event)}>申请说明与审批 <ChevronRight size={14}/></button>}
    {shared?.notice}{!pane&&errorMessage}
  </Drawer>;
}

