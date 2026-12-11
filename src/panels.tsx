import {ReceiptDetails} from './receipt-details';
import {newId} from './id';
import {cloneElement,useId,useRef,useState,type ReactElement,type ReactNode,type FormEvent} from 'react';
import {ArrowRight,BedDouble,CarFront,Check,ChevronDown,FileDown,MessageCircle,Plus,Trash2,Utensils,X} from 'lucide-react';
import {actual,approvedAmount,billLabels,budgetRows,categoryName,cents,memberName,money,monthEnd,newFamily,planBills,planHeld,planPayment,pool,removeBill,saveBill,savePlan,setBudget,moveBudget,settleBudget,statusLabels,submitSupplement,supplementPlan,summation,threshold,today,transition,unfinishedSupplement,vote,withdrawSupplement,type Attachment,type Bill,type BillType,type Category,type Budget,type Family,type Plan,type PlanTrip,type Workspace} from './domain';
import {Amount,Avatar,Badge,CategoryArtwork,Drawer,Empty,IconTile,Meta,PlanPhoto,monthLabel,shortDate,type DialogPresentation} from './ui';
import type {ReceiptDefaults} from './receipt-import';
import type {Open,PanelType} from './pages';
import {planDateLabel,PlanCostFields,PlanDateRange,readPlanDetails} from './plan-fields';
import {resizeCover,TripApprovalCover,TripFields,TripHighlights} from './trip-cover';
import {TravelApplicationPreview} from './travel-application-preview';
import {ProposalComposer,TemplatePlanReview} from './template-center';
import type {ProposalDraft} from './template-model';

export type Operate=(action:(f:Family)=>void,message:string,key?:string)=>void;
const get=(d:FormData,k:string)=>String(d.get(k)??'').trim();
const options=(list:{id:string;name:string}[])=>list.map(x=><option value={x.id} key={x.id}>{x.name}</option>);
function Field({label,children,wide=false}:{label:string;children:ReactElement<{id?:string}>;wide?:boolean}){
  const id=useId();
  return <div className={wide?'field wide':'field'}><label htmlFor={id}><span>{label}</span></label>{cloneElement(children,{id})}</div>;
}
function Note({children}:{children:ReactNode}){return <div className="notice">{children}</div>;}
function Danger({children,onClick}:{children:ReactNode;onClick:()=>void}){return <button className="button danger" type="button" onClick={onClick}>{children}</button>;}
function Action({children,onClick,disabled=false}:{children:ReactNode;onClick:()=>void;disabled?:boolean}){return <button className="button primary" type="button" onClick={onClick} disabled={disabled}>{children}</button>;}
function Detail({label,children}:{label:string;children:ReactNode}){return <div className="detail-line"><span>{label}</span><strong>{children}</strong></div>;}
function AttachmentLink({item}:{item?:Attachment}){return item?<a className="attachment" href={item.data} download={item.name}><FileDown size={17}/>{item.name}</a>:null;}
async function attachment(data:FormData,current?:Attachment):Promise<Attachment|undefined>{
  const f=data.get('attachment');
  if(!(f instanceof File)||!f.size)return current;
  if(f.size>512000)throw Error('本地原型支持 500 KB 以内的附件。');
  const encoded=await new Promise<string>((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=no;r.readAsDataURL(f);});
  return {name:f.name,data:encoded};
}
function FormPanel({title,onClose,children,submit,buttons,presentation,kicker,preview=false,aside}:{title:string;kicker?:string;onClose:()=>void;children:ReactNode;submit:(d:FormData,mode:string)=>void|Promise<void>;buttons?:ReactNode;presentation?:DialogPresentation;preview?:boolean;aside?:ReactNode}){
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const submitting=useRef(false);
  async function handle(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(submitting.current||preview)return;
    submitting.current=true;
    setError('');setBusy(true);
    const control=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
    try{await submit(new FormData(e.currentTarget),control?.value??'save');}
    catch(ex){setError(ex instanceof Error?ex.message:'操作失败，请重试。');}
    finally{submitting.current=false;setBusy(false);}
  }
  return <Drawer title={title} kicker={kicker} presentation={presentation} onClose={onClose} footer={<><button className="button outline" onClick={onClose}>取消</button>{buttons??<button form="panel-form" type="submit" className="button primary" disabled={busy}>{busy?'保存中…':'保存'}</button>}</>}>
    <form id="panel-form" className={aside?'panel-form plan-composer':'panel-form'} onSubmit={handle}><div><fieldset disabled={busy||preview}>{children}</fieldset>{error&&<p className="form-error" role="alert">{error}</p>}</div>{aside}</form>
  </Drawer>;
}
const submitButton=(text:string,value:string,primary=true)=><button form="panel-form" type="submit" className={'button '+(primary?'primary':'outline')} value={value}>{text}</button>;
export function BillForm({f,b,member,p,refund,onClose,save,goSettings,shared=false,example,imported}:{f:Family;b?:Bill;member:string;p?:Plan;refund?:boolean;onClose:()=>void;save:(b:Bill)=>void|Promise<void>;goSettings:()=>void;shared?:boolean;example?:Bill;imported?:ReceiptDefaults}){
  const [billId]=useState(()=>b?.id??newId());
  const [type,setType]=useState<BillType|''>(p?refund?'refund':'expense':b?.type??(imported?imported.type??'':'expense'));
  const [details,setDetails]=useState(false);
  const [account,setAccount]=useState(b?.account??example?.account??(imported?imported.account??'':f.accounts[0]?.id??''));
  const [day,setDay]=useState(b?.date.slice(0,10)??example?.date.slice(0,10)??(imported?imported.date?.slice(0,10)??'':today(f)));
  const compact=shared&&!b&&!p&&!imported;
  const detailsOpen=details||!day;
  if(!f.accounts.length)return <Drawer title="快速记账" onClose={onClose}><Empty title="先添加支付账户" detail="记账需要一个明确的收付款账户。"><Action onClick={goSettings}>前往设置</Action></Empty></Drawer>;
  const initialAmount=(b??example??imported)?.amount;
  const amountField=<Field label="金额（元）" wide={compact}><input className={compact?'quick-amount':undefined} name="amount" inputMode="decimal" placeholder="0.00" defaultValue={initialAmount===undefined?undefined:(initialAmount/100).toFixed(2)} required autoFocus={!example}/></Field>;
  const typeField=!p&&<Field label="交易类型" wide={!compact}><select value={type} required onChange={e=>{const next=e.target.value as BillType;setType(next);if(next==='transfer')setDetails(true);}}>{imported&&!type&&<option value="">请选择类型</option>}{Object.entries(billLabels).map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></Field>;
  const categoryField=!p&&['expense','refund'].includes(type)&&<Field label="分类"><select name="category" defaultValue={b?.category??example?.category??imported?.category??''} required><option value="">请选择分类</option>{options(f.categories)}</select></Field>;
  const accountField=<Field label={type==='transfer'?'转出账户':type==='income'?'收款账户':'支付账户'}><select name="account" value={account} onChange={e=>setAccount(e.target.value)} required>{imported&&<option value="">请选择账户</option>}{options(f.accounts)}</select></Field>;
  const dateField=<Field label="日期"><input type="date" name="date" value={day} onChange={e=>setDay(e.target.value)} required/></Field>;
  const timeField=<Field label="时间"><input type="time" name="time" defaultValue={b?.date.slice(11,16)??imported?.date?.slice(11,16)}/></Field>;
  const noteField=<Field label="备注" wide><input name="note" maxLength={100} defaultValue={b?.note??example?.note??imported?.note} placeholder="这笔款项的用途"/></Field>;
  return <FormPanel title={p?(refund?'记录计划退款':'记录计划消费'):b?'编辑账单':imported?'确认账单入账':'快速记账'} presentation={compact?'quick-bill':undefined} preview={Boolean(example)} onClose={onClose} submit={async data=>{
    if(!type)throw Error('请选择交易类型。');
    const day=get(data,'date'),time=get(data,'time');
    const item:Bill={id:billId,receipt:b?.receipt, type,amount:cents(data.get('amount')),date:day+(time?'T'+time:''),category:p?.category??(type==='income'?'income':type==='transfer'?'transfer':get(data,'category')),member:get(data,'member'),account:get(data,'account'),toAccount:type==='transfer'?get(data,'to'):undefined,note:get(data,'note'),attachment:await attachment(data,b?.attachment),refundOf:refund?get(data,'refundOf'):undefined};
    await save(item);
  }}>
    {p&&<Note>{p.name} · {refund?'请选择原支出后填写退款金额。':'剩余批准额度 '+money(planHeld(f,p.id))+'。超出额度需先通过追加审批。'}</Note>}
    {compact?<>{amountField}{typeField}{categoryField}</>:<>{typeField}{amountField}</>}
    {shared?<input type="hidden" name="member" value={member}/>:<Field label="记账成员"><select name="member" defaultValue={b?.member??member} required>{options(f.members.filter(x=>x.active))}</select></Field>}
    {!compact&&<>{dateField}{timeField}{accountField}</>}
    {type==='transfer'&&<Field label="转入账户"><select name="to" defaultValue={b?.toAccount??''} required><option value="">请选择</option>{options(f.accounts)}</select></Field>}
    {!compact&&categoryField}
    {p&&refund&&<Field label="关联原支出" wide><select name="refundOf" required><option value="">请选择支出</option>{planBills(f,p.id).filter(x=>x.type==='expense').map(b=><option value={b.id} key={b.id}>{b.note||p.name} · {money(b.amount)}</option>)}</select></Field>}
    {compact?<div className="quick-details wide"><button type="button" className="quick-details-toggle" aria-expanded={detailsOpen} aria-controls="quick-bill-details" onClick={()=>setDetails(!details)}><span>{(day===today(f)?'今天':day?shortDate(day):'请选择日期')+' · '+f.accounts.find(a=>a.id===account)?.name}</span><span>{detailsOpen?'收起':'日期、账户与备注'}</span></button><div id="quick-bill-details" className="quick-details-fields" hidden={!detailsOpen}>{accountField}{dateField}{timeField}{noteField}</div></div>:noteField}
    {!shared&&<Field label="附件（可选）" wide><input type="file" name="attachment"/></Field>}
    {!p&&!shared&&<Note>家庭日常支出和退款按类别进入月度预算。计划消费请从对应计划记录。</Note>}
  </FormPanel>;
}
type BudgetPanelType='budget'|'transfer'|'settle-budget'|'budget-detail';
export const isBudgetPanel=(type:PanelType):type is BudgetPanelType=>type==='budget'||type==='transfer'||type==='settle-budget'||type==='budget-detail';
export type BudgetAction=({operation:'save';items:Record<string,number>;publish:boolean;newCategories:{id:string;name:string}[]}|{operation:'transfer';from:string;to:string;amount:number}|{operation:'settle'})&{version:number|null};

type BudgetEditorRow={key:string;category:string;amount:string};
const blankBudgetRow=():BudgetEditorRow=>({key:newId(),category:'',amount:''});

function BudgetEditor({f,m,b,version,save,close}:{f:Family;m:string;b?:Budget;version:number|null;save:(action:BudgetAction)=>void|Promise<void>;close:()=>void}){
  const [rows,setRows]=useState<BudgetEditorRow[]>(()=>b&&Object.keys(b.items).length
    ?Object.entries(b.items).map(([category,amount])=>({key:category,category,amount:(amount/100).toFixed(2)}))
    :[blankBudgetRow()]);
  const [created,setCreated]=useState<Category[]>([]);
  const [menu,setMenu]=useState<string>();
  const [adding,setAdding]=useState(false);
  const [name,setName]=useState('');
  const [categoryError,setCategoryError]=useState('');
  const categories=[...f.categories,...created];
  const total=rows.reduce((sum,row)=>{
    try{return sum+(row.category?cents(row.amount||'0',true):0);}
    catch{return sum;}
  },0);

  function update(key:string,change:Partial<BudgetEditorRow>){
    setRows(current=>current.map(row=>row.key===key?{...row,...change}:row));
  }
  function closeMenu(){setMenu(undefined);setAdding(false);setName('');setCategoryError('');}
  function addCategory(key:string){
    const value=name.trim();
    if(!value||value.length>24){setCategoryError('请输入 1 至 24 个字符的分类名称。');return;}
    if(categories.some(category=>category.name.toLowerCase()===value.toLowerCase())){
      setCategoryError('分类名称已存在，请选择已有分类。');return;
    }
    const category={id:newId(),name:value,icon:'tag',tone:'purple'};
    setCreated(current=>[...current,category]);update(key,{category:category.id});
    document.getElementById('budget-category-'+key)?.focus();closeMenu();
  }

  return <FormPanel title={b?'编辑月度预算':'创建月度预算'} kicker={monthLabel(m)} presentation="budget-editor" onClose={close}
    buttons={b?.status==='active'?submitButton('保存调整','adjust'):<>{submitButton('保存草稿','draft',false)}{submitButton('发布预算','publish')}</>}
    submit={async(_,mode)=>{
      if(adding)throw Error('请先完成正在新增的分类。');
      if(rows.some(row=>!row.category&&row.amount.trim()))throw Error('请为已填写额度的预算项选择分类。');
      const items=Object.fromEntries(rows.filter(row=>row.category).map(row=>[row.category,cents(row.amount||'0',true)]));
      const newCategories=created.filter(category=>Object.hasOwn(items,category.id)).map(({id,name})=>({id,name}));
      await save({operation:'save',items,publish:mode==='publish',newCategories,version});close();
    }}>
    <div className="budget-editor-main wide">
      <Note>各分类未用额度将在月末结算后转入家庭预备池。</Note>
      <div className="budget-editor-grid budget-editor-labels" aria-hidden="true"><span>分类</span><span>预算额度（元）</span></div>
      {rows.map((row,index)=>{
        const selected=categories.find(category=>category.id===row.category);
        const expanded=menu===row.key;
        const triggerId='budget-category-'+row.key;
        return <div className="budget-editor-grid budget-edit-row" key={row.key}>
          <div className="budget-category-select" onBlur={event=>{if(expanded&&!event.currentTarget.contains(event.relatedTarget))closeMenu();}} onKeyDown={event=>{
            if(expanded&&event.key==='Escape'){event.preventDefault();event.stopPropagation();document.getElementById(triggerId)?.focus();closeMenu();}
          }}>
            <button className="budget-category-trigger" id={triggerId} type="button" aria-label={'分类 '+(index+1)+(selected?'，'+selected.name:'，选择分类')} aria-expanded={expanded} aria-controls={expanded?triggerId+'-choices':undefined} onClick={()=>{
              if(expanded)closeMenu();else{closeMenu();setMenu(row.key);}
            }}><CategoryArtwork name={selected?.icon}/><span>{selected?.name??'选择分类'}</span><ChevronDown size={16} aria-hidden="true"/></button>
            {expanded&&<div className="budget-category-choices" id={triggerId+'-choices'} role="group" aria-label="可选分类">
              {adding?<div className="budget-new-category">
                <label htmlFor={triggerId+'-new'}>分类名称</label>
                <input id={triggerId+'-new'} value={name} maxLength={24} autoFocus onChange={event=>{setName(event.target.value);setCategoryError('');}} onKeyDown={event=>{
                  if(event.key==='Enter'){event.preventDefault();addCategory(row.key);}
                }}/>
                {categoryError&&<p className="form-error" role="alert">{categoryError}</p>}
                <div className="budget-new-actions"><button type="button" className="button outline" onClick={()=>{setAdding(false);setCategoryError('');}}>返回</button><button type="button" className="button primary" onClick={()=>addCategory(row.key)}>添加</button></div>
              </div>:<>
                <div className="budget-category-options">{categories.map(category=>{
                  const used=rows.some(other=>other.key!==row.key&&other.category===category.id);
                  return <button type="button" className="budget-category-option" disabled={used} key={category.id} onClick={()=>{
                    update(row.key,{category:category.id});document.getElementById(triggerId)?.focus();closeMenu();
                  }}><CategoryArtwork name={category.icon}/><span>{category.name}</span>{used&&<small>已添加</small>}</button>;
                })}</div>
                <button className="budget-add-category" type="button" onClick={()=>{setName('');setAdding(true);}}><Plus size={16}/>新增分类</button>
              </>}
            </div>}
          </div>
          <input aria-label={selected?selected.name+'（元）':'预算额度（元） '+(index+1)} inputMode="decimal" placeholder="0.00" value={row.amount} onChange={event=>update(row.key,{amount:event.target.value})}/>
          <button className="icon-button budget-remove-row" type="button" aria-label={'移除预算项 '+(selected?.name??index+1)} onClick={()=>{
            closeMenu();setRows(current=>current.length===1?[blankBudgetRow()]:current.filter(item=>item.key!==row.key));
          }}><Trash2 size={17}/></button>
        </div>;
      })}
      <button type="button" className="budget-add-row" onClick={()=>{closeMenu();setRows(current=>[...current,blankBudgetRow()]);}}><Plus size={16}/>添加预算项</button>
      <div className="budget-editor-total"><span>本月预算合计</span><strong><Amount n={total}/></strong></div>
    </div>
  </FormPanel>;
}

export function BudgetPanel({f,m,type,id,close,save,onOpenBill,editable=true}:{f:Family;m:string;type:BudgetPanelType;id?:string;onOpenBill:(id:string)=>void;close:()=>void;save:(action:BudgetAction)=>void|Promise<void>;editable?:boolean}){
  const b=f.budgets.find(budget=>budget.month===m);
  const [version]=useState(b?.version??null);
  const [settling,setSettling]=useState(false);
  const [error,setError]=useState('');
  const err=error&&<p className="form-error" role="alert">{error}</p>;
  async function settle(){
    if(settling)return;
    setSettling(true);setError('');
    try{await save({operation:'settle',version});}
    catch(ex){setError(ex instanceof Error?ex.message:'结算失败，请重试。');}
    finally{setSettling(false);}
  }
  if(type==='budget'&&editable)return <BudgetEditor f={f} m={m} b={b} version={version} save={save} close={close}/>;
  if(type==='transfer'&&b&&editable)return <FormPanel title="分类预算调拨" onClose={close} submit={async d=>{
    await save({operation:'transfer',from:get(d,'from'),to:get(d,'to'),amount:cents(d.get('amount')),version});close();
  }}><Note>调拨只改变分类额度，总预算保持不变。</Note><Field label="调出分类"><select name="from">{options(f.categories.filter(c=>c.id in b.items))}</select></Field><Field label="调入分类"><select name="to">{options(f.categories.filter(c=>c.id in b.items))}</select></Field><Field label="调拨金额（元）"><input name="amount" inputMode="decimal" required/></Field></FormPanel>;
  if(type==='settle-budget'&&b){
    const rows=budgetRows(f,b), summary=summation(rows), early=monthEnd(m)>(f.budgetDate??today(f));
    const closed=b.status==='closed';
    const entry=closed?f.ledger.find(item=>item.kind==='MONTHLY_SURPLUS'&&item.ref===m):undefined;
    const before=entry?.beforeT??pool(f).total;
    const transferred=entry?.total??summary.left;
    return <Drawer title={closed?'月度结算详情':'确认月度结算'} kicker={monthLabel(m)} onClose={close} footer={closed?<Action onClick={close}>完成</Action>:b.status==='active'&&editable?<Action disabled={early||settling} onClick={settle}>{settling?'结算中…':'确认结算'}</Action>:undefined}>
      {early&&!closed&&<Note>此月份尚未到期，将于 {monthEnd(m)} 开放结算。</Note>}
      <section className={'settlement-ticket'+(closed?' is-closed':'')} role={closed?'status':undefined}>
        <div className="milestone-heading">
          <div className="settlement-ticket-total"><p>{closed?'本月已转入家庭预备池':'本月可转入家庭预备池'}</p><strong><Amount n={transferred}/></strong></div>
        </div>
        {(!closed||entry)&&<div className="settlement-balances"><Meta label={closed?'转入前总额':'当前总额'} value={<Amount n={before}/>}/><ArrowRight size={18} aria-hidden="true"/><Meta label={closed?'转入后总额':'预计转入后总额'} value={<Amount n={before+transferred}/>}/></div>}
      </section>
      <h3 className="settlement-breakdown-title">分类结余</h3>{rows.map(row=><Detail key={row.id} label={categoryName(f,row.id)}><Amount n={row.left}/>{row.over>0&&<small className="negative"> · 超支 {money(row.over)}</small>}</Detail>)}
      <Note>{closed?'本月分类结余已入账，可在预备池流水中查看。':'确认后将一次性转入各分类未用额度，并保留当月结算记录。'}</Note>{err}
    </Drawer>;
  }
  if(type==='budget-detail'&&b){const row=budgetRows(f,b).find(r=>r.id===id);return <Drawer title={categoryName(f,id??'')} kicker={monthLabel(m)} onClose={close}>{row&&<><Detail label="预算额度"><Amount n={row.limit}/></Detail><Detail label="净支出"><Amount n={row.spent}/></Detail><Detail label="结余"><Amount n={row.left}/></Detail><Detail label="超支"><Amount n={row.over}/></Detail></>}{f.bills.filter(b=>!b.plan&&!b.removed&&b.category===id&&b.date.startsWith(m)).map(b=><button key={b.id} className="detail-line clickable" onClick={()=>onOpenBill(b.id)}><span>{b.note||categoryName(f,b.category)}</span><Amount n={b.amount}/></button>)}</Drawer>;}
  return null;
}

function PlanCostSummary({plan,example=false}:{plan:Plan;example?:boolean}){
  if(!plan.costs?.length)return null;
  if(example)return <section className="invitation-costs"><h3>费用明细</h3><div className="invitation-cost-layout"><div className="invitation-cost-items">
    {plan.costs.map((cost,index)=>{const Icon=[BedDouble,CarFront,Utensils][index];return <div key={cost.name}><span>{Icon&&<Icon size={18} aria-hidden="true"/>}{cost.name}</span><Amount n={cost.amount} compact/></div>;})}
    </div><div className="invitation-cost-total"><span>申请总额</span><strong><Amount n={plan.amount}/></strong></div>
  </div></section>;
  return <section className="info-block plan-cost-summary"><h3>费用明细</h3>{plan.costs.map((cost,index)=><Detail key={index} label={cost.name}><Amount n={cost.amount}/></Detail>)}
    <Detail label="申请金额合计"><Amount n={plan.amount}/></Detail></section>;
}

export type SharedPlanAction =
  | {operation:'save';id:string;name:string;category:string;reason:string;description:string;submit:boolean;trip:PlanTrip|null}&ReturnType<typeof readPlanDetails>
  | {operation:'vote';id:string;yes:boolean}
  | {operation:'trip-cover';id:string;upload:string}
  | {operation:'trip-reaction';id:string;index:number;liked:boolean}
  | {operation:'trip-costs';id:string;previous:{name:string;amount:number}[];costs:{name:string;amount:number}[]}
  | {operation:'trip-comment';id:string;message:string;body:string;photo?:string;replyTo?:string;reference?:import('./domain').TripReference;templateReference?:string}
  | {operation:'trip-comment-react';id:string;message:string;reaction:'like'|'heart'|null}
  | {operation:'template-poll';id:string;component:string;index:number}
  | {operation:'template-start'|'template-complete';id:string}
  | {operation:'template-payment';id:string;bill:Bill}
  | {operation:'template-supplement';id:string;supplement:string;amount:number;reason:string}
  | {operation:'template-supplement-vote';id:string;supplement:string;yes:boolean}
  | {operation:'template-supplement-withdraw';id:string;supplement:string}
  | {operation:'cancel';id:string};

export function SharedPlanPanel({f,member,type,id,onClose,onView,onEdit,save,retryProposal,example=false,initialDate,initialName}:{
  f:Family;member:string;type:'plan'|'plan-detail';id?:string;onClose:()=>void;
  onView:(id:string)=>void;onEdit:(id:string)=>void;save:(action:SharedPlanAction)=>Promise<Family>;example?:boolean;initialDate?:string;initialName?:string;
  retryProposal?:(draft:ProposalDraft)=>Promise<void>;
}){
  const plan=f.plans.find(item=>item.id===id);
  const [key]=useState(()=>id??newId());
  const [trip,setTrip]=useState(plan?.trip);
  const [coverPreview,setCoverPreview]=useState<string>();
  const [name,setName]=useState(plan?.name??initialName??'');
  const [requestTotal,setRequestTotal]=useState(plan?.amount??0);
  const [busy,setBusy]=useState(false);
  const sending=useRef(false);
  const [error,setError]=useState('');
  const [confirmCancel,setConfirmCancel]=useState(false);
  const [receipt,setReceipt]=useState<{choice:boolean}>();
  const [showComment,setShowComment]=useState(false);
  const [comment,setComment]=useState('');
  const [payment,setPayment]=useState<'expense'|'refund'>();
  const [revising,setRevising]=useState(false);
  const current=pool(f);
  if(type==='plan')return <FormPanel title={plan?'编辑家庭计划':'发起家庭计划'} presentation="plan-form" onClose={onClose}
    aside={<aside className="plan-composer-preview" aria-label="申请预览">
      <div className="plan-composer-preview-card">
        {coverPreview&&<img src={coverPreview} alt="" referrerPolicy="no-referrer"/>}
        <div className="plan-composer-preview-body">
          <span className="plan-composer-eyebrow">申请预览</span>
          <strong className="plan-composer-name">{name.trim()||'未命名的家庭计划'}</strong>
          {trip?.destination.trim()&&<p>{trip.destination.trim()}</p>}
          <div className="plan-composer-amount"><span>申请金额</span><strong><Amount n={requestTotal}/></strong></div>
          <div className="plan-composer-balance"><span>当前可申请额度</span><Amount n={current.available}/></div>
          <small>审批通过后才锁定额度</small>
        </div>
      </div>
    </aside>}
    buttons={<>{submitButton('保存草稿','draft',false)}{submitButton('提交审批','submit')}</>}
    submit={async(data,mode)=>{
      if(get(data,'tripUploadPending'))throw Error('封面正在处理，请稍候。');
      await save({operation:'save',id:key,name:get(data,'name'),category:get(data,'category'),...readPlanDetails(data),trip:JSON.parse(get(data,'trip')||'null'),
        reason:get(data,'reason'),description:get(data,'description'),submit:mode==='submit'});
      onView(key);
    }}>
    <div className="fund-effect plan-form-funds plan-composer-inline-funds wide"><IconTile name="pool"/><Meta label="当前可申请额度" value={money(current.available)}/><span>审批通过后才锁定额度</span></div>
    <h3 className="plan-composer-section wide">计划信息</h3>
    <Field label="计划名称" wide><input name="name" maxLength={40} value={name} onChange={event=>setName(event.currentTarget.value)} placeholder="例如 周六去惠州泡温泉" required autoFocus/></Field>
    <Field label="分类"><select name="category" defaultValue={plan?.category} required>{options(f.categories)}</select></Field>
    <PlanDateRange today={f.budgetDate??today(f)} startDate={plan?.date??initialDate} endDate={plan?.endDate}/>
    <TripFields trip={trip} onChange={setTrip} onPreview={setCoverPreview}/>
    <PlanCostFields plan={plan} onTotal={setRequestTotal}/>
    <Field label="申请理由" wide><textarea name="reason" maxLength={250} defaultValue={plan?.reason} placeholder="写下这个计划的目的，方便家人一起决定" required/></Field>
    <Field label="备注（可选）" wide><textarea name="description" maxLength={500} defaultValue={plan?.description}/></Field>
  </FormPanel>;
  if(!plan)return null;
  const author=member===plan.author;
  const ballot=plan.ballot;
  const needed=threshold(ballot.members.length);
  const yesCount=Object.values(ballot.votes).filter(Boolean).length;
  const mayVote=plan.status==='voting'&&!author&&ballot.members.includes(member)&&!Object.hasOwn(ballot.votes,member);
  const approved=plan.status==='approved';
  const isOpenTrip=Boolean(plan.trip&&(plan.status==='voting'||approved));
  const approvalLock=f.ledger.find(item=>item.ref===plan.id&&item.kind==='APPLICATION_LOCK');
  const canEdit=author&&!plan.templateProposal&&['draft','insufficient'].includes(plan.status);
  const canCancel=author&&(['draft','voting','approved','insufficient'].includes(plan.status)||Boolean(plan.templateProposal&&plan.status==='executing'));
  async function act(action:SharedPlanAction){
    if(sending.current)return;
    sending.current=true;setBusy(true);setError('');
    try{
      await save(action);
      if(action.operation==='vote')setReceipt({choice:action.yes});
      setConfirmCancel(false);
    }catch(ex){setError(ex instanceof Error?ex.message:'操作失败，请重试。');}
    finally{sending.current=false;setBusy(false);}
  }
  const footer=confirmCancel?<><button className="button outline" onClick={()=>setConfirmCancel(false)}>返回</button><Danger onClick={()=>void act({operation:'cancel',id:plan.id})}>确认撤回</Danger></>
    :mayVote?<>{example&&<button className="text-button trip-example-comment" type="button" aria-expanded={showComment} onClick={()=>setShowComment(value=>!value)}><MessageCircle size={17}/>添加留言</button>}<button className="button outline vote-no" disabled={busy} onClick={()=>void act({operation:'vote',id:plan.id,yes:false})}>{example?'不同意':'反对'}</button><Action disabled={busy} onClick={()=>void act({operation:'vote',id:plan.id,yes:true})}>{example?'同意':'同意计划'}</Action></>
    :<>{canCancel&&<button className="button outline" disabled={busy} onClick={()=>setConfirmCancel(true)}>撤回计划</button>}{canEdit?<Action onClick={()=>onEdit(plan.id)}>编辑申请</Action>:<Action onClick={onClose}>完成</Action>}</>;
  const authorAvatar=<Avatar member={f.members.find(item=>item.id===plan.author)} size={25}/>;
  if(plan.templateProposal&&revising&&retryProposal)return <ProposalComposer family={f}
    initial={{...plan.templateProposal,id:plan.id,meta:{title:plan.name,reason:plan.reason,category:plan.category}}} allowDraft={false}
    close={()=>setRevising(false)} save={async draft=>{await retryProposal(draft);setReceipt(undefined);setRevising(false);}}/>;
  if(plan.templateProposal&&payment)return <BillForm f={f} member={member} p={plan} refund={payment==='refund'} shared
    onClose={()=>setPayment(undefined)} goSettings={()=>setPayment(undefined)}
    save={async bill=>{await save({operation:'template-payment',id:plan.id,bill});setPayment(undefined);}}/>;
  if(plan.templateProposal)return <TemplatePlanReview plan={{...plan,templateProposal:plan.templateProposal}} family={f} member={member} close={onClose}
    footer={footer} save={save} execution={!confirmCancel&&<div className="tpl-execution">
      {author&&plan.status==='insufficient'&&retryProposal&&<button className="button primary" onClick={()=>setRevising(true)}>调整后重新申请</button>}
      {author&&approved&&<button className="button primary" disabled={busy} onClick={()=>void act({operation:'template-start',id:plan.id})}>开始执行</button>}
      {plan.amount>0&&plan.status==='executing'&&<button className="button outline" disabled={busy} onClick={()=>setPayment('expense')}>记录计划消费</button>}
      {['executing','completed','cancelled'].includes(plan.status)&&planBills(f,plan.id).some(item=>item.type==='expense')&&
        <button className="button outline" disabled={busy} onClick={()=>setPayment('refund')}>记录计划退款</button>}
      {author&&plan.status==='executing'&&<button className="button primary" disabled={busy} onClick={()=>void act({operation:'template-complete',id:plan.id})}>完成结算</button>}
    </div>} notice={<>
      {approved&&<div className="travel-live-status" role="status">家庭计划已通过{plan.amount>0&&<> · 已锁定 <Amount n={planHeld(f,plan.id)}/></>}</div>}
      {receipt&&!approved&&<p role="status">{receipt.choice?'你的同意已记录':'你的反对已记录'}</p>}
      {plan.status==='insufficient'&&<Note>预备池可用额度不足。</Note>}
      {author&&plan.status==='voting'&&<small className="travel-live-status">申请人不可为自己的计划投票。</small>}
      {confirmCancel&&<Note>{approved||plan.status==='executing'?'撤回后将释放尚未使用的锁定额度。':'撤回后，这项计划将结束审批。'}</Note>}
      {error&&<p className="form-error" role="alert">{error}</p>}
    </>}/>;
  if(plan.trip&&!example)return <TravelApplicationPreview close={onClose} shared={{
    plan, members:f.members, member, available:current.available, save, footer, mayVote, canEdit, edit:()=>onEdit(plan.id),
    extra:<>
      <div className="trip-approval-status"><Badge status={plan.status}/>{approved&&<>已锁定 <Amount n={planHeld(f,plan.id)}/></>}</div>
      <p>{plan.reason}</p>{plan.description&&<p>{plan.description}</p>}
      {plan.status!=='draft'&&<><p>已同意 {yesCount} 票 · {ballot.members.length?'需要 '+needed+' 票同意':'暂无其他有效成员'}</p>
        {ballot.members.map(id=><Detail key={id} label={memberName(f,id)}>{Object.hasOwn(ballot.votes,id)?ballot.votes[id]?'同意':'反对':'未投票'}</Detail>)}</>}
      {author&&plan.status==='voting'&&<Note>申请人不可为自己的计划投票。</Note>}
    </>,
    notice:<>{approved?<div className="travel-live-status" role="status"><strong>家庭计划已通过</strong> · 已锁定 <Amount n={planHeld(f,plan.id)}/>{approvalLock&&<> · 通过后可申请 <Amount n={approvalLock.beforeT-approvalLock.beforeL-approvalLock.locked}/></>}</div>:
      receipt&&<p role="status">{receipt.choice?'你的同意已记录':'你的反对已记录'}</p>}
      {author&&plan.status==='voting'&&<small className="travel-live-status">申请人不可为自己的计划投票。</small>}
      {plan.status==='cancelled'&&<small className="travel-live-status">计划已取消</small>}
      {plan.status==='insufficient'&&<Note>预备池可用额度不足，可调整金额后重新提交。</Note>}
      {confirmCancel&&<Note>{approved?'撤回后将释放锁定额度。':'撤回后，这项计划将结束审批。'}</Note>}
      {error&&<p className="form-error" role="alert">{error}</p>}</>,
    replace:author&&isOpenTrip?async file=>{await save({operation:'trip-cover',id:plan.id,upload:await resizeCover(file)});}:undefined
  }}/>;
  return <Drawer title={plan.trip?plan.name:'家庭计划审批'} kicker={plan.trip&&!example?'外出游玩 · '+(mayVote?'待你决定':statusLabels[plan.status]):undefined} presentation={plan.trip?'trip-approval':'approval'} onClose={onClose} footer={footer}>
    {plan.trip&&<>{!example&&<div className="trip-author">{authorAvatar}{memberName(f,plan.author)}</div>}
      <TripApprovalCover plan={plan} signature={example?<>{authorAvatar}{memberName(f,plan.author)} 邀你一起去</>:undefined} replace={author&&isOpenTrip&&!busy?async file=>{
        try{await act({operation:'trip-cover',id:plan.id,upload:await resizeCover(file)});}
        catch(ex){setError(ex instanceof Error?ex.message:'无法读取封面。');}
      }:undefined}/>
      <TripHighlights plan={plan} member={member} react={!author&&isOpenTrip&&ballot.members.includes(member)?(index,liked)=>void act({operation:'trip-reaction',id:plan.id,index,liked}):undefined}/>
    </>}
    {approved?<section className="approval-confirmed" role="status">
      <div className="approval-confirmed-heading"><div><strong>家庭计划已通过</strong>{!plan.trip&&<p>{plan.name}</p>}</div></div>
      <div className="approval-confirmed-votes" aria-label="同意成员">{ballot.members.filter(id=>ballot.votes[id]===true).map(id=><span key={id}><Avatar member={f.members.find(item=>item.id===id)} size={24}/>{memberName(f,id)}</span>)}</div>
      <div className="approval-confirmed-amount"><span>已锁定额度</span><strong><Amount n={planHeld(f,plan.id)}/></strong></div>
      {approvalLock&&<div className="fund-effect"><Meta label="通过前可申请" value={money(approvalLock.beforeT-approvalLock.beforeL)}/><ArrowRight size={18}/><Meta label="通过后可申请" value={money(approvalLock.beforeT-approvalLock.beforeL-approvalLock.locked)}/></div>}
    </section>:<>
      {receipt&&<div className="vote-receipt" role="status"><div><strong>{receipt.choice?'你的同意已记录':'你的反对已记录'}</strong><p>{plan.status==='voting'?`还差 ${needed-yesCount} 票同意。当前未锁定额度。`:'结果：'+statusLabels[plan.status]}</p></div></div>}
      {(!plan.trip||!plan.costs?.length)&&<div className="request-amount"><div><strong>{plan.trip?'申请金额':plan.name}</strong><h3><Amount n={plan.amount}/></h3></div><Badge status={plan.status}/></div>}
    </>}
    {!plan.trip&&<><Detail label="申请人">{memberName(f,plan.author)}</Detail><Detail label="计划日期">{planDateLabel(plan,true)}</Detail></>}<PlanCostSummary plan={plan} example={example}/>
    {example?<>{(showComment||!mayVote)&&comment&&<p>留言：{comment}</p>}{showComment&&mayVote&&<label className="trip-example-note">审批留言<input autoFocus value={comment} maxLength={250} onChange={event=>setComment(event.currentTarget.value)}/></label>}</>:plan.trip?<details className="trip-approval-extra"><summary>申请说明{plan.status!=='draft'?'与成员投票':''}</summary><Detail label="分类">{categoryName(f,plan.category)}</Detail><p>{plan.reason}</p>{plan.description&&<p>{plan.description}</p>}
      {plan.status!=='draft'&&<><p>已同意 {yesCount} 票，{ballot.members.length?'需要 '+needed+' 票同意。':'当前没有其他有效成员。'}</p>{ballot.members.map(id=><Detail key={id} label={memberName(f,id)}>{Object.hasOwn(ballot.votes,id)?ballot.votes[id]?'同意':'反对':'未投票'}</Detail>)}</>}
    </details>:<><Detail label="分类">{categoryName(f,plan.category)}</Detail>
    <div className="info-block"><h3>申请理由</h3><p>{plan.reason}</p>{plan.description&&<p>{plan.description}</p>}</div>
    {plan.status!=='draft'&&<div className="info-block">
      <div className="approval-rule"><IconTile name="check"/><div><h3>其他成员过半同意</h3><p>{ballot.members.length?('已同意 '+yesCount+' 票，需要 '+needed+' 票同意。'):'目前没有其他有效成员，计划不会自动通过。'}</p></div></div>
      {ballot.members.map(id=><div className="detail-line" key={id}><span className="table-category"><Avatar member={f.members.find(item=>item.id===id)} size={26}/>{memberName(f,id)}</span><strong>{Object.hasOwn(ballot.votes,id)?ballot.votes[id]?'同意':'反对':'未投票'}</strong></div>)}
    </div>}</>}
    {author&&plan.status==='voting'&&<Note>申请人不可为自己的计划投票。</Note>}
    {plan.status==='insufficient'&&<Note>同意票已达要求，但预备池可用额度不足。申请人可调整金额后重新提交。</Note>}
    {confirmCancel&&<Note>{approved?'撤回后将释放这项计划的锁定额度。':'撤回后，这项计划将结束审批。'}</Note>}
    {error&&<p className="form-error" role="alert">{error}</p>}
  </Drawer>;
}

type VoteReceipt={choice:boolean;before:number;extra?:string};
type Props={workspace:Workspace;m:string;type:PanelType;id?:string;open:Open;close:()=>void;operate:Operate;create:(ws:Workspace)=>void;goSettings:()=>void;previewReceipt?:VoteReceipt};
export function Panel({workspace,m,type,id,open,close,operate,create,goSettings,previewReceipt}:Props){
  const {family:f,member}=workspace;const bill= f.bills.find(b=>b.id===id);const plan=f.plans.find(p=>p.id===id);
  const [error,setError]=useState('');
  const [approvalPresentation]=useState(type==='plan-detail'&&Boolean(plan&&(plan.status==='voting'||plan.supplements.some(s=>s.status==='voting'))));
  const [recordedVote,setReceipt]=useState<VoteReceipt>();
  const receipt=previewReceipt??recordedVote;
  const run=(fn:(f:Family)=>void,msg:string,after?:()=>void)=>{try{operate(fn,msg);setError('');after?.();}catch(e){setError(e instanceof Error?e.message:'操作失败。');}};
  const err=error&&<p role="alert" className="form-error">{error}</p>;
  if(type==='bill'||(plan&&(type==='plan-expense'||type==='plan-refund')))return <BillForm f={f} b={bill} p={plan} member={member} refund={type==='plan-refund'} onClose={close} goSettings={goSettings} save={item=>{operate(next=>plan?planPayment(next,plan.id,item):saveBill(next,item),'账单已保存',item.id+'-'+newId());if(plan)open('plan-detail',plan.id);else close();}}/>;
  if(type==='bill-detail'&&bill)return <Drawer title="账单详情" onClose={close} footer={bill.plan?<Action onClick={()=>open('plan-detail',bill.plan)}>查看关联计划</Action>:<><Danger onClick={()=>open('delete-bill',bill.id)}>删除账单</Danger><Action onClick={()=>open('bill',bill.id)}>编辑账单</Action></>}>{bill.receipt?<ReceiptDetails f={f} b={bill} actor={member} save={review=>operate(next=>{
    next.reviews=[...(next.reviews??[]).filter(x=>x.merchant!==review.merchant||x.member!==review.member),review];
  },'评价已保存')}/>:<><div className="highlight"><IconTile name={bill.type}/><div><small>{billLabels[bill.type]}</small><h3><Amount n={bill.amount}/></h3></div></div><Detail label="备注">{bill.note||'无备注'}</Detail><Detail label="交易时间">{bill.date.replace('T',' ')}</Detail><Detail label="成员">{memberName(f,bill.member)}</Detail><Detail label="分类">{categoryName(f,bill.category)}</Detail><Detail label="账户">{f.accounts.find(a=>a.id===bill.account)?.name}{bill.toAccount&&' → '+f.accounts.find(a=>a.id===bill.toAccount)?.name}</Detail><AttachmentLink item={bill.attachment}/></>}</Drawer>;
  if(type==='delete-bill'&&bill)return <Drawer title="删除这笔账单？" onClose={close} footer={<><button className="button outline" onClick={()=>open('bill-detail',bill.id)}>返回</button><Danger onClick={()=>run(next=>removeBill(next,bill.id),'账单已删除',close)}>确认删除</Danger></>}><Note>{bill.note||categoryName(f,bill.category)} · {money(bill.amount)}。删除后将更新本月汇总。</Note>{err}</Drawer>;
  if(isBudgetPanel(type))return <BudgetPanel f={f} m={m} type={type} id={id} close={close} onOpenBill={billId=>open('bill-detail',billId)} save={(action)=>{
    if(action.operation==='save')operate(next=>{
      for(const category of action.newCategories){
        if(next.categories.some(item=>item.name.toLowerCase()===category.name.toLowerCase()))throw Error('分类名称已存在，请重新选择。');
        next.categories.push({...category,icon:'tag',tone:'purple'});
      }
      setBudget(next,m,action.items,action.publish);
    },action.publish?'预算已发布':'预算已保存');
    if(action.operation==='transfer')operate(next=>moveBudget(next,m,action.from,action.to,action.amount),'调拨已登记');
    if(action.operation==='settle')operate(next=>settleBudget(next,m,member),'');
  }}/>;
  if(type==='plan')return <FormPanel title={plan?'编辑家庭计划':'发起家庭计划'} presentation="plan-form" onClose={close} buttons={<>{submitButton('保存草稿','draft',false)}{submitButton('提交审批','submit')}</>} submit={async(d,mode)=>{const key=plan?.id??newId();const attach=await attachment(d,plan?.attachment);operate(next=>savePlan(next,{id:key,name:get(d,'name'),category:get(d,'category'),...readPlanDetails(d),author:member,reason:get(d,'reason'),description:get(d,'description'),attachment:attach,image:plan?.image,participants:d.getAll('participants').map(String)},mode==='submit'),mode==='submit'?'申请已提交，等待其他成员投票':'计划草稿已保存');open('plan-detail',key);}}>
    <div className="fund-effect plan-form-funds wide"><IconTile name="pool"/><Meta label="当前可申请额度" value={money(pool(f).available)}/><span>审批通过后才锁定额度</span></div>
    <Field label="计划名称" wide><input name="name" required maxLength={40} defaultValue={plan?.name} placeholder="例如：周末家庭出游" autoFocus/></Field>
    <Field label="计划分类"><select name="category" defaultValue={plan?.category??''} required><option value="">请选择</option>{options(f.categories)}</select></Field>
    <PlanDateRange today={today(f)} startDate={plan?.date} endDate={plan?.endDate}/>
    <PlanCostFields plan={plan}/>
    <Field label="申请理由" wide><textarea name="reason" defaultValue={plan?.reason} required maxLength={240} rows={3}/></Field>
    <Field label="补充说明（可选）" wide><textarea name="description" defaultValue={plan?.description} maxLength={400} rows={2}/></Field>
    <div className="wide participant-group"><span>参与成员（可选）</span>{f.members.filter(x=>x.active).map(x=><label key={x.id}><input type="checkbox" name="participants" value={x.id} defaultChecked={plan?.participants?.includes(x.id)}/>{x.name}</label>)}</div>
    <Note>图片附件也会作为这项计划的封面。</Note><Field label="附件（可选）" wide><input type="file" name="attachment"/></Field></FormPanel>;
  if(type==='supplement'&&plan)return <FormPanel title="追加计划额度" onClose={close} buttons={<>{submitButton('保存草稿','draft',false)}{submitButton('提交追加审批','submit')}</>} submit={(d,mode)=>{operate(next=>supplementPlan(next,plan.id,member,cents(d.get('amount')),get(d,'reason'),mode==='submit'),mode==='submit'?'追加申请已提交':'追加草稿已保存');open('plan-detail',plan.id);}}><Note>{plan.name} · 当前可申请 {money(pool(f).available)}。追加通过后才增加锁定。</Note><Field label="追加金额（元）" wide><input name="amount" inputMode="decimal" required/></Field><Field label="追加理由" wide><textarea name="reason" rows={3} required maxLength={240}/></Field></FormPanel>;
  if(type==='plan-detail'&&plan){
    const isAuthor=member===plan.author, extra=plan.supplements.find(x=>x.status==='voting');
    const ballot=plan.status==='voting'?plan:extra;
    const mayVote=Boolean(ballot&&ballot.ballot.members.includes(member)&&!Object.hasOwn(ballot.ballot.votes,member));
    const yes=ballot?Object.values(ballot.ballot.votes).filter(Boolean).length:0;
    const current=pool(f);
    const approved=approvedAmount(f,plan.id);
    const ops=isAuthor&&['approved','executing'].includes(plan.status);
    function submitVote(yes:boolean){run(next=>vote(next,plan!.id,member,yes,extra?.id),'',()=>setReceipt({choice:yes,before:current.available,extra:extra?.id}));}
    const outcome=receipt?.extra?plan.supplements.find(s=>s.id===receipt.extra):plan;
    const approval=approvalPresentation||Boolean(previewReceipt);
    const finished=outcome?.status==='approved';
    const votesMissing=outcome?threshold(outcome.ballot.members.length)-Object.values(outcome.ballot.votes).filter(Boolean).length:0;
    return <Drawer presentation={approval?'approval':undefined} title={approval?'家庭计划审批':'计划详情'} kicker={approval?'家庭共同决策':f.name} onClose={close} footer={mayVote?<><button className="button outline vote-no" onClick={()=>submitVote(false)}><X size={16}/>反对</button><Action onClick={()=>submitVote(true)}><Check size={17}/>同意计划</Action></>:receipt?<Action onClick={close}>完成</Action>:isAuthor&&plan.status==='approved'?<Action onClick={()=>run(next=>transition(next,plan.id,member,'start'),'计划已开始执行')}>开始执行</Action>:isAuthor&&plan.status==='executing'?<Action onClick={()=>open('settlement',plan.id)}>执行结算</Action>:isAuthor&&['draft','insufficient'].includes(plan.status)?<Action onClick={()=>open('plan',plan.id)}>编辑申请</Action>:undefined}>
      {receipt&&finished?<section className="approval-confirmed" role="status">
        <div className="approval-confirmed-heading milestone-heading"><div><strong>{receipt.extra?'追加申请已通过':'家庭计划已通过'}</strong><p>{plan.name}</p></div></div>
        <div className="approval-confirmed-votes" aria-label="同意成员">{outcome.ballot.members.filter(id=>outcome.ballot.votes[id]===true).map(id=>{
          const voter=f.members.find(member=>member.id===id);
          return <span key={id}><Avatar member={voter} size={24}/>{memberName(f,id)}</span>;
        })}</div>
        <div className="approval-confirmed-amount"><span>已锁定额度</span><strong><Amount n={outcome.amount}/></strong></div>
        <p className="approval-confirmed-next">{receipt.extra?'追加额度可用于这项计划。':memberName(f,plan.author)+'可以开始执行这项计划。'}</p>
        <div className="fund-effect"><Meta label="通过前可申请" value={money(receipt.before)}/><ArrowRight size={18}/><Meta label="当前可申请" value={money(current.available)}/></div>
      </section>:receipt&&<div className="vote-receipt" role="status"><IconTile name="plan"/><div><strong>{receipt.choice?'你的同意已记录':'你的反对已记录'}</strong><p>{outcome?.status==='voting'?`还差 ${votesMissing} 票同意。当前申请未锁定额度。`:outcome?.status==='insufficient'?'已有多数成员同意，可申请额度不足，申请人可调整金额后重新提交。':outcome?statusLabels[outcome.status]+'，预备池没有新增锁定。':''}</p></div></div>}
      {!(receipt&&finished)&&<div className="plan-detail-cover">
        <PlanPhoto plan={plan} banner/>
        <div className="request-amount"><div><strong>{extra?'追加 · ':''}{plan.name}</strong><h3><Amount n={extra?.amount??plan.amount}/></h3></div></div>
      </div>}
      <div className="request-person"><Avatar member={f.members.find(x=>x.id===plan.author)} size={44}/><div><strong>{memberName(f,plan.author)}</strong><small>申请人 · {categoryName(f,plan.category)}</small></div><Badge status={plan.status}/></div>
      {ballot&&<div className="fund-effect"><Meta label="当前可申请" value={money(current.available)}/><ArrowRight size={18}/><Meta label="若通过，可申请" value={current.available>=ballot.amount?money(current.available-ballot.amount):'当前额度不足'}/></div>}
      <div className="info-block"><h3>申请理由</h3><p>{extra?.reason??plan.reason}</p>{plan.description&&<p>{plan.description}</p>}</div>
      <Detail label="执行日期">{planDateLabel(plan,true)}</Detail><PlanCostSummary plan={plan}/>{!!plan.participants?.length&&<Detail label="参与成员">{plan.participants.map(x=>memberName(f,x)).join('、')}</Detail>}<AttachmentLink item={plan.attachment}/>
      {ballot&&<><div className="info-block"><div className="approval-rule"><IconTile name="check"/><div><h3>其他成员过半同意</h3><p>已同意 {yes} 票 · 其他成员 {ballot.ballot.members.length} 人，至少 {threshold(ballot.ballot.members.length)} 票同意。</p></div></div><h3>成员投票</h3>{ballot.ballot.members.map(mid=><div className="detail-line" key={mid}><span className="table-category"><Avatar member={f.members.find(x=>x.id===mid)} size={26}/>{memberName(f,mid)}</span><strong className={ballot.ballot.votes[mid]===true?'positive':''}>{Object.hasOwn(ballot.ballot.votes,mid)?ballot.ballot.votes[mid]?'同意':'反对':'未投票'}</strong></div>)}</div>{(isAuthor||!ballot.ballot.members.length)&&<Note>{isAuthor?'申请人不可投票。':'当前无其他有效家庭成员，不会自动批准。'}</Note>}</>}
      {!ballot&&plan.ballot.members.length>0&&<div className="info-block"><h3>审批历史</h3>{plan.ballot.members.map(mid=><Detail key={mid} label={memberName(f,mid)}>{Object.hasOwn(plan.ballot.votes,mid)?plan.ballot.votes[mid]?'同意':'反对':'未投票'}</Detail>)}</div>}
      {approved>0&&<div className="info-block"><h3>计划账单</h3><Detail label="累计批准">{money(approved)}</Detail><Detail label="实际净支出">{money(actual(f,plan.id))}</Detail><Detail label="剩余锁定">{money(planHeld(f,plan.id))}</Detail>{planBills(f,plan.id).map(b=><button className="detail-line clickable" key={b.id} onClick={()=>open('bill-detail',b.id)}><span>{b.note||billLabels[b.type]}</span><strong>{b.type==='refund'?'+':'−'}{money(b.amount)}</strong></button>)}</div>}
      {plan.supplements.length>0&&<div className="info-block"><h3>追加记录</h3>{plan.supplements.map(s=><div className="detail-line" key={s.id}><span>{money(s.amount)} · {s.reason}</span><span className="button-row"><span>{statusLabels[s.status]}</span>{isAuthor&&!extra&&ops&&s.status==='draft'&&<button className="button outline" onClick={()=>run(next=>submitSupplement(next,plan.id,s.id,member),'追加申请已提交')}>提交</button>}{isAuthor&&['draft','voting'].includes(s.status)&&<button className="button outline" onClick={()=>run(next=>withdrawSupplement(next,plan.id,s.id,member),'追加申请已撤回')}>撤回追加</button>}</span></div>)}</div>}
      <div className="button-row plan-ops">
        {isAuthor&&plan.status==='executing'&&<button className="button outline" onClick={()=>open('plan-expense',plan.id)}><Plus size={16}/>记录消费</button>}
        {isAuthor&&['completed','executing','cancelled'].includes(plan.status)&&planBills(f,plan.id).some(b=>b.type==='expense')&&<button className="button outline" onClick={()=>open('plan-refund',plan.id)}>记录退款</button>}
        {ops&&<button className="button outline" disabled={unfinishedSupplement(plan)} title={unfinishedSupplement(plan)?'先处理未完成的追加':''} onClick={()=>open('supplement',plan.id)}>申请追加</button>}
        {isAuthor&&['voting','approved','executing'].includes(plan.status)&&<Danger onClick={()=>open('cancel-plan',plan.id)}>{plan.status==='voting'?'撤回申请':'取消计划'}</Danger>}
      </div>{f.demo&&ballot&&<details className="demo-controls"><summary>演示操作</summary><button className="button outline" onClick={()=>run(next=>{const p=next.plans.find(p=>p.id===plan.id)!;const x=extra?p.supplements.find(s=>s.id===extra.id)!:p;x.status='expired';},'已模拟审批超时')}>模拟超时</button></details>}{err}
    </Drawer>;
  }
  if(plan&&(type==='settlement'||type==='cancel-plan')){const cancel=type==='cancel-plan';const extra=unfinishedSupplement(plan);return <Drawer title={cancel?'确认取消计划':'确认执行结算'} onClose={close} footer={<><button className="button outline" onClick={()=>open('plan-detail',plan.id)}>返回计划</button><Action disabled={!cancel&&extra} onClick={()=>run(next=>transition(next,plan.id,member,cancel?'cancel':'complete'),cancel?'计划已取消':'结算完成',()=>open('plan-detail',plan.id))}>{cancel?'确认取消':'确认结算'}</Action></>}>
    <div className="highlight"><IconTile name="pool"/><Meta label="即将释放的额度" value={money(planHeld(f,plan.id))}/></div><Detail label="原始批准额度">{money(plan.amount)}</Detail><Detail label="累计追加批准">{money(Math.max(0,approvedAmount(f,plan.id)-plan.amount))}</Detail><Detail label="实际净支出">{money(actual(f,plan.id))}</Detail>{planBills(f,plan.id).map(b=><Detail key={b.id} label={b.note||billLabels[b.type]}>{money(b.amount)}</Detail>)}<Note>{!cancel&&extra?'请先处理未完成的追加申请。':'已记账消费保留，剩余额度释放回可申请余额。'}</Note>{err}</Drawer>;}
  if(type==='family')return <FormPanel title="创建家庭" onClose={close} submit={d=>create(newFamily(get(d,'name'),get(d,'owner')))}><Field label="家庭名称" wide><input name="name" maxLength={30} required autoFocus/></Field><Field label="你的姓名" wide><input name="owner" maxLength={15} required/></Field><Note>新的家庭从空账本开始。现有演示数据保留在独立演示空间中。</Note></FormPanel>;
  if(type==='invite')return <FormPanel title="邀请家庭成员" onClose={close} submit={d=>{operate(next=>{if(next.members.find(x=>x.id===member)?.role!=='管理员')throw Error('当前成员无法创建邀请。');const name=get(d,'name');if(!name||next.members.some(x=>x.name===name))throw Error('请输入不同的成员名称。');next.members.push({id:newId(),name,role:'管理员',active:false});},'邀请已创建');close();}}><Field label="成员称呼" wide><input name="name" maxLength={15} required autoFocus/></Field><Note>这是本地演示邀请。受邀人接受后才纳入后续审批。</Note></FormPanel>;
  if(type==='category'||type==='account'){const category=type==='category', previous=(category?f.categories:f.accounts).find(x=>x.id===id);return <FormPanel title={(previous?'编辑':'新增')+(category?'分类':'账户')} onClose={close} submit={d=>{const name=get(d,'name');operate(next=>{const list=category?next.categories:next.accounts;if(!name||list.some(x=>x.name===name&&x.id!==id))throw Error('名称不能为空或重复。');const item=list.find(x=>x.id===id);if(item)item.name=name;else if(category)next.categories.push({id:newId(),name,icon:get(d,'icon'),tone:'purple'});else next.accounts.push({id:newId(),name});},'已保存');close();}}><Field label={category?'分类名称':'账户名称'} wide><input name="name" defaultValue={previous?.name} maxLength={24} required autoFocus/></Field>{category&&!previous&&<Field label="图标" wide><select name="icon"><option value="wallet">钱包</option><option value="home">家庭</option><option value="shop">购物</option><option value="food">餐饮</option><option value="car">出行</option></select></Field>}</FormPanel>;}
  if(type==='notifications'){const pending=f.plans.filter(p=>[p,...p.supplements].some(x=>x.status==='voting'&&x.ballot.members.includes(member)&&!Object.hasOwn(x.ballot.votes,member)));return <Drawer title="家庭通知" onClose={close}>{pending.length?pending.map(p=><button key={p.id} className="detail-line clickable" onClick={()=>open('plan-detail',p.id)}><span>{p.name}</span><span className="badge">等待你投票</span></button>):<Empty title="暂无待办通知" detail="需要你处理的审批会显示在这里。"/>}</Drawer>;}
  return <Drawer title="详情" onClose={close}><Empty title="找不到这条记录" detail="请返回列表重新打开。"/></Drawer>;
}
