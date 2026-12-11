import {ReceiptRow} from './receipt-details';
import {ReceiptImport,type ReceiptImportContext} from './receipt-import';
import {planDateLabel} from './plan-fields';
import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {ArrowDownRight,ArrowRight,ArrowUpRight,ChevronDown,ChevronLeft,ChevronRight,Filter,Plus,Search} from 'lucide-react';
import {actual,approvedAmount,billLabels,categoryName,entryLabels,memberName,money,planHeld,pool,summation,totals,visibleBills,budgetRows,statusLabels,threshold,type Family,type Workspace,type Plan,type BudgetRow} from './domain';
import {Amount,Avatar,BarGraph,Badge,BillRow,Card,CardHead,CategoryArtwork,CategoryRows,Empty,Icon,IconTile,InterfaceMark,Legend,Meta,PlanPhoto,PlanRow,Primary,Ring,TextButton,barsFor,monthLabel,shortDate} from './ui';

export type Route='home'|'book'|'budget'|'pool'|'plans'|'approval'|'analysis'|'settings'|'calendar'|'templates'|'template-admin';
export type PanelType='bill'|'bill-detail'|'budget'|'transfer'|'settle-budget'|'budget-detail'|'plan'|'plan-detail'|'supplement'|'plan-expense'|'plan-refund'|'settlement'|'cancel-plan'|'delete-bill'|'family'|'invite'|'category'|'account'|'notifications';
export type Open=(type:PanelType,id?:string)=>void;
type Base={f:Family;m:string;open:Open;go:(page:Route)=>void};
export function PageHead({title,detail,children}:{title:string;detail:string;children?:React.ReactNode}){return <header className="page-head"><div><h1>{title}</h1><p>{detail}</p></div><div className="page-actions">{children}</div></header>;}
export function MonthPicker({m,onChange}:{m:string;onChange:(month:string)=>void}){
  const [selectedYear,selectedMonth]=m.split('-').map(Number);
  const [year,setYear]=useState(selectedYear);
  const [open,setOpen]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const firstMonth=useRef<HTMLButtonElement>(null);
  const panelId=useId();
  const now=new Date();
  const currentYear=now.getFullYear(), currentMonth=now.getMonth()+1;
  const monthValue=(year:number,month:number)=>String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0');

  useLayoutEffect(()=>{
    if(!open)return;
    function fitPanel(){
      if(!root.current||!panel.current)return;
      const left=root.current.getBoundingClientRect().left+root.current.clientLeft;
      const maxLeft=document.documentElement.clientWidth-panel.current.offsetWidth-12;
      panel.current.style.translate=(Math.max(12,Math.min(left,maxLeft))-left)+'px';
    }
    fitPanel();
    window.addEventListener('resize',fitPanel);
    return ()=>window.removeEventListener('resize',fitPanel);
  },[open]);

  useEffect(()=>{
    if(!open)return;
    firstMonth.current?.focus();
    function dismissOutside(event:PointerEvent){if(!root.current?.contains(event.target as Node))setOpen(false);}
    document.addEventListener('pointerdown',dismissOutside);
    return ()=>document.removeEventListener('pointerdown',dismissOutside);
  },[open]);

  function close(){setOpen(false);trigger.current?.focus();}
  function select(y:number,month:number){onChange(monthValue(y,month));close();}
  function step(delta:number){
    const month=selectedMonth+delta;
    const y=selectedYear+(month<1?-1:month>12?1:0);
    if(y>=1&&y<=9999)onChange(monthValue(y,(month+11)%12+1));
    setOpen(false);
  }

  return <div className="month-picker" ref={root} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setOpen(false);}} onKeyDown={event=>{
    if(open&&event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
  }}>
    <button className="month-step" type="button" onClick={()=>step(-1)} aria-label="上个月"><ChevronLeft size={16}/></button>
    <button className="month-trigger" type="button" ref={trigger} aria-label={'选择月份，当前'+monthLabel(m)} aria-expanded={open} aria-controls={open?panelId:undefined} aria-haspopup="dialog" onClick={()=>{setYear(selectedYear);setOpen(!open);}}>
      <Icon name="plan" size={16}/><span>{monthLabel(m)}</span><ChevronDown className="month-caret" size={13} aria-hidden="true"/>
    </button>
    <button className="month-step" type="button" onClick={()=>step(1)} aria-label="下个月"><ChevronRight size={16}/></button>
    {open&&<div className="month-panel" ref={panel} id={panelId} role="dialog" aria-label="选择月份">
      <header className="month-panel-head">
        <button type="button" aria-label="上一年" onClick={()=>setYear(year-1)} disabled={year<=1}><ChevronLeft size={18}/></button>
        <strong aria-live="polite">{year} 年</strong>
        <button type="button" aria-label="下一年" onClick={()=>setYear(year+1)} disabled={year>=9999}><ChevronRight size={18}/></button>
      </header>
      <div className="month-grid">{Array.from({length:12},(_,i)=>{
        const month=i+1;
        const selected=year===selectedYear&&month===selectedMonth;
        const current=year===currentYear&&month===currentMonth;
        return <button type="button" ref={month===selectedMonth?firstMonth:undefined} key={month} aria-pressed={selected} aria-current={current?'date':undefined} onClick={()=>select(year,month)}>{month}月</button>;
      })}</div>
      <footer className="month-panel-footer"><button type="button" onClick={()=>select(currentYear,currentMonth)}>回到本月</button></footer>
    </div>}
  </div>;
}
function ReserveHero({f,onClick}:{f:Family;onClick?:()=>void}){const p=pool(f);return <section className="reserve-hero"><div className="hero-art" aria-hidden="true"><i/><i/><i/></div><div className="reserve-head"><h2>家庭预备池总额</h2>{onClick&&<button className="hero-link" aria-label="查看家庭预备池" onClick={onClick}><ChevronRight size={24}/></button>}</div><div className="hero-money"><Amount n={p.total}/></div><div className="hero-breakdown"><div><Icon name="pool" size={26}/><span>可申请额度<strong><Amount n={p.available}/></strong></span></div><div><Icon name="lock" size={25}/><span>审批锁定额度<strong><Amount n={p.locked}/></strong></span></div></div></section>;}
function BudgetRingCard({f,m,rows,onClick}:{f:Family;m:string;rows:BudgetRow[];onClick?:()=>void}){
  const s=summation(rows);const percent=s.limit?Math.round(s.spent/s.limit*1000)/10:0;
  return <Card className="budget-ring-card"><CardHead title={'本月预算执行（'+Number(m.slice(5,7))+'月）'}>{onClick&&<button className="subtle-icon" aria-label="查看月度预算" onClick={onClick}><ChevronRight size={19}/></button>}</CardHead><div className="budget-ring-content"><Ring percent={percent}/><div className="budget-legend"><p><span><i/>已支出</span><Amount n={s.spent}/></p><p><span><i/>剩余额度</span><Amount n={s.left}/></p><p><span>月度预算</span><Amount n={s.limit}/></p>{s.over>0&&<p className="negative"><span>分类超支</span><Amount n={s.over}/></p>}</div></div></Card>;
}
function HomeReserveCard({f,onClick}:{f:Family;onClick:()=>void}){
  const reserve=pool(f);
  if(reserve.total!==0)return <ReserveHero f={f} onClick={onClick}/>;
  return <Card className="reserve-hero home-reserve-zero">
    <CardHead title="家庭预备池"><button className="subtle-icon home-card-link" aria-label="查看家庭预备池" onClick={onClick}><ChevronRight size={19}/></button></CardHead>
    <div className="home-reserve-amount"><Amount n={reserve.total}/></div>
    <div className="home-reserve-metrics"><span><Icon name="pool" size={17}/>可申请 <Amount n={reserve.available}/></span><span><Icon name="lock" size={17}/>已锁定 <Amount n={reserve.locked}/></span></div>
    <p>月末结算后，各分类未用额度会转入这里。</p>
  </Card>;
}
export function Overview({f,m,open,go,monthControl,shared=false,extra,newLedger=false,showDashboard=false}:Base&{monthControl:React.ReactNode;shared?:boolean;extra?:React.ReactNode;newLedger?:boolean;showDashboard?:boolean}){
  const unused=!f.hasRecordedBill&&!f.bills.length&&!f.budgets.length&&!f.plans.length;
  if(!showDashboard&&(shared||unused))return <LedgerOverview f={f} m={m} open={open} go={go} monthControl={monthControl} extra={extra} newLedger={newLedger}/>;
  const first=!f.hasRecordedBill&&!f.bills.length;
  const b=f.budgets.find(b=>b.month===m);const rows=b?budgetRows(f,b):[];const pending=f.plans.filter(p=>p.status==='voting'||p.status==='approved'||p.status==='executing');
  const byDate=pending.slice().sort((a,b)=>a.date.localeCompare(b.date));
  const executing=byDate.find(plan=>plan.status==='executing');
  const upcoming=byDate.filter(plan=>plan!==executing);
  const featured=executing?[...upcoming.slice(0,1),executing]:upcoming.slice(0,2);
  const recent=visibleBills(f).filter(b=>b.date.startsWith(m)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);const monthTotals=totals(f,m);
  return <><PageHead title={'你好，'+f.name} detail="本月家庭财务情况一览">{monthControl}</PageHead>{first&&newLedger&&<LedgerOpening f={f} onRecord={()=>open('bill')}/>}<div className="dashboard">
    <div className="dash-pair dash-top">
      <HomeReserveCard f={f} onClick={()=>go('pool')}/><BudgetRingCard f={f} m={m} rows={rows} onClick={()=>go('budget')}/>
    </div>
    <div className="dash-pair dash-details"><Card className="dashboard-plans"><CardHead title={<>进行中的家庭计划 <span className="count">{pending.length}</span></>}><TextButton onClick={()=>go('plans')}>查看全部</TextButton></CardHead>{pending.length?<div className="plan-list">{featured.map(p=><PlanRow key={p.id} f={f} plan={p} omitFallback onClick={()=>open('plan-detail',p.id)}/>)}</div>:<Empty title="暂无进行中的计划" detail="可以从预备池发起家庭计划。"><button className="button outline" onClick={()=>open('plan')} disabled={!f.categories.length}>发起计划</button></Empty>}</Card>
    <Card className="dashboard-categories"><CardHead title="分类预算使用情况"><TextButton onClick={()=>go('budget')}>查看详情</TextButton></CardHead>{rows.length?<CategoryRows rows={rows} f={f} onClick={id=>open('budget-detail',id)}/>:<Empty title="暂无分类预算" detail="制定预算后即可追踪各分类的花费。"/>}</Card>
    <Card className="dashboard-recent"><CardHead title="最近账单"><TextButton onClick={()=>go('book')}>查看全部</TextButton></CardHead>{recent.length?<div>{recent.map(b=><BillRow key={b.id} bill={b} f={f} onClick={()=>open('bill-detail',b.id)}/>)}</div>:<Empty title="本月暂无账单" detail="可以在账本中添加收入或支出。">{!first&&<button className="button outline" onClick={()=>open('bill')}>快速记账</button>}</Empty>}</Card></div>
    <Card className="dashboard-trend"><CardHead title="家庭收支趋势"><Legend/></CardHead><BarGraph data={barsFor(f,m)}/></Card>
    <div className="month-summary"><span><ArrowDownRight size={17}/>本月收入 <Amount n={monthTotals.income}/></span><span><ArrowUpRight size={17}/>本月支出 <Amount n={monthTotals.expense}/></span><span>本月结余 <Amount n={monthTotals.balance}/></span></div>
  </div>{extra&&<div className="dashboard-extra">{extra}</div>}</>;
}
function LedgerOpening({f,onRecord}:{f:Family;onRecord:()=>void}){
  return <section className="ledger-opening" aria-labelledby="ledger-opening-title">
      <div className="ledger-opening-cover"><InterfaceMark name="budget-empty"/><span>家庭账本</span><strong>{f.name}</strong></div>
      <div className="ledger-opening-copy"><p className="ledger-opening-status">账本已创建</p><h2 id="ledger-opening-title">{f.name}的账本</h2><p>从一笔日常收支开始，慢慢记下全家的生活。</p>
        <Primary onClick={onRecord}>记第一笔<ArrowRight size={17}/></Primary>
      </div>
    </section>;
}
function LedgerOverview({f,m,open,go,monthControl,extra,newLedger}:Base&{monthControl:React.ReactNode;extra?:React.ReactNode;newLedger:boolean}){
  const first=!f.hasRecordedBill&&!f.bills.length;
  const recent=visibleBills(f).filter(b=>b.date.startsWith(m)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
  return <><PageHead title={'你好，'+f.name} detail={first?'你的家庭账本已准备好。':'查看这个月的家庭收支。'}>{!first&&<>{monthControl}<Primary onClick={()=>open('bill')}><Plus size={18}/>记一笔</Primary></>}</PageHead>
    {first&&newLedger?<LedgerOpening f={f} onRecord={()=>open('bill')}/>:first?<section className="ledger-welcome">
      <IconTile name="book"/><div><h2>从第一笔开始</h2><p>记一笔今天的支出或收入，首页就会显示家庭收支。</p></div>
      <Primary onClick={()=>open('bill')}><Plus size={18}/>记第一笔</Primary>
    </section>:<><MonthMetrics f={f} m={m}/>
      <Card className="home-recent"><CardHead title="最近账单"><TextButton onClick={()=>go('book')}>查看账本</TextButton></CardHead>
      {recent.length?recent.map(b=><BillRow key={b.id} bill={b} f={f} onClick={()=>open('bill-detail',b.id)}/>):<Empty title="所选月份暂无账单" detail="可以切换月份查看历史记录。"/>}</Card></>}
    {extra}
    {!first&&recent.length>0&&<Card><CardHead title="家庭收支趋势"><Legend/></CardHead><BarGraph data={barsFor(f,m)}/></Card>}
  </>;
}
function FinanceMetrics({income,expense,balance,monthly=false}:{income:number;expense:number;balance:number;monthly?:boolean}){
  const prefix=monthly?'本月':'';
  return <div className="metric-grid finance-metrics">
    <Card><Meta label={prefix+'收入'} value={<Amount n={income}/>}/></Card>
    <Card><Meta label={prefix+'支出'} value={<Amount n={expense}/>}/></Card>
    <Card><Meta label={prefix+'结余'} value={<Amount n={balance}/>}/></Card>
  </div>;
}
function MonthMetrics({f,m}:{f:Family;m:string}){return <FinanceMetrics {...totals(f,m)} monthly/>;}
export function Book({f,m,open,monthControl,extra,highlightBill,receiptImport}:Base&{monthControl:React.ReactNode;extra?:React.ReactNode;highlightBill?:string;receiptImport?:ReceiptImportContext}){
  const [q,setQ]=useState(''),[type,setType]=useState(''),[member,setMember]=useState(''),[category,setCategory]=useState(''),[all,setAll]=useState(false);
  const bills=visibleBills(f),first=!f.hasRecordedBill&&!f.bills.length;
  const filtered=Boolean(q.trim()||type||member||category);
  const inRange=bills.filter(b=>all||b.date.startsWith(m));
  const shown=inRange.filter(b=>(!type||type===b.type)&&(!member||member===b.member)&&(!category||category===b.category)&&(!q||[b.note,b.receipt?.merchant??'',b.receipt?.platform??'',...(b.receipt?.items.map(i=>i.name)??[]),categoryName(f,b.category),memberName(f,b.member)].some(t=>t.toLowerCase().includes(q.trim().toLowerCase())))).sort((a,b)=>b.date.localeCompare(a.date));
  const groups=shown.reduce<Record<string,typeof shown>>((a,b)=>{(a[b.date.slice(0,10)]??=[]).push(b);return a;},{});
  return <><PageHead title="日常账本" detail="每笔收支，都有清楚的去向。">{!first&&<>{monthControl}<Primary onClick={()=>open('bill')}><Plus size={18}/>快速记账</Primary></>}</PageHead>
    {(!first||receiptImport)&&<MonthMetrics f={f} m={m}/>}
    <Card className="book-card"><CardHead title="账单记录">{!first&&<span className="muted">共 {shown.length} 笔</span>}</CardHead>{receiptImport&&<ReceiptImport key={f.id+receiptImport.member} family={f} context={receiptImport} empty={first}/>}{bills.length>0&&<div className="filters"><label className="search"><Search size={17}/><input aria-label="搜索账单" placeholder="搜索商家、商品或备注" value={q} onChange={e=>setQ(e.target.value)}/></label><select aria-label="类型筛选" value={type} onChange={e=>setType(e.target.value)}><option value="">全部类型</option>{Object.entries(billLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select><select aria-label="成员筛选" value={member} onChange={e=>setMember(e.target.value)}><option value="">全部成员</option>{f.members.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select><select aria-label="分类筛选" value={category} onChange={e=>setCategory(e.target.value)}><option value="">全部分类</option>{f.categories.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><select aria-label="时间范围" value={all?'all':'month'} onChange={e=>setAll(e.target.value==='all')}><option value="month">所选月份</option><option value="all">所有时间</option></select></div>}
    {shown.length?Object.entries(groups).map(([day,items])=><div className="bill-group" key={day}><div className="group-date">{shortDate(day)} <span>{new Intl.DateTimeFormat('zh-CN',{weekday:'long',timeZone:'UTC'}).format(new Date(day))}</span></div>{items.map(b=>b.receipt?<ReceiptRow context={receiptImport} key={b.id} f={f} b={b} highlight={highlightBill===b.id} onClick={()=>open('bill-detail',b.id)}/>:<BillRow key={b.id} bill={b} f={f} showDate={false} highlight={highlightBill===b.id} onClick={()=>open('bill-detail',b.id)}/>)}</div>):
      first&&receiptImport?<div className="receipt-manual"><button className="button outline" onClick={()=>open('bill')}>手动记一笔</button></div>:first?<Empty title="账本还是空的" detail="先记下手边的一笔支出或收入。"><Primary onClick={()=>open('bill')}><Plus size={18}/>记第一笔</Primary></Empty>:
      filtered?<Empty title="未找到符合条件的账单" detail="试试清除筛选，或切换查看月份。"><button className="button outline" onClick={()=>{setQ('');setType('');setCategory('');setMember('');}}>清除筛选</button></Empty>:
      <Empty title={bills.length?'所选月份暂无账单':'暂无账单'} detail={bills.length?'可以查看其他月份的账单。':'新记一笔后会显示在这里。'}>{bills.length>0&&<button className="button outline" onClick={()=>setAll(true)}>查看所有时间</button>}</Empty>}</Card>
    {extra}</>;
}
export function BudgetPage({f,m,open,monthControl,editable=true}:Base&{monthControl:React.ReactNode;editable?:boolean}){
  const b=f.budgets.find(b=>b.month===m);const rows=b?budgetRows(f,b):[];const s=summation(rows);
  return <><PageHead title="月度预算" detail="按类别分配额度，月末把可用结余存入预备池。">{monthControl}{editable&&b&&b.status!=='closed'&&<Primary onClick={()=>open('budget')}><Plus size={18}/>编辑预算</Primary>}</PageHead>
    {b?<><div className="two-cards budget-overview"><section className="reserve-hero"><div className="hero-art" aria-hidden="true"><i/><i/><i/></div><div className="reserve-head"><h2>总预算</h2></div><div className="hero-money"><Amount n={s.limit}/></div><div className="hero-breakdown"><div><Icon name="expense"/><span>已支出<strong><Amount n={s.spent}/></strong></span></div><div><Icon name="budget"/><span>剩余预算<strong><Amount n={s.left}/></strong></span></div></div></section><BudgetRingCard f={f} m={m} rows={rows}/></div><div className="two-cards budget-details"><Card><CardHead title="分类预算使用情况"/><CategoryRows rows={rows} f={f} onClick={id=>open('budget-detail',id)}/></Card><Card className="budget-control"><CardHead title="月末结算"><span className="badge">{b.status==='active'?'已发布':b.status==='closed'?'已结算':'草稿'}</span></CardHead><div className="paired"><Meta label={b.status==='closed'?'已转入预备池':'预计转入预备池'} value={<Amount n={s.left}/>}/><Meta label="分类超支" value={<Amount n={s.over}/>}/></div><p className="muted">每项正结余独立计算。超支单独记录，跨月结余进入预备池。</p><div className="button-row">{editable&&b.status==='active'&&<button className="button outline" onClick={()=>open('transfer')}>分类调拨</button>}{(editable||b.status==='closed')&&<button className={'button '+(b.status==='active'?'primary':'outline')} disabled={b.status==='draft'} onClick={()=>open('settle-budget')}>{b.status==='closed'?'查看结算详情':'结算本月'}</button>}</div></Card></div>
    <Card><CardHead title="分类明细"/><div className="scroll-table"><table><thead><tr><th>分类</th><th>预算额度</th><th>净支出</th><th>预计结余</th><th>超支</th><th></th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><span className="table-category"><CategoryArtwork name={f.categories.find(category=>category.id===r.id)?.icon}/>{categoryName(f,r.id)}</span></td><td><Amount n={r.limit}/></td><td><Amount n={r.spent}/></td><td><Amount n={r.left}/></td><td className={r.over?'negative':'muted'}><Amount n={r.over}/></td><td><TextButton onClick={()=>open('budget-detail',r.id)}>明细</TextButton></td></tr>)}</tbody></table></div></Card><Card><CardHead title="预算操作记录"/>{b.changes.length?b.changes.slice().reverse().map((x,i)=><div className="detail-line" key={i}><span>{x.text}</span><span className="muted">{x.date}</span></div>):<p className="muted">无追加调整记录。</p>}</Card></>:<Card className="budget-empty-card"><Empty mark={<InterfaceMark name="budget-empty"/>} title="这个月还没有预算" detail={editable?"先给餐饮、出行等分类分配额度，记账后就能看到每类还剩多少。":"家庭管理员创建预算后，你就能在这里查看各类别额度。"}>{editable&&<Primary onClick={()=>open('budget')}>创建预算</Primary>}</Empty></Card>}</>;
}
export function PoolPage({f,open,go,readOnly=false}:Base&{readOnly?:boolean}){
  const [filter,setFilter]=useState('');const p=pool(f);
  const entries=f.ledger.filter(x=>!filter||x.kind===filter).slice().reverse();
  const inbound=f.ledger.filter(x=>x.kind==='MONTHLY_SURPLUS');const expense=-f.ledger.filter(x=>x.kind==='PLAN_EXPENSE'||x.kind==='PLAN_REFUND').reduce((s,x)=>s+x.total,0);
  const pending=f.plans.filter(p=>p.status==='voting');
  const monthlyInflow=inbound.reduce((sum,entry)=>sum+entry.total,0);
  const inflow=f.ledger.reduce((sum,entry)=>sum+Math.max(0,entry.total),0);
  return <><PageHead title="家庭预备池" detail="把每月节省的一点，留给全家想做的事。">{!readOnly&&<Primary onClick={()=>open('plan')}><Plus size={18}/>发起计划</Primary>}</PageHead><div className="pool-balance"><ReserveHero f={f}/></div><div className="pool-grid pool-details"><Card><CardHead title="月度结余来源"/><div className="budget-ring-content"><Ring scale={116} label="月结转入占比" percent={inflow?Math.round(monthlyInflow/inflow*100):0}/><div className="budget-legend"><p><span>累计月度转入</span><Amount n={monthlyInflow}/></p><p><span>累计计划净支出</span><Amount n={expense}/></p></div></div>{inbound.length?<div className="source-list">{inbound.slice(-3).reverse().map(e=><div className="detail-line" key={e.id}><span>{e.note}</span><Amount n={e.total}/></div>)}</div>:<p className="muted">预算结算后，分类正结余会显示在这里。</p>}</Card>
    <Card><CardHead title="资金流水"><label className="compact-filter"><Filter size={15}/><select aria-label="流水类型" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">全部流水</option>{Object.entries(entryLabels).map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></label></CardHead>{entries.length?<div className="scroll-table"><table><thead><tr><th>流水</th><th>总额变动</th><th>锁定变动</th><th>变动后总额</th></tr></thead><tbody>{entries.map(e=><tr key={e.id}><td><strong>{entryLabels[e.kind]}</strong><small>{e.note} · {shortDate(e.date)}</small></td><td className={e.total>0?'positive':''}>{e.total===0?'—':(e.total>0?'+ ':'− ')+money(Math.abs(e.total))}</td><td>{e.locked===0?'—':(e.locked>0?'+ ':'− ')+money(Math.abs(e.locked))}</td><td><Amount n={e.beforeT+e.total}/></td></tr>)}</tbody></table></div>:<Empty title="暂无此类流水" detail="锁定、释放和实际消费会分别显示。"/>}</Card>
    </div>{!readOnly&&<Card><CardHead title="待审批计划"><TextButton onClick={()=>go('approval')}>前往审批</TextButton></CardHead>{pending.length?pending.map(x=><PlanRow plan={x} f={f} key={x.id} onClick={()=>open('plan-detail',x.id)}/>):<Empty title="暂无待审批" detail={'当前可申请 '+money(p.available)}/>}</Card>}</>;
}
const grouped=(p:Plan,tab:string)=>tab==='all'||tab==='approval'&&(p.status==='voting'||p.supplements.some(s=>s.status==='voting'))||tab==='active'&&['approved','executing'].includes(p.status)||tab==='draft'&&p.status==='draft'||tab==='done'&&['completed','rejected','noConsensus','expired','cancelled','insufficient'].includes(p.status);
export function Plans({f,open,go,approval,member,shared=false}:Base&{approval:boolean;member:string;shared?:boolean}){
  const [tab,setTab]=useState('all');
  const priority=(p:Plan)=>p.status==='voting'||p.supplements.some(s=>s.status==='voting')?0:['executing','approved'].includes(p.status)?1:p.status==='draft'?2:3;
  const plans=f.plans.filter(p=>grouped(p,approval?'approval':tab)).sort((a,b)=>priority(a)-priority(b)||b.date.localeCompare(a.date));
  if(approval){
    const ballots=plans.flatMap(plan=>[plan,...plan.supplements].filter(item=>item.status==='voting').map(item=>item.ballot));
    const waiting=ballots.filter(ballot=>ballot.members.includes(member)&&!Object.hasOwn(ballot.votes,member)).length;
    const eligible=ballots.reduce((count,ballot)=>count+ballot.members.length,0);
    const responded=ballots.reduce((count,ballot)=>count+ballot.members.filter(id=>Object.hasOwn(ballot.votes,id)).length,0);
    const participation=eligible?Math.round(responded/eligible*100):0;
    return <>
      <PageHead title="审批中心" detail="查看家庭计划申请及成员投票。"><Primary onClick={()=>open('plan')}><Plus size={18}/>发起计划</Primary></PageHead>
      <div className="two-cards approval-overview">
        <section className="reserve-hero"><div className="hero-art" aria-hidden="true"><i/><i/><i/></div><div className="reserve-head"><h2>待审批申请</h2></div><div className="hero-money">{ballots.length}<small> 项</small></div><p>其中 {waiting} 项等待你投票</p></section>
        <Card className="approval-participation"><CardHead title="成员投票进度"/><div className="budget-ring-content"><Ring percent={participation} label="已投票" scale={116}/><div className="budget-legend"><p><span>已投票</span><strong>{responded}</strong></p><p><span>待投票</span><strong>{eligible-responded}</strong></p></div></div></Card>
      </div>
      <Card className="approval-queue"><CardHead title="待审批计划"><span className="count">{plans.length}</span></CardHead>{plans.length?plans.map(plan=>{
        const vote=plan.status==='voting'?plan:plan.supplements.find(item=>item.status==='voting');
        return <div className="approval-queue-row" key={plan.id}><PlanRow plan={plan} f={f} onClick={()=>open('plan-detail',plan.id)}/>{vote&&<span className="approval-queue-votes">{Object.values(vote.ballot.votes).filter(Boolean).length} / {threshold(vote.ballot.members.length)} 票同意</span>}</div>;
      }):<Empty title="暂无待审批申请" detail="发起计划后，可在这里查看进度与结果。"/>}</Card>
    </>;
  }
  return <><PageHead title="家庭计划" detail={shared?'发起计划、查看投票结果和锁定额度。':'从共同想做的事，到一起完成的计划。'}><button className="button outline" onClick={()=>go('approval')}>审批中心</button><Primary onClick={()=>open('plan')}><Plus size={18}/>发起计划</Primary></PageHead>
    <div className="two-cards plan-overview"><ReserveHero f={f} onClick={()=>go('pool')}/><Card><CardHead title="计划执行进度"/><div className="budget-ring-content"><Ring label="已完成" scale={116} percent={f.plans.length?Math.round(f.plans.filter(plan=>plan.status==='completed').length/f.plans.length*100):0}/><div className="budget-legend"><p><span>全部计划</span><strong>{f.plans.length}</strong></p><p><span>待审批</span><strong>{f.plans.filter(plan=>grouped(plan,'approval')).length}</strong></p><p><span>执行与待启动</span><strong>{f.plans.filter(plan=>grouped(plan,'active')).length}</strong></p></div></div></Card></div>
    <div className="segments">{['all','approval','active','draft','done'].map((item)=><button className={(item===tab)?'selected':''} onClick={()=>setTab(item)} key={item}>{({all:'全部计划',approval:'待审批',active:shared?'已通过':'执行与待启动',draft:'草稿',done:'已归档'})[item]} <span>{f.plans.filter(p=>grouped(p,item)).length}</span></button>)}</div>
    {plans.length?<div className="plan-grid plan-grid-list">{plans.map(p=>{const vote=p.status==='voting'?p:p.supplements.find(s=>s.status==='voting');const approvals=vote?Object.values(vote.ballot.votes).filter(Boolean).length:0;
      return <Card key={p.id} className="plan-card"><div className="plan-card-top"><PlanPhoto plan={p}/><div><span className="muted">{categoryName(f,p.category)}</span><h2>{p.name}</h2></div><Badge status={p.status}/></div><p>{p.reason}</p><div className="plan-card-values"><Meta label="申请金额" value={<Amount n={p.amount}/>}/><Meta label="申请人" value={memberName(f,p.author)}/><Meta label="计划日期" value={planDateLabel(p)}/></div>{vote?<div className="approval-meter"><div className="detail-line"><span>{vote.ballot.members.includes(member)&&!Object.hasOwn(vote.ballot.votes,member)?'等待你投票':'审批进度'}</span><strong>{approvals} / {threshold(vote.ballot.members.length)} 票同意</strong></div><div className="progress"><i style={{width:Math.min(100,approvals/threshold(vote.ballot.members.length)*100)+'%'}}/></div></div>:approvedAmount(f,p.id)>0?<div className="detail-line"><span>实际净支出 / 剩余锁定</span><strong>{money(actual(f,p.id))} / {money(planHeld(f,p.id))}</strong></div>:null}<div className="plan-card-end"><TextButton onClick={()=>open('plan-detail',p.id)}>{vote?'查看审批':'查看详情'}</TextButton></div></Card>;
    })}</div>:<Card><Empty title="当前分类下暂无计划" detail="发起计划后，可在这里查看进度与结果。"/></Card>}</>;
}
const categoryColors=['#7135ed','#9060f2','#aa88f4','#c3acf7','#d8c9fa','#e6dcfc'];

function SpendingBreakdown({rows,total}:{rows:{id:string;name:string;amount:number}[];total:number}){
  const positiveTotal=rows.reduce((sum,row)=>sum+Math.max(0,row.amount),0);
  const showRing=positiveTotal>0&&rows.every(row=>row.amount>=0);
  let start=0;
  const displayRows=rows.map((row,index)=>{
    const color=categoryColors[index%categoryColors.length];
    const end=start+(positiveTotal?Math.max(0,row.amount)/positiveTotal*100:0);
    const segment=row.amount>0?color+' '+start+'% '+end+'%':'';
    start=end;
    return {...row,color,segment};
  });
  const segments=displayRows.map(row=>row.segment).filter(Boolean).join(', ');
  return <div className={'spend-breakdown'+(showRing?' with-ring':'')}>
    {showRing&&<div className="spend-ring" style={{backgroundImage:'conic-gradient('+segments+')'}} aria-hidden="true"><div><Amount n={total}/><span>净支出</span></div></div>}
    <div>{displayRows.map(row=><div className="detail-line" key={row.id}><span className="table-category"><i className="spend-dot" style={{backgroundColor:row.color}}/>{row.name}</span><strong><Amount n={row.amount}/>{showRing&&<small className="muted"> {Math.round(row.amount/positiveTotal*100)}%</small>}</strong></div>)}</div>
  </div>;
}
export function Analysis({f,m,monthControl}:Base&{monthControl:React.ReactNode}){
  const [year,setYear]=useState(false);const prefix=year?m.slice(0,4):m;const total=totals(f,prefix);
  const spend=visibleBills(f).filter(b=>b.date.startsWith(prefix)&&(b.type==='expense'||b.type==='refund'));
  const sum=(selector:(x:(typeof spend)[number])=>boolean)=>spend.filter(selector).reduce((s,x)=>s+(x.type==='refund'?-x.amount:x.amount),0);
  const rows=(year?f.budgets.filter(b=>b.month.startsWith(prefix)):f.budgets.filter(b=>b.month===m)).flatMap(b=>budgetRows(f,b));
  const s=summation(rows);
  const memberSpend=f.members.map(member=>({member,amount:sum(bill=>bill.member===member.id)}));
  const highestSpend=Math.max(0,...memberSpend.map(row=>row.amount));
  const trend=barsFor(f,year?prefix+'-12':m,year?12:6);
  const from=new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5,7))-(year?Number(m.slice(5,7)):6),1));
  const reserve=trend.map((b,i)=>{const dt=new Date(from);dt.setUTCMonth(from.getUTCMonth()+i);const key=dt.toISOString().slice(0,7);return {label:b.label,income:f.ledger.filter(e=>e.date.slice(0,7)<=key).reduce((sum,e)=>sum+e.total,0)};});
  return <><PageHead title="财务分析" detail="看见每月变化，也看见全家一起攒下的余量。">{monthControl}<div className="segments compact"><button className={!year?'selected':''} onClick={()=>setYear(false)}>按月</button><button className={year?'selected':''} onClick={()=>setYear(true)}>按年</button></div></PageHead>
    <FinanceMetrics {...total}/>
    <Card className="analysis-trend"><CardHead title="收支趋势"><Legend/></CardHead><BarGraph data={trend}/></Card>
    <div className="two-cards"><Card><CardHead title="分类支出占比"/>{spend.length?<SpendingBreakdown total={total.expense} rows={f.categories.map(c=>({id:c.id,name:c.name,amount:sum(b=>b.category===c.id)}))}/>:<Empty title="暂无支出" detail="添加支出或切换统计期间。"/>}</Card><Card><CardHead title="成员净支出"/>{memberSpend.map(({member,amount})=><div className="detail-line member-spend-row" key={member.id}><span className="table-category"><Avatar member={member} size={28}/>{member.name}</span>{highestSpend>0&&<div className="progress" aria-hidden="true"><i style={{width:Math.max(0,amount)/highestSpend*100+'%'}}/></div>}<strong><Amount n={amount}/></strong></div>)}<div className="detail-line"><span>预算使用率</span><strong>{s.limit?Math.round(s.spent/s.limit*100):0}%</strong></div></Card></div><Card><CardHead title="预备池积累趋势"/><BarGraph data={reserve} solo/></Card></>;
}
export function SettingsPage({f,member,open,switchMember,change,workspaces,switchFamily,accept}:{f:Family;member:string;open:Open;switchMember:(id:string)=>void;change:(id:string,role:'管理员'|'成员')=>void;workspaces:Workspace[];switchFamily:(id:string)=>void;accept:(id:string)=>void}){
  const admin=f.members.find(m=>m.id===member)?.role==='管理员';
  return <><PageHead title="家庭设置" detail="管理家庭工作区、成员、分类与账户。"><Primary onClick={()=>open('family')}><Plus size={18}/>创建家庭</Primary></PageHead>
    <section className="family-banner"><IconTile name="home"/><h2>{f.name}</h2></section>
    <div className="settings-layout"><Card><CardHead title="家庭成员"><button className="button primary" onClick={()=>open('invite')} disabled={!admin} title={!admin?'当前原型仅允许管理员邀请':''}><Plus size={16}/>邀请成员</button></CardHead><p className="muted settings-note">原型可切换当前操作成员，以验证不同角色的账单与审批。</p>{f.members.map(m=><div className="settings-member" key={m.id}><Avatar member={m}/><div className="row-main"><strong>{m.name}</strong><small>{m.active?m.role:'邀请待接受'}</small></div>{m.active?<>{admin&&m.id!==member&&<select aria-label={m.name+'角色'} value={m.role} onChange={e=>change(m.id,e.target.value as '管理员'|'成员')}><option>成员</option><option>管理员</option></select>}<button className="button outline" disabled={m.id===member} onClick={()=>switchMember(m.id)}>{m.id===member?'当前成员':'切换'}</button></>:<button className="button outline" onClick={()=>accept(m.id)}>模拟接受邀请</button>}</div>)}</Card>
    <div className="settings-ledger"><Card><CardHead title="账单分类"><TextButton onClick={()=>open('category')}>新增分类</TextButton></CardHead>{f.categories.map(c=><button className="detail-line clickable" key={c.id} onClick={()=>open('category',c.id)}><span className="table-category"><CategoryArtwork name={c.icon}/>{c.name}</span><ChevronRight size={17}/></button>)}</Card><Card><CardHead title="支付账户"><TextButton onClick={()=>open('account')}>新增账户</TextButton></CardHead>{f.accounts.length?f.accounts.map(c=><button className="detail-line clickable" key={c.id} onClick={()=>open('account',c.id)}><span className="table-category"><Icon name="wallet" size={18}/>{c.name}</span><ChevronRight size={17}/></button>):<Empty title="暂无支付账户" detail="添加账户后即可记录账单。"/>}</Card><Card><CardHead title="家庭工作区"/><div className="settings-families">{workspaces.map(({family})=><button key={family.id} onClick={()=>switchFamily(family.id)} className={'family-option '+(family.id===f.id?'selected':'')}><IconTile name="home"/><span><strong>{family.name}</strong><small>{family.demo?'独立演示空间':family.members.filter(m=>m.active).length+' 位有效成员'}</small></span>{family.id===f.id&&<Icon name="check"/>}</button>)}</div></Card></div></div></>;
}
