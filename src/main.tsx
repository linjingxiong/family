import {newId} from './id';
import {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Bell,Check,ChevronDown,Menu,X} from 'lucide-react';
import {atomic,today,saveBill,type Workspace} from './domain';
import {Panel,type Operate} from './panels';
import {Analysis,Book,BudgetPage,MonthPicker,Overview,Plans,PoolPage,SettingsPage,type Open,type PanelType,type Route} from './pages';
import {Avatar,Icon} from './ui';
import {loadStore,writeStore,type Store} from './repository';
import {SharedApp} from './shared';
import {Sidebar} from './navigation';
import {GoalCard,GoalWizard} from './goals';
import {Tour} from './tour';
import {TripPreview} from './trip-preview';
import {ApprovalThemeGallery} from './approval-theme-gallery';
import './plan-date.css';
import './style.css';
import './template-platform.css';

const routes:Route[]=['home','book','budget','pool','plans','approval','analysis','settings'];
function readRoute():Route{const hash=location.hash.slice(1) as Route;return routes.includes(hash)?hash:'home';}
function App(){
  const [initial]=useState(loadStore);
  const [store,setStore]=useState(initial.store);
  const storeRef=useRef(store);
  const [route,setRoute]=useState<Route>(readRoute);
  const [m,setMonth]=useState(()=>today(store.workspaces.find(x=>x.family.id===store.active)!.family).slice(0,7));
  const [panel,setPanel]=useState<{type:PanelType;id?:string;seq:number}|null>(null);
  const [menu,setMenu]=useState(false),[identity,setIdentity]=useState(false);
  const [goalOpen,setGoalOpen]=useState(false);
  const [newLedger,setNewLedger]=useState<string>();
  const [toast,setToast]=useState({text:initial.warning,error:Boolean(initial.warning)});
  const [ready,setReady]=useState(false);
  const workspace=store.workspaces.find(x=>x.family.id===store.active)!;
  const {family:f,member}=workspace;
  const user=f.members.find(x=>x.id===member);
  const due=f.plans.filter(p=>[p,...p.supplements].some(v=>v.status==='voting'&&v.ballot.members.includes(member)&&!Object.hasOwn(v.ballot.votes,member))).length;
  useEffect(()=>{const frame=requestAnimationFrame(()=>setReady(true));return()=>cancelAnimationFrame(frame);},[]);
  useEffect(()=>{const hash=()=>{setRoute(readRoute());setMenu(false);setPanel(null);window.scrollTo(0,0);};window.addEventListener('hashchange',hash);return()=>window.removeEventListener('hashchange',hash);},[]);
  useEffect(()=>{if(!toast.text)return;const timeout=setTimeout(()=>setToast({text:'',error:false}),3900);return()=>clearTimeout(timeout);},[toast]);
  function update(next:Store){writeStore(next);storeRef.current=next;setStore(next);}
  function go(page:Route){setPanel(null);setMenu(false);setIdentity(false);if(route!==page){location.hash=page;setRoute(page);window.scrollTo(0,0);}}
  const open:Open=(type,id)=>{setIdentity(false);setMenu(false);setPanel(p=>({type,id,seq:(p?.seq??0)+1}));};
  const operate:Operate=(action,message,key=newId())=>{
    const current=storeRef.current;
    update({...current,workspaces:current.workspaces.map(ws=>ws.family.id===current.active?{...ws,family:atomic(ws.family,key,action)}:ws)});
    setToast({text:message,error:false});
  };
  function change(action:()=>void){try{action();}catch(e){setToast({text:e instanceof Error?e.message:'操作失败',error:true});}}
  function switchMember(id:string){change(()=>{const current=storeRef.current;if(!f.members.some(x=>x.id===id&&x.active))return;update({...current,workspaces:current.workspaces.map(x=>x.family.id===current.active?{...x,member:id}:x)});setPanel(null);setIdentity(false);setToast({text:'已切换当前成员',error:false});});}
  function switchFamily(id:string){change(()=>{const next=storeRef.current.workspaces.find(x=>x.family.id===id);if(!next)return;update({...storeRef.current,active:id});setMonth(today(next.family).slice(0,7));setPanel(null);setGoalOpen(false);setToast({text:'已切换家庭工作区',error:false});});}
  function create(workspace:Workspace){const before=storeRef.current;update({active:workspace.family.id,workspaces:[...before.workspaces,workspace]});setMonth(today(workspace.family).slice(0,7));setNewLedger(workspace.family.id);go('home');}
  const props={f,m,go,open};
  const monthControl=<MonthPicker m={m} onChange={setMonth}/>;
  const goalCard=!f.demo&&(f.goal||!f.bills.some(b=>!b.removed))?<GoalCard goal={f.goal} onOpen={user?.role==='管理员'?()=>setGoalOpen(true):undefined}/>:undefined;
  const page=route==='home'?<Overview {...props} monthControl={monthControl} extra={goalCard} newLedger={newLedger===f.id}/>:route==='book'?<Book {...props} monthControl={monthControl} extra={goalCard} receiptImport={{
    member,settings:()=>go('settings'),
    recognize:async(image,signal)=>{
      const response=await fetch(import.meta.env.BASE_URL+'api/receipt-recognition',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image}),signal});
      const data=await response.json().catch(()=>null);
      if(!response.ok||typeof data?.text!=='string')throw Error(data?.error||'识别服务暂不可用。');
      return data;
    },update:bill=>operate(next=>saveBill(next,bill),'账单已更新'),save:bill=>{operate(next=>saveBill(next,bill),'账单已保存',bill.id);setMonth(bill.date.slice(0,7));}
  }}/>:route==='budget'?<BudgetPage {...props} monthControl={monthControl}/>:route==='pool'?<PoolPage {...props}/>:route==='plans'||route==='approval'?<Plans key={route} {...props} approval={route==='approval'} member={member}/>:route==='analysis'?<Analysis {...props} monthControl={monthControl}/>:<SettingsPage f={f} member={member} open={open} switchMember={switchMember} switchFamily={switchFamily} workspaces={store.workspaces} change={(id,role)=>change(()=>operate(next=>{if(next.members.find(m=>m.id===member)?.role!=='管理员')throw Error('需要管理员权限。');const target=next.members.find(m=>m.id===id);if(target?.active)target.role=role;},'成员角色已更新'))} accept={id=>change(()=>operate(next=>{const target=next.members.find(m=>m.id===id);if(target)target.active=true;},'邀请已接受'))}/>;
  return <div className="shell">
    <Sidebar route={route} go={go} members={f.members} expanded={menu} close={()=>setMenu(false)} onMember={switchMember} onInvite={()=>{if(user?.role==='管理员')open('invite');else go('settings');}}/>
    <main className={'main page-'+route}>
      <div className="utility"><div className="mobile-brand"><button className="icon-button" aria-label="展开导航" aria-expanded={menu} onClick={()=>setMenu(!menu)}><Menu size={22}/></button><span>家有余</span></div><div className="utility-actions">{f.demo&&<button className="demo-tag" onClick={()=>go('settings')} title="切换或创建家庭工作区">演示空间</button>}<button className="icon-button notification" aria-label={'家庭通知'+(due?'，'+due+' 条待办':'')} onClick={()=>open('notifications')}><Bell size={22}/>{due>0&&<i/>}</button><button className="identity-button" aria-label="切换当前成员" aria-expanded={identity} onClick={()=>setIdentity(!identity)}><Avatar member={user} size={43}/><ChevronDown size={14}/></button>{identity&&<div className="identity-menu"><span>当前操作成员</span>{f.members.filter(x=>x.active).map(x=><button key={x.id} onClick={()=>switchMember(x.id)}><Avatar member={x} size={30}/><span>{x.name}</span>{x.id===member&&<Check size={17}/>}</button>)}</div>}</div></div>
      {ready?page:<div className="loading-card" aria-busy="true" role="status">正在载入家庭工作区…</div>}
    </main>
    {panel&&<Panel key={panel.type+'-'+panel.id+'-'+panel.seq} workspace={workspace} m={m} {...panel} open={open} close={()=>setPanel(null)} operate={operate} create={create} goSettings={()=>go('settings')}/>}
    {goalOpen&&<GoalWizard existing={f.goal} today={today(f)} close={()=>setGoalOpen(false)} save={goal=>operate(next=>{next.goal=goal;},'家庭目标已保存')} finish={()=>setGoalOpen(false)}/>}
    {toast.text&&<div className={'toast '+(toast.error?'is-error':'')} role="status">{toast.error?<X size={17}/>:<Check size={17}/>}<span>{toast.text}</span><button aria-label="关闭提示" onClick={()=>setToast({text:'',error:false})}><X size={16}/></button></div>}
  </div>;
}
const workspaceMode=new URLSearchParams(location.search).get('workspace');
const localHost=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
createRoot(document.getElementById('root')!).render(localHost&&workspaceMode==='approval-themes'?<ApprovalThemeGallery/>:localHost&&workspaceMode==='trip-preview'?<TripPreview/>:workspaceMode==='tour'?<Tour/>:workspaceMode==='shared'?<SharedApp/>:<App/>);
