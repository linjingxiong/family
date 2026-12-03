import {useEffect,useRef,useState} from 'react';
import {ArrowRight,ChevronLeft,Play,RotateCcw,X} from 'lucide-react';
import {newFamily,pool,saveBill,savePlan,setBudget,settleBudget,today,vote,yuan,type Bill,type LedgerGoal} from './domain';
import {GoalCard,GoalWizard} from './goals';
import {Sidebar} from './navigation';
import {BillForm,Panel} from './panels';
import {Book,MonthPicker,Overview,PageHead,Plans,PoolPage,type Route} from './pages';
import {Card,Drawer,Icon,IconTile,TourDialog} from './ui';

function tourExample(){
  const {family:empty,member}=newFamily('小满家','林夏');
  empty.accounts=[{id:'card',name:'家庭银行卡'}];
  const day=today(empty);
  const month=day.slice(0,7);
  const [year,monthNumber]=day.split('-').map(Number);
  const previousMonth=new Date(Date.UTC(year,monthNumber-2,1)).toISOString().slice(0,7);
  const targetDate=new Date(Date.UTC(year,monthNumber+1,15)).toISOString().slice(0,10);
  const goal:LedgerGoal={kind:'travel',name:'家庭旅行',amount:yuan(3600),targetDate};
  const withGoal={...structuredClone(empty),goal};
  const firstBill:Bill={id:'first-bill',type:'expense',amount:yuan(32.60),category:'food',member,date:day,account:'card',note:''};
  const recorded=structuredClone(withGoal);
  saveBill(recorded,firstBill);
  const pending=structuredClone(recorded);
  pending.members.push({id:'second',name:'陈安',role:'成员',active:true},{id:'third',name:'小禾',role:'成员',active:true});
  setBudget(pending,previousMonth,{travel:yuan(2500)},true);
  settleBudget(pending,previousMonth,member);
  const planId='weekend-trip';
  savePlan(pending,{id:planId,author:member,name:'周末家庭短途游',amount:yuan(1200),category:'travel',date:targetDate,reason:'给全家周末出行预留交通和住宿费用。',description:'',image:'/images/trip.jpg'},true);
  const oneVote=structuredClone(pending);
  vote(oneVote,planId,'second',true);
  const approved=structuredClone(oneVote);
  vote(approved,planId,'third',true);
  return {member,day,month,goal,firstBill,planId,empty,withGoal,recorded,pending,oneVote,approved};
}

const stages=[
  {title:'创建家庭账本',detail:'演示资料已填好。点「下一步」创建一本空账本。',screen:'create'},
  {title:'空账本首页',detail:'新账本突出「记第一笔」。想提前规划，也可以在下方设置家庭目标。',screen:'empty'},
  {title:'选择目标',detail:'示例选择了「家庭旅行」。接着填写金额和日期。',screen:'goal',goalStep:0},
  {title:'设定金额和日期',detail:'这家人打算为旅行准备 ¥3,600。下一步会展示每月参考储蓄。',screen:'goal',goalStep:1},
  {title:'确认目标',detail:'点击下一步保存示例目标。目标金额独立于实际收支和可申请额度。',screen:'goal',goalStep:2},
  {title:'家庭目标已保存',detail:'旅行目标已显示在首页。可以继续体验家庭计划审批，也可以单独体验记账。',screen:'saved'},
  {title:'记第一笔',detail:'这是一笔 ¥32.60 的餐饮支出。已带入日期和支付账户，点下一步保存。',screen:'bill'},
  {title:'账单已保存',detail:'新账单已出现在列表里，本月支出也同步更新。接下来体验家庭计划审批。',screen:'recorded'},
  {title:'查看审批',detail:'示例家庭后来加入了两位成员，上月预算结余转入 ¥2,500。现在由陈安查看这笔申请。',screen:'pending'},
  {title:'记录第一票',detail:'陈安投了同意票。三人家庭需要其他两位成员都同意，下一步由小禾投票。',screen:'oneVote'},
  {title:'审批通过',detail:'两票同意后，系统锁定了 ¥1,200。查看通过前后的可申请额度。',screen:'approved'},
  {title:'回看预备池',detail:'现在总额为 ¥2,500，可申请 ¥1,300，锁定 ¥1,200。你可以重播或退出。',screen:'pool'},
] as const;

const ignore=()=>{};
function makeInert(node:HTMLDivElement|null){if(node)node.inert=true;}

export function Tour(){
  const [example]=useState(tourExample);
  const [index,setIndex]=useState(0);
  const nav=useRef<HTMLDivElement>(null);
  const step=stages[index];
  const stage=step.screen;
  const complete=index===stages.length-1;
  const fromShared=new URLSearchParams(location.search).get('from')==='shared';
  const exitHref=fromShared?'?workspace=shared#home':'?workspace=demo#home';
  const exit=()=>location.assign(exitHref);
  const [triedBill,setTriedBill]=useState(false);
  const stepNumber=index+1-(!triedBill&&index>=8?2:0);
  const stepCount=stages.length-(triedBill?0:2);
  const title='流程演示 · '+stepNumber+' / '+stepCount;
  const approval=stage==='pending'||stage==='oneVote'||stage==='approved';
  const modal=stage==='create'||stage==='goal'||stage==='bill'||approval;
  const snapshot=stage==='bill'||stage==='saved'?example.withGoal:stage==='recorded'?example.recorded:stage==='pending'?example.pending:stage==='oneVote'?example.oneVote:stage==='approved'||stage==='pool'?example.approved:example.empty;
  const f=!triedBill&&(approval||stage==='pool')?{...snapshot,bills:[]}:snapshot;
  function move(direction:1|-1){
    setIndex(value=>{
      if(direction===1&&stage==='saved')return value+3;
      if(direction===-1&&stage==='pending'&&!triedBill)return value-3;
      return Math.max(0,Math.min(stages.length-1,value+direction));
    });
  }
  const route:Route=approval?'approval':stage==='pool'?'pool':stage==='bill'||stage==='recorded'?'book':stage==='create'?'settings':'home';
  useEffect(()=>{
    window.scrollTo(0,0);
    if(!modal)nav.current?.querySelector<HTMLElement>('.tour-actions .primary')?.focus({preventScroll:true});
  },[index,modal]);

  const controls=<div className="tour-actions">
    {index>0&&<button className="button outline" onClick={()=>move(-1)}><ChevronLeft size={16}/>上一步</button>}
    {stage==='saved'&&<button className="button outline" onClick={()=>{setTriedBill(true);setIndex(index+1);}}>体验记账</button>}
    {complete?<><button className="button outline" onClick={()=>{setTriedBill(false);setIndex(0);}}><RotateCcw size={16}/>重播</button><a className="button primary" href={exitHref}>退出演示</a></>:
      <button className="button primary" autoFocus={modal&&stage!=='create'} onClick={()=>{if(stage==='saved')setTriedBill(false);move(1);}}>{stage==='saved'?'下一步：体验审批':'下一步'}<ArrowRight size={17}/></button>}
  </div>;
  const pageProps={f,m:example.month,open:ignore,go:ignore};
  const monthControl=<MonthPicker m={example.month} onChange={ignore}/>;
  const goalCard=<GoalCard goal={f.goal} onOpen={ignore}/>;
  const actor=stage==='approved'?'third':stage==='pending'||stage==='oneVote'?'second':example.member;
  const receipt=stage==='oneVote'||stage==='approved'?{choice:true,before:pool(example.pending).available}:undefined;

  return <div className="shell tour-shell">
    <div ref={makeInert}><Sidebar route={route} go={ignore} members={f.members} expanded={false} close={ignore}/></div>
    <main className={'main page-'+route} aria-hidden={modal||undefined}>
      {stage!=='create'&&<div className="tour-toolbar" ref={nav}>
        <div className="tour-toolbar-copy"><IconTile name="plan"/><div><p>{title} <span>· 示例数据</span></p><h2>{step.title}</h2><p>{step.detail}</p></div></div>
        {!modal&&<div className="tour-toolbar-actions">{controls}{!complete&&<a className="icon-button" href={exitHref} aria-label="退出演示" title="退出演示"><X size={18}/></a>}</div>}
      </div>}
      <div ref={makeInert}>
        {route==='settings'?<><PageHead title="家庭管理" detail="创建家庭，或使用家人发来的邀请码加入。"/><Card className="tour-family-card"><Icon name="home" size={25}/><h2>设置你的第一个家庭</h2></Card></>:
          route==='approval'?<Plans {...pageProps} approval member={actor}/>:
          route==='pool'?<PoolPage {...pageProps}/>:
          route==='book'?<Book {...pageProps} monthControl={monthControl} extra={goalCard} highlightBill={example.firstBill.id}/>:
          <Overview {...pageProps} monthControl={monthControl} extra={goalCard} shared/>}
      </div>
    </main>
    {modal&&<TourDialog.Provider value={{kicker:title+' · 示例数据',detail:step.detail,footer:controls,exit,intro:stage==='create'}}>
      {stage==='create'&&<Drawer title="设置你的第一个家庭" presentation="onboarding" onClose={exit}>
        <progress className="tour-intro-progress" value={stepNumber} max={stepCount} aria-label="演示进度"/>
        <div className="tour-intro-content">
          <img className="tour-intro-art" src={import.meta.env.BASE_URL+'images/tour/ledger-table.webp'} alt="" width={800} height={450}/>
          <p className="tour-intro-description">给家人建一本共用账本，一起记录日常收支。</p>
          <div className="tour-intro-name"><span>示例家庭</span><strong>{example.empty.name}</strong></div>
        </div>
      </Drawer>}
      {step.screen==='goal'&&<GoalWizard today={example.day} existing={example.goal} previewStep={step.goalStep} save={ignore} finish={ignore} close={exit}/>}
      {stage==='bill'&&<BillForm f={f} member={actor} example={example.firstBill} shared onClose={exit} goSettings={ignore} save={ignore}/>}
      {approval&&<Panel workspace={{family:f,member:actor}} m={example.month} type="plan-detail" id={example.planId} open={ignore} operate={ignore} create={ignore} goSettings={ignore} close={exit} previewReceipt={receipt}/>}
    </TourDialog.Provider>}
  </div>;
}

export function TourLink(){
  return <a className="button outline tour-link" href="?workspace=tour"><Play size={15}/>流程演示</a>;
}
