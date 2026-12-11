import {ReceiptDetails} from './receipt-details';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {ChevronDown,LogOut,Menu,Plus,RefreshCw,UsersRound} from 'lucide-react';
import {type Bill,type Family,type LedgerGoal,today,billLabels,memberName,categoryName,money} from './domain';
import {BillForm,BudgetPanel,SharedPlanPanel,isBudgetPanel,type BudgetAction,type SharedPlanAction} from './panels';
import {Analysis,Book,BudgetPage,MonthPicker,Overview,PageHead,Plans,PoolPage,type Open,type PanelType,type Route} from './pages';
import {Sidebar} from './navigation';
import {GoalCard,GoalWizard} from './goals';
import {guideKey,onboardingStage} from './onboarding';
import {Avatar,Card,CardHead,Drawer,Empty,Icon,IconTile,Primary} from './ui';
import {ThemeOptions,useTheme} from './themes';
import {LifeCalendar,type CalendarChange} from './life-calendar';
import {TemplateAdmin} from './template-designer';
import {TemplateCenter} from './template-center';

type User={id:string;name:string;photo?:string};
type Summary={id:string;name:string;role:string};
type Session={user:User;families:Summary[];accounts?:User[];templateAdmin?:boolean;previewAccounts?:User[]};
type SavedBill=Bill & {version:number};
type Modal={kind:'new'|'detail'|'edit'|'remove';bill?:SavedBill};
class ApiError extends Error { constructor(message:string,readonly status:number){super(message);} }

async function api<T>(path:string,body?:object,account?:string,signal?:AbortSignal):Promise<T> {
  const headers=new Headers();
  if(account)headers.set('X-Account-Id',account);
  if(body!==undefined)headers.set('Content-Type','application/json');
  const response=await fetch(import.meta.env.BASE_URL+'api/v1/'+path,body===undefined?{cache:'no-store',headers}:{
    method:'POST',headers,body:JSON.stringify(body),signal
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw new ApiError(data?.error??'无法连接共享账本服务。',response.status);
  return data as T;
}
const message=(error:unknown)=>error instanceof Error?error.message:'请求失败，请重试。';
const accountChangedKey='jiayouyu.account-changed';
function notifyAccountChange(){
  try{localStorage.setItem(accountChangedKey,crypto.randomUUID());}catch{/* The current tab already has the new session. */}
}

function AccountSwitcher({session,close,activate}:{session:Session;close:()=>void;activate:(path:string,data:object)=>Promise<void>}){
  const [add,setAdd]=useState(!session.accounts?.length);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  async function run(path:string,data:object){
    if(pending.current)return;
    pending.current=true;setBusy(true);setError('');
    try{await activate(path,data);}
    catch(ex){setError(message(ex));}
    finally{pending.current=false;setBusy(false);}
  }
  function login(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    void run('switch-login',{username:data.get('username'),password:data.get('password')});
  }
  return <Drawer title="切换账号" onClose={()=>{if(!pending.current)close();}}>
    <div className="account-switcher">
      <div className="account-switch-current"><Avatar member={{...session.user,active:true,role:'成员'}} size={36}/><strong>{session.user.name}</strong><small>当前账号</small></div>
      {(session.previewAccounts??session.accounts)?.filter(account=>account.id!==session.user.id).map(account=><button type="button" key={account.id} className="account-switch-option" disabled={busy} onClick={()=>void run(session.previewAccounts?'preview-login':'switch-account',{id:account.id})}><Avatar member={{...account,active:true,role:'成员'}} size={36}/><strong>{account.name}</strong><span>切换</span></button>)}
      {!session.previewAccounts&&(add?<form className="account-switch-login" onSubmit={login}>
        <label>用户名<input name="username" autoComplete="username" required maxLength={150}/></label>
        <label>密码<input name="password" type="password" autoComplete="current-password" required minLength={6} maxLength={128}/></label>
        <button className="button primary" type="submit" disabled={busy}>{busy?'正在切换…':'登录此账号'}</button>
      </form>:<button type="button" className="button outline" disabled={busy} onClick={()=>setAdd(true)}><Plus size={16}/>登录另一个账号</button>)}
      {error&&<p className="form-error" role="alert">{error}</p>}
    </div>
  </Drawer>;
}
const sharedRoutes:readonly Route[]=['home','book','settings','budget','pool','plans','approval','analysis','calendar','templates','template-admin'];
function isSharedRoute(page:string):page is Route {
  return sharedRoutes.some(route=>route===page);
}
function sharedRoute(): Route {
  const page=location.hash.slice(1);
  return isSharedRoute(page)?page:'home';
}
function savedDeferral(key:string){
  try{return localStorage.getItem(key)==='1';}catch{return false;}
}

const avatarPresets=[
  {path:'',label:'使用用户名首字'},
  {path:'/images/avatars/bear.webp',label:'小熊头像'},
  {path:'/images/avatars/rabbit.webp',label:'小兔头像'},
  {path:'/images/mom.jpg',label:'预设头像 1'},
  {path:'/images/dad.jpg',label:'预设头像 2'},
  {path:'/images/daughter.jpg',label:'预设头像 3'},
];

async function prepareAvatar(file:File){
  if(!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(file.type)||file.size>10*1024*1024){
    throw new Error('请选择 10 MB 以内的 JPG、PNG、WebP、GIF 或 AVIF 图片。');
  }
  const url=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file);
  });
  const image=new Image();
  image.src=url;
  await image.decode();
  const canvas=document.createElement('canvas');
  canvas.width=144;canvas.height=144;
  const context=canvas.getContext('2d');
  if(!context)throw new Error('无法处理头像。');
  const size=Math.min(image.naturalWidth,image.naturalHeight);
  context.fillStyle='#f4eff8';
  context.fillRect(0,0,144,144);
  context.drawImage(image,(image.naturalWidth-size)/2,(image.naturalHeight-size)/2,size,size,0,0,144,144);
  const photo=canvas.toDataURL('image/jpeg',.78);
  if(photo.length>28_000)throw new Error('头像压缩后仍然过大，请换一张图片。');
  return photo;
}

function Auth({onSession,initialError}:{onSession:(s:Session)=>void;initialError:string}) {
  const [register,setRegister]=useState(false),[error,setError]=useState(initialError),[busy,setBusy]=useState(false);
  const [photo,setPhoto]=useState(''),[uploading,setUploading]=useState(false);
  const [username,setUsername]=useState('');
  const [preview,setPreview]=useState<User[]>();
  useEffect(()=>{
    let active=true;
    api<User[]>('preview-login').then(accounts=>{if(active)setPreview(accounts);}).catch(()=>{if(active)setPreview([]);});
    return ()=>{active=false;};
  },[]);
  async function enter(id:string){
    setBusy(true);setError('');
    try{onSession(await api<Session>('preview-login',{id}));}
    catch(ex){setError(message(ex));}
    finally{setBusy(false);}
  }
  async function upload(file:File|undefined){
    if(!file)return;
    setUploading(true);setError('');
    try{setPhoto(await prepareAvatar(file));}
    catch(ex){setError(ex instanceof DOMException?'无法打开这张图片，请换一张。':message(ex));}
    finally{setUploading(false);}
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const values={...Object.fromEntries(new FormData(event.currentTarget)),...(register&&photo?{photo}:{})};
    setBusy(true);setError('');
    try{onSession(await api<Session>(register?'register':'login',values));}
    catch(ex){setError(message(ex));}
    finally{setBusy(false);}
  }
  return <main className="shared-auth"><div className="brand"><span className="brand-mark"><Icon name="home" size={25}/></span><span><strong>家有余</strong><small>家庭共享账本</small></span></div>
    {!preview?<Card><p role="status">正在读取登录方式…</p></Card>:preview.length>0?
      <Card><h1>选择体验账号</h1><p className="muted auth-intro">选择要体验的角色。</p>
        <div className="account-switcher">{preview.map(account=><button type="button" key={account.id} className="account-switch-option" disabled={busy} onClick={()=>void enter(account.id)}>
          <Avatar member={{...account,active:true,role:'成员'}} size={36}/><strong>{account.name}</strong><span>进入</span></button>)}</div>
        {error&&<p className="form-error" role="alert">{error}</p>}</Card>:
      <Card><h1>{register?'创建账号':'登录家有余'}</h1><p className="muted auth-intro">用你的账号加入家庭，在不同设备上查看同一份账本。</p>
      <form onSubmit={submit} className="shared-form">
        <label>用户名<input name="username" required maxLength={register?25:150} autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)}/></label>
        <label>密码<input name="password" type="password" required minLength={6} maxLength={128} placeholder={register?'至少 6 个字符':undefined} autoComplete={register?'new-password':'current-password'}/></label>
        {register&&<fieldset className="registration-avatar" disabled={busy||uploading}>
          <legend>头像（可选）</legend>
          <div className="registration-avatar-options">
            {avatarPresets.map(({path,label})=><button type="button" key={path} aria-label={label} title={label} aria-pressed={photo===path} onClick={()=>setPhoto(path)}><Avatar member={{id:'preview',name:path?'':username||'家',active:true,role:'成员',photo:path}} size={36}/></button>)}
            {photo.startsWith('data:')&&<span className="registration-uploaded"><Avatar member={{id:'preview',name:username||'家',active:true,role:'成员',photo}} size={36}/><span>已上传</span></span>}
          </div>
          <label className="registration-upload"><span>{uploading?'正在处理图片…':'上传图片'}</span><input aria-label="上传头像" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={e=>{void upload(e.currentTarget.files?.[0]);e.currentTarget.value='';}}/></label>
        </fieldset>}
        {error&&<div className="form-error" role="alert">{error}</div>}
        <button type="submit" className="button primary" disabled={busy||uploading}>{busy?'正在处理…':register?'注册并登录':'登录'}</button>
      </form>
      <div className="auth-links"><button type="button" className="text-button" disabled={busy||uploading} onClick={()=>{setRegister(!register);setPhoto('');setError('');}}>{register?'已有账号，去登录':'创建账号'}</button></div>
    </Card>}
  </main>;
}

function FamilyForms({onChange,account,guided=false}:{onChange:(data:{family:string},mode:'families'|'join')=>Promise<void>;account:string;guided?:boolean}) {
  const [pending,setPending]=useState(''),[error,setError]=useState(''),[mode,setMode]=useState<'families'|'join'>('families');
  async function run(event:FormEvent<HTMLFormElement>,route:'families'|'join'){
    event.preventDefault();
    const data=Object.fromEntries(new FormData(event.currentTarget));
    setPending(route);setError('');
    try{await onChange(await api(route,data,account),route);}catch(ex){setError(message(ex));}finally{setPending('');}
  }
  const create=<form className="shared-form" onSubmit={e=>run(e,'families')}><label>家庭名称<input name="name" required maxLength={30} placeholder="例如：我们一家"/></label><button className="button primary" disabled={Boolean(pending)}><Plus size={16}/>创建家庭</button></form>;
  const join=<form className="shared-form" onSubmit={e=>run(e,'join')}><label>邀请码<input name="code" required maxLength={50} autoComplete="off"/></label><button className="button primary" disabled={Boolean(pending)}>加入家庭</button></form>;
  return <>{guided?<><div className="segments"><button className={mode==='families'?'selected':''} aria-pressed={mode==='families'} disabled={Boolean(pending)} onClick={()=>{setMode('families');setError('');}}>新建空账本</button><button className={mode==='join'?'selected':''} aria-pressed={mode==='join'} disabled={Boolean(pending)} onClick={()=>{setMode('join');setError('');}}>用邀请码加入</button></div>
    <p className="guide-description">{mode==='families'?'给家庭起个名字，就能开始使用自己的共享账本。':'输入家人发给你的一次性邀请码，加入已有账本。'}</p>{mode==='families'?create:join}</>:<div className="two-cards">
    <Card><CardHead title="创建家庭"/>{create}</Card><Card><CardHead title="加入家庭"/>{join}</Card>
  </div>}{error&&<div className="form-error" role="alert">{error}</div>}</>;
}

export function SharedApp() {
  const {theme,setTheme}=useTheme();
  const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true),[authError,setAuthError]=useState('');
  const [id,setId]=useState(''),[family,setFamily]=useState<Family|null>(null),[m,setMonth]=useState('');
  const [route,setRoute]=useState(sharedRoute),[menu,setMenu]=useState(false);
  const [modal,setModal]=useState<Modal>(),[code,setCode]=useState('');
  const [planPanel,setPlanPanel]=useState<{type:'plan'|'plan-detail';id?:string;initialDate?:string;initialName?:string}>();
  const [switching,setSwitching]=useState(false);
  const lastPlan=useRef<{family:string;id:string}>();
  const [budgetPanel,setBudgetPanel]=useState<{type:PanelType;id?:string;month:string}>();
  const [guide,setGuide]=useState<'family'|'goal'>();
  const [newLedger,setNewLedger]=useState<string>();
  const [dismissed,setDismissed]=useState<string>();
  const [highlightBill,setHighlightBill]=useState<string>();
  const [bookVersion,setBookVersion]=useState(0);
  const [info,setInfo]=useState(''),[error,setError]=useState(''),[removing,setRemoving]=useState(false);
  const serial=useRef(0);
  const selection=useRef('');
  const activeAccount=useRef('');
  const role=session?.families.find(item=>item.id===id)?.role;
  const stage=onboardingStage(Boolean(session),id,family,role==='管理员');
  const promptKey=session&&stage==='family'?guideKey(session.user.id,'','family'):undefined;
  function closeFamilyGuide(){
    if(promptKey){
      setDismissed(promptKey);
      try{localStorage.setItem(promptKey,'1');}catch{/* this session still remembers */}
    }
    setGuide(undefined);
  }
  function choose(next:string){serial.current++;selection.current=next;setId(next);setFamily(null);setMonth('');setCode('');setModal(undefined);setBudgetPanel(undefined);setPlanPanel(undefined);setGuide(undefined);setError('');setInfo('');setHighlightBill(undefined);}
  function go(page:Route){
    if(!isSharedRoute(page))return;
    setRoute(page);setMenu(false);setModal(undefined);setBudgetPanel(undefined);setPlanPanel(undefined);
    if(location.hash!=='#'+page){history.pushState(null,'','#'+page);window.scrollTo(0,0);}
  }
  function signedIn(next:Session){activeAccount.current=next.user.id;setSession(next);choose(next.families[0]?.id??'');}
  async function switchAccount(path:string,data:object){
    const next=await api<Session>(path,data,session?.user.id);
    const target=next.families.some(item=>item.id===id)?id:next.families[0]?.id??'';
    const previous=lastPlan.current;
    activeAccount.current=next.user.id;setSession(next);choose(target);setNewLedger(undefined);setSwitching(false);
    if(previous&&previous.family===target&&(route==='plans'||route==='approval'))setPlanPanel({type:'plan-detail',id:previous.id});
    else lastPlan.current=undefined;
    notifyAccountChange();
  }
  function expired(ex:unknown){if(ex instanceof ApiError&&ex.status===401){activeAccount.current='';choose('');setSwitching(false);setSession(null);setAuthError('登录已过期，请重新登录。');return true;}return false;}
  useEffect(()=>{
    api<Session>('session').then(signedIn).catch(ex=>{if(!(ex instanceof ApiError&&ex.status===401))setAuthError(message(ex));}).finally(()=>setLoading(false));
  },[]);
  useEffect(()=>{
    function changed(){setRoute(sharedRoute());setMenu(false);setModal(undefined);setBudgetPanel(undefined);setPlanPanel(undefined);window.scrollTo(0,0);}
    function accountChanged(event:StorageEvent){if(event.key===accountChangedKey)location.reload();}
    window.addEventListener('hashchange',changed);
    window.addEventListener('storage',accountChanged);
    return()=>{window.removeEventListener('hashchange',changed);window.removeEventListener('storage',accountChanged);};
  },[]);
  async function refresh(selected=id,background=false){
    if(!selected)return;
    const marker=++serial.current;
    try{
      const record=await api<Family>(`families/${selected}`,undefined,session?.user.id);
      if(marker!==serial.current)return;
      setFamily(record);setMonth(value=>value||(record.budgetDate??today(record)).slice(0,7));
      if(!background)setInfo('账本已同步。');
    }catch(ex){if(marker===serial.current&&!expired(ex))setError(message(ex));}
  }
  useEffect(()=>{
    if(!id)return;
    refresh(id,true);
    const timer=window.setInterval(()=>refresh(id,true),3500);
    return()=>{clearInterval(timer);};
  },[id,session?.user.id]);
  useEffect(()=>{
    if(promptKey&&promptKey!==dismissed&&!savedDeferral(promptKey))setGuide('family');
  },[promptKey,dismissed]);
  async function afterFamily(data:{family:string},mode:'families'|'join'){
    const next=await api<Session>('session',undefined,session?.user.id);
    setSession(next);
    choose(data.family);go('home');
    setNewLedger(mode==='families'?data.family:undefined);
    if(mode==='join')setInfo('已加入「'+next.families.find(item=>item.id===data.family)?.name+'」。');
  }
  async function action<T>(path:string,data:object){
    const account=session?.user.id;
    try{
      const result=await api<T>(path,data,account);
      if(account!==activeAccount.current)throw Error('当前账号已切换。');
      return result;
    }
    catch(ex){if(account===activeAccount.current)expired(ex);throw ex;}
  }
  async function saveBudget(month:string,change:BudgetAction){
    const target=id;
    const record=await action<Family>(`families/${target}/budget`,{month,...change});
    if(selection.current!==target)return;
    serial.current++;setFamily(record);
    if(change.operation!=='settle')setInfo(change.operation==='transfer'?'分类调拨已同步。':'月度预算已同步。');
  }
  async function savePlan(change:SharedPlanAction){
    const target=id;
    const record=await action<Family>(`families/${target}/plan`,change);
    if(selection.current!==target)throw Error('已切换家庭，请在原家庭查看结果。');
    serial.current++;setFamily(record);
    return record;
  }
  async function saveCalendar(change:CalendarChange){
    const target=id;
    const record=await action<Family>(`families/${target}/calendar`,change);
    if(selection.current!==target)throw Error('已切换家庭，请回到原家庭查看结果。');
    serial.current++;setFamily(record);
  }
  async function saveBill(bill:Bill,keepImport=false){
    if(bill.receipt&&!family?.reviews)throw Error('当前共享服务版本过旧，请使用新版家有余入账，以保留商品明细。');
    const previous=modal?.kind==='edit'?modal.bill:undefined;
    const target=id;
    const record=await action<Family>(`families/${target}/bills`,{...bill,version:previous?.version});
    if(selection.current!==target)return;
    serial.current++;setFamily(record);setModal(undefined);
    if(!previous){
      setMonth(bill.date.slice(0,7));setHighlightBill(bill.id);if(!keepImport)setBookVersion(version=>version+1);
    }
    setInfo((stage==='first-bill'||stage==='goal'?'第一笔账单已保存':'账单已保存并同步')+' · '+money(bill.amount));
  }
  async function saveGoal(goal:LedgerGoal){
    const target=id;
    const record=await action<Family>(`families/${target}/goal`,goal);
    if(selection.current!==target)return;
    serial.current++;setFamily(record);setInfo('家庭目标已保存并同步。');
  }
  async function removeBill(){
    if(!modal?.bill||removing)return;
    const bill=modal.bill,target=id;
    setRemoving(true);setError('');
    try{
      const record=await action<Family>(`families/${target}/remove`,{id:bill.id,version:bill.version});
      if(selection.current!==target)return;
      serial.current++;setFamily(record);setModal(undefined);setInfo('账单已删除。');
    }catch(ex){setError(message(ex));}
    finally{setRemoving(false);}
  }
  async function invite(){
    setError('');
    try{const result=await action<{code:string}>(`families/${id}/invite`,{});setCode(result.code);}
    catch(ex){setError(message(ex));}
  }
  async function logout(){
    try{await action('logout',{});activeAccount.current='';choose('');go('home');setSession(null);setInfo('');setAuthError('');lastPlan.current=undefined;notifyAccountChange();}
    catch(ex){setError(message(ex));}
  }
  const templateActor=session?.user.id;
  const templateRequest=useCallback(<T,>(path:string,body?:object)=>api<T>(path,body,templateActor),[templateActor]);
  if(loading)return <main className="shared-auth"><Card><p role="status">正在连接共享账本…</p></Card></main>;
  if(!session)return <Auth onSession={next=>{signedIn(next);notifyAccountChange();}} initialError={authError}/>;
  const actor=session.user;
  const open:Open=(kind,billId)=>{
    setError('');
    if(kind==='bill')startBill();
    if(kind==='plan'||kind==='plan-detail'){setInfo('');lastPlan.current=kind==='plan-detail'&&billId?{family:id,id:billId}:undefined;setPlanPanel({type:kind,id:billId});}
    if(isBudgetPanel(kind)){setInfo('');setBudgetPanel({type:kind,id:billId,month:m});}
    if(kind==='bill-detail'&&family){setBudgetPanel(undefined);const bill=family.bills.find(b=>b.id===billId) as SavedBill|undefined;if(bill)setModal({kind:'detail',bill});}
  };
  const currentRoute=route==='template-admin'?'template-admin':!id?'settings':route;
  const monthControl=<MonthPicker m={m} onChange={setMonth}/>;
  const homeToolbar=currentRoute==='home'&&Boolean(family&&m);
  const firstBill=Boolean(family&&!family.hasRecordedBill&&!family.bills.length);
  function startBill(){
    setGuide(undefined);setInfo('');setHighlightBill(undefined);go('book');setModal({kind:'new'});
  }
  const goalCard=family?
    <GoalCard goal={family.goal} onOpen={role==='管理员'?()=>setGuide('goal'):undefined}/>:undefined;
  return <div className="shell">
    <Sidebar route={currentRoute} go={go} members={family?.members??[]} expanded={menu} close={()=>setMenu(false)} shared sharedFamily={Boolean(id)} templateAdmin={session.templateAdmin} onInvite={role==='管理员'?()=>go('settings'):undefined}/>
    <main className={'main shared-page page-'+currentRoute}>
    <div className={'utility'+(homeToolbar?' shared-home-toolbar':'')}>
      <div className="mobile-brand"><button className="icon-button" aria-label="展开导航" aria-expanded={menu} onClick={()=>setMenu(!menu)}><Menu size={22}/></button><span>家有余</span></div>
      <div className="utility-actions">
        {homeToolbar&&<div className="shared-home-month">{monthControl}</div>}
        {session.families.length>0&&<select className="shared-family-switch" aria-label="当前家庭" value={id} onChange={e=>choose(e.target.value)}>{session.families.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select>}
        <details className="shared-account" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;}} onKeyDown={event=>{
          if(event.key==='Escape'&&event.currentTarget.open){event.preventDefault();event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}
        }}>
          <summary className="identity-button" aria-label="账号菜单"><Avatar member={{...actor,active:true,role:'成员'}} size={34}/><ChevronDown size={14} aria-hidden="true"/></summary>
          <div className="identity-menu account-preferences"><span>{actor.name}</span><button type="button" onClick={event=>{const details=event.currentTarget.closest('details');if(details)details.open=false;setSwitching(true);}}><UsersRound size={16}/>切换账号</button><ThemeOptions theme={theme} onChange={setTheme}/><button type="button" onClick={logout}><LogOut size={16}/>退出登录</button></div>
        </details>
        {homeToolbar&&(!firstBill||newLedger!==family?.id)&&<button type="button" className="button primary shared-home-record" onClick={startBill}><Plus size={17}/>{firstBill?'记第一笔':'记一笔'}</button>}
      </div>
    </div>
    {error&&modal?.kind!=='remove'&&<p role="alert" className="form-error">{error}</p>}{info&&<p className="shared-status" role="status">{info}</p>}
    {currentRoute==='template-admin'?<TemplateAdmin key={actor.id} request={templateRequest} members={family?.members??[]}/>:currentRoute==='settings'?<>
      <PageHead title="家庭设置" detail="管理成员、家庭工作区和邀请码。"/>
      {family&&<section className="family-banner"><IconTile name="home"/><h2>{family.name}</h2></section>}
      <div className="settings-layout">
      {family&&<Card className="shared-members"><CardHead title="家庭成员">{role==='管理员'&&<Primary onClick={invite}>生成邀请码</Primary>}</CardHead>
        {code&&<div className="notice"><label>一次性邀请码（7 天有效）<input readOnly value={code} onFocus={e=>e.target.select()}/></label></div>}
        {family.members.map(member=><div className="detail-line" key={member.id}><span className="table-category"><Avatar member={member} size={28}/>{member.name}</span><span>{member.role}</span></div>)}
      </Card>}
      <div className="settings-ledger">{goalCard}{id?<FamilyForms onChange={afterFamily} account={actor.id}/>:<Card className="guide-resume"><IconTile name="home"/><div><strong>设置你的第一个家庭</strong><p className="muted">新建空账本，或者加入家人已经创建的账本。</p></div><Primary onClick={()=>setGuide('family')}>继续设置家庭</Primary></Card>}</div></div>
    </>:family&&m?(currentRoute==='home'?<Overview f={family} m={m} open={open} go={go} monthControl={null} shared showDashboard extra={goalCard} newLedger={newLedger===family.id}/>:
      currentRoute==='budget'?<BudgetPage f={family} m={m} open={open} go={go} monthControl={monthControl} editable={role==='管理员'}/>:
      currentRoute==='pool'?<PoolPage f={family} m={m} open={open} go={go}/>:
      currentRoute==='analysis'?<Analysis f={family} m={m} open={open} go={go} monthControl={monthControl}/>: 
      currentRoute==='templates'?<TemplateCenter key={family.id+actor.id} family={family} request={templateRequest} onSubmit={async planId=>{
        const result=await templateRequest<Family>('families/'+family.id);
        if(selection.current!==family.id)return;
        serial.current++;setFamily(result);go('plans');open('plan-detail',planId);
      }}/>:currentRoute==='calendar'?<LifeCalendar key={family.id} family={family} today={family.budgetDate??today(family)} save={saveCalendar}
        onPlan={(initialDate,initialName)=>setPlanPanel({type:'plan',initialDate,initialName})} onView={planId=>open('plan-detail',planId)}/>:
      currentRoute==='plans'||currentRoute==='approval'?<Plans key={currentRoute} f={family} m={m} open={open} go={go} approval={currentRoute==='approval'} member={actor.id} shared/>:
      <Book key={id+'-'+bookVersion} f={family} m={m} open={open} go={go} extra={goalCard} highlightBill={highlightBill} receiptImport={{
        member:actor.id,shared:true,settings:()=>go('settings'),
        recognize:(image,signal)=>api<{text:string}>(`families/${id}/receipt-recognition`,{image},actor.id,signal),
        save:bill=>saveBill(bill,true),
        update:async bill=>{
          if(!family.reviews)throw Error('当前共享服务版本过旧，请使用新版家有余修改账单。');
          const target=id;
          const updated=await action<Family>(`families/${target}/bills`,bill);
          if(selection.current===target){serial.current++;setFamily(updated);}
        }
      }} monthControl={<>{monthControl}<button className="button outline" onClick={()=>refresh()}><RefreshCw size={16}/>刷新账本</button></>}/>):<Card><Empty title="正在读取家庭账本" detail="连接恢复后会自动重试。"><button className="button outline" onClick={()=>refresh()}>立即重试</button></Empty></Card>}
    {guide==='family'&&!id&&<Drawer title="设置你的第一个家庭" presentation="onboarding" onClose={closeFamilyGuide} footer={<button className="button outline" onClick={closeFamilyGuide}>稍后设置</button>}><FamilyForms onChange={afterFamily} account={actor.id} guided/></Drawer>}
    {switching&&<AccountSwitcher session={session} close={()=>setSwitching(false)} activate={switchAccount}/>}
    {family&&guide==='goal'&&<GoalWizard existing={family.goal} today={today(family)} close={()=>setGuide(undefined)} save={saveGoal} finish={()=>setGuide(undefined)}/>}
    {family&&planPanel&&<SharedPlanPanel key={planPanel.type+'-'+(planPanel.id??'new')} f={family} member={actor.id} {...planPanel} save={savePlan}
      retryProposal={async draft=>{
        await templateRequest('families/'+family.id+'/proposals',{id:draft.id,values:draft.values,meta:draft.meta,submit:true,retry:true});
        const updated=await templateRequest<Family>('families/'+family.id);
        if(selection.current===family.id){serial.current++;setFamily(updated);}
      }}
      onView={planId=>{lastPlan.current={family:id,id:planId};setPlanPanel({type:'plan-detail',id:planId});}} onEdit={planId=>setPlanPanel({type:'plan',id:planId})} onClose={()=>setPlanPanel(undefined)}/>}
    {family&&budgetPanel&&isBudgetPanel(budgetPanel.type)&&<BudgetPanel f={family} m={budgetPanel.month} type={budgetPanel.type} id={budgetPanel.id} onOpenBill={billId=>open('bill-detail',billId)} close={()=>setBudgetPanel(undefined)} editable={role==='管理员'} save={change=>saveBudget(budgetPanel.month,change)}/>}
    {family&&modal&&['new','edit'].includes(modal.kind)&&<BillForm key={modal.kind} f={family} b={modal.bill} member={actor.id} shared onClose={()=>setModal(undefined)} save={saveBill} goSettings={()=>go('settings')}/>}
    {family&&modal?.kind==='detail'&&modal.bill&&<Drawer title="账单详情" onClose={()=>setModal(undefined)} footer={modal.bill.plan?
      <button className="button primary" onClick={()=>{const plan=modal.bill?.plan;setModal(undefined);if(plan)open('plan-detail',plan);}}>查看关联计划</button>:
      modal.bill.member===actor.id&&<><button className="button danger" onClick={()=>setModal({...modal,kind:'remove'})}>删除账单</button><button className="button primary" onClick={()=>setModal({...modal,kind:'edit'})}>编辑账单</button></>}>
       {modal.bill.receipt?<ReceiptDetails shared f={family} b={modal.bill} actor={actor.id} save={async review=>{
        const target=id;
        const updated=await action<Family>(`families/${target}/reviews`,{...review,id:modal.bill?.id});
        if(selection.current===target){serial.current++;setFamily(updated);}
      }}/>:<><div className="highlight"><strong>{money(modal.bill.amount)}</strong><span>{billLabels[modal.bill.type]}</span></div>
      {[['备注',modal.bill.note||'无备注'],['日期',modal.bill.date.replace('T',' ')],['成员',memberName(family,modal.bill.member)],['分类',categoryName(family,modal.bill.category)],['账户',family.accounts.find(account=>account.id===modal.bill?.account)?.name]].map(([label,value])=><div className="detail-line" key={label}><span>{label}</span><strong>{value}</strong></div>)}</>}
    </Drawer>}
    {modal?.kind==='remove'&&modal.bill&&<Drawer title="删除这笔账单？" onClose={()=>setModal(undefined)} footer={<><button className="button outline" onClick={()=>setModal({...modal,kind:'detail'})}>取消</button><button className="button danger" disabled={removing} onClick={removeBill}>确认删除</button></>}><p>{modal.bill.note||billLabels[modal.bill.type]} · {money(modal.bill.amount)}</p>{error&&<div className="form-error" role="alert">{error}</div>}</Drawer>}
  </main></div>;
}
