import {useEffect,useState,type ReactNode} from 'react';
import {CalendarDays,ChevronRight,Eye,Heart,Layers,MessageSquare,Plus,Send,Wallet} from 'lucide-react';
import {Amount,Avatar,DetailPane,Drawer} from './ui';
import {Canvas,ModuleIcon,ModuleRenderer,templateStyle} from './template-renderer';
import {TemplateThumbnail,type TemplateRequest} from './template-designer';
import {exampleValues,label,legacyDatePair,listTypes,totalOf,walk,type Proposal,type ProposalDraft,type Release} from './template-model';
import {newId} from './id';
import {actual,cents,planBills,planHeld,pool,statusLabels,threshold,type Family,type Plan} from './domain';
import type {SharedPlanAction} from './panels';
import {resizeCover} from './trip-cover';
import {canvasWidth} from './template-layout';

type CenterData={releases:Release[];drafts:ProposalDraft[]};
export function TemplateCenter({family,request,onSubmit}:{family:Family;request:TemplateRequest;onSubmit:(id:string)=>Promise<void>}){
  const [data,setData]=useState<CenterData>();
  const [error,setError]=useState('');
  const [preview,setPreview]=useState<Release>();
  const [draft,setDraft]=useState<ProposalDraft>();
  const [filter,setFilter]=useState('');
  const [favorites,setFavorites]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const prefix='families/'+family.id+'/';
  useEffect(()=>{
    let active=true;
    Promise.all([request<Release[]>(prefix+'templates'),request<ProposalDraft[]>(prefix+'proposals')]).then(([releases,drafts])=>{
      if(active){setData({releases,drafts});setError('');}
    }).catch(ex=>{if(active)setError(ex.message);});
    return ()=>{active=false;};
  },[prefix,request,attempt]);
  function start(item:Release){
    setDraft({id:newId(),template:item.id,version:item.version,snapshot:item.snapshot,values:{},meta:{title:'',reason:'',category:family.categories[0]?.id??''}});setPreview(undefined);
  }
  async function favorite(item:Release){
    try{
      const releases=await request<Release[]>(prefix+'templates',{operation:'favorite',template:item.id,favorite:!item.favorite});
      setData(old=>old?{...old,releases}:old);setError('');
    }catch(ex){setError(ex instanceof Error?ex.message:'收藏失败。');}
  }
  async function save(next:ProposalDraft,submit:boolean){
    const result=await request<{id:string;submitted:boolean}>(prefix+'proposals',{id:next.id,template:next.template,version:next.version,values:next.values,meta:next.meta,submit});
    if(result.submitted){await onSubmit(result.id);setDraft(undefined);}
    else{setData(old=>old?{...old,drafts:[next,...old.drafts.filter(item=>item.id!==next.id)]}:old);setDraft(undefined);}
  }
  const releases=data?.releases.filter(item=>(!favorites||item.favorite)&&[item.snapshot.name,item.snapshot.category].join(' ').includes(filter.trim()))??[];
  return <section className="tpl-platform tpl-management">
    <header className="tpl-page-head"><div><h1>审批模板</h1><p>从一个主题开始，把想和家人商量的事做成提案。</p></div></header>
    <div className="tpl-management-tools"><div className="tpl-tabs"><button type="button" aria-pressed={!favorites} onClick={()=>setFavorites(false)}>全部模板</button><button type="button" aria-pressed={favorites} onClick={()=>setFavorites(true)}>我的收藏</button></div>
      <input value={filter} onChange={event=>setFilter(event.currentTarget.value)} aria-label="筛选可用模板" placeholder="搜索名称或分类"/></div>
    {error&&<p role="alert" className="form-error">{error} <button type="button" className="text-button" onClick={()=>setAttempt(value=>value+1)}>重试</button></p>}
    {!data&&!error&&<p role="status">正在读取可用模板…</p>}
    <div className="tpl-record-grid">{releases.map(item=><article key={item.id}><TemplateThumbnail schema={item.snapshot}/><div className="tpl-record-body">
      <div className="tpl-record-title"><h2>{item.snapshot.name}</h2><button className="icon-button" type="button" aria-label={(item.favorite?'取消收藏 ':'收藏 ')+item.snapshot.name} aria-pressed={item.favorite} onClick={()=>void favorite(item)}><Heart size={18} fill={item.favorite?'currentColor':'none'}/></button></div>
      <p>{item.snapshot.description||item.snapshot.category}</p><small>{item.snapshot.category} · v{item.version}</small>
      <footer><button type="button" className="button outline" onClick={()=>setPreview(item)}><Eye size={17}/>预览</button><button type="button" className="button primary" onClick={()=>start(item)}>使用模板</button></footer>
    </div></article>)}</div>
    {data&&!releases.length&&!error&&<div className="tpl-empty">{favorites?'还没有收藏的模板。':'这个家庭暂无可用模板。'}</div>}
    {Boolean(data?.drafts.length)&&<section className="tpl-drafts"><h2>我的提案草稿</h2>{data?.drafts.map(item=><button className="button outline" type="button" key={item.id} onClick={()=>setDraft(item)}>{item.meta.title||item.snapshot.name} <ChevronRight size={16}/></button>)}</section>}
    {preview&&<Drawer title={preview.snapshot.name} titleIcon={<Layers size={21}/>} onClose={()=>setPreview(undefined)} presentation="theme-travel" contentWidth={preview.snapshot.canvasWidth??canvasWidth}
      footer={<button className="button primary" onClick={()=>start(preview)}>用此模板创建</button>}>
      <div className="tpl-sample-note">示例内容 · 创建后填写你的实际安排</div>
      <Canvas schema={preview.snapshot} values={exampleValues(preview.snapshot)} members={family.members}/>
    </Drawer>}
    {draft&&<ProposalComposer key={draft.id} initial={draft} family={family} close={()=>setDraft(undefined)} save={save}/>}
  </section>;
}

export function ProposalComposer({initial,family,close,save,allowDraft=true}:{initial:ProposalDraft;family:Family;close:()=>void;save:(next:ProposalDraft,submit:boolean)=>Promise<void>;allowDraft?:boolean}){
  const [data,setData]=useState(initial);
  const [preview,setPreview]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const snapshot=data.snapshot;
  const total=totalOf(snapshot,data.values);
  async function persist(submit:boolean){
    setBusy(true);setError('');
    try{await save(data,submit);}catch(ex){setError(ex instanceof Error?ex.message:'保存失败，请重试。');}
    finally{setBusy(false);}
  }
  function showPreview(){
    const pair=legacyDatePair(snapshot);
    const read=(id:string)=>pair&&(id===pair.legacy||id===pair.primary)?data.values[pair.primary]??data.values[pair.legacy]:data.values[id];
    const missing=walk(snapshot.components).find(item=>item.config.required&&(
      read(item.id)===undefined||read(item.id)===''||
      Array.isArray(read(item.id))&&(read(item.id) as unknown[]).length===0));
    if(missing){setError('请填写「'+label(missing)+'」。');return;}
    setError('');setPreview(true);
  }
  return <Drawer title={preview?'预览家庭提案':'填写家庭提案'} titleIcon={<CalendarDays size={21}/>} onClose={()=>{if(!busy)close();}} presentation="theme-travel" contentWidth={snapshot.canvasWidth??canvasWidth}
    footer={<div className="tpl-proposal-footer"><span><Wallet size={19}/>{snapshot.budgetMode==='none'?'无需预算':<>申请总额 <strong><Amount n={total}/></strong></>}</span>
      <button className="button outline" disabled={busy} onClick={()=>preview?setPreview(false):allowDraft?void persist(false):close()}>{preview?'返回填写':allowDraft?'保存草稿':'返回详情'}</button>
      <button className="button primary" disabled={busy} type="submit" form="template-proposal-form">{busy?'正在保存…':preview?'发起审批':'预览提案'}</button></div>}>
    <form id="template-proposal-form" className="tpl-proposal" onSubmit={event=>{event.preventDefault();if(preview)void persist(true);else showPreview();}}>
      {preview?<div className="tpl-proposal-summary"><strong>{data.meta.title}</strong><p>{data.meta.reason}</p></div>:<div className="tpl-proposal-fields">
        <label>提案名称<input required maxLength={40} placeholder="给这次家庭计划起个名字" value={data.meta.title} onChange={event=>setData({...data,meta:{...data.meta,title:event.currentTarget.value}})}/></label>
        <label>账本分类<select required value={data.meta.category} onChange={event=>setData({...data,meta:{...data.meta,category:event.currentTarget.value}})}>{family.categories.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>申请理由<textarea required maxLength={250} value={data.meta.reason} onChange={event=>setData({...data,meta:{...data.meta,reason:event.currentTarget.value}})}/></label>
      </div>}
      <Canvas schema={snapshot} values={data.values} members={family.members} familyName={family.name} mode={preview?'display':'input'} onChange={(id,value)=>setData(old=>({...old,values:{...old.values,[id]:value}}))}/>
      {error&&<p className="form-error tpl-proposal-error" role="alert">{error}</p>}
      {preview&&<p className="tpl-sample-note">当前可申请额度 <Amount n={pool(family).available}/> · 审批通过后锁定额度</p>}
    </form>
  </Drawer>;
}

export function TemplatePlanReview({plan,family,member,close,footer,notice,execution,save}:{plan:Plan&{templateProposal:Proposal};family:Family;member:string;close:()=>void;footer:ReactNode;notice:ReactNode;execution?:ReactNode;save:(action:SharedPlanAction)=>Promise<Family>}){
  const {snapshot,values,version}=plan.templateProposal;
  const [detail,setDetail]=useState<string>();
  const [draft,setDraft]=useState('');
  const [reply,setReply]=useState<string>();
  const [photo,setPhoto]=useState<string>();
  const [reference,setReference]=useState('');
  const [supplementId,setSupplementId]=useState(newId);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const comments=plan.tripComments??[];
  const nodes=walk(snapshot.components);
  const current=nodes.find(item=>item.id===detail);
  const discussions=detail==='discussion';
  const supplement=detail==='supplement';
  const waiting=plan.supplements.find(item=>item.status==='voting');
  const canSupplement=snapshot.budgetMode!=='none'&&plan.author===member&&['executing','approved'].includes(plan.status);
  const name=(id:string)=>family.members.find(person=>person.id===id)?.name??'家庭成员';
  const available=pool(family).available;
  async function act(action:SharedPlanAction,after?:()=>void){
    if(busy)return;
    setBusy(true);setError('');
    try{await save(action);after?.();}catch(ex){setError(ex instanceof Error?ex.message:'操作失败。');}
    finally{setBusy(false);}
  }
  const closeDetail=()=>{setError('');setDetail(undefined);};
  const discussionFooter=<form className="travel-compose" onSubmit={event=>{
    event.preventDefault();if(!draft.trim()&&!photo&&!reference)return;
    void act({id:plan.id,operation:'trip-comment',message:newId(),body:draft,replyTo:reply,photo,templateReference:reference||undefined},()=>{
      setDraft('');setReply(undefined);setPhoto(undefined);setReference('');
    });
  }}>
    {reply&&<button type="button" className="text-button" onClick={()=>setReply(undefined)}>取消回复</button>}
    <textarea aria-label="家庭讨论留言" value={draft} maxLength={500} placeholder="和家人一起讨论…" onChange={event=>setDraft(event.currentTarget.value)}/>
    <div><select className="travel-reference" aria-label="引用提案模块" disabled={busy} value={reference} onChange={event=>setReference(event.currentTarget.value)}>
      <option value="">引用内容</option>{nodes.filter(item=>listTypes.includes(item.type)||item.type==='route-map').map(item=><option key={item.id} value={item.id}>{label(item)}</option>)}</select>
      <select className="travel-reference travel-mention" aria-label="提及成员" disabled={busy} value="" onChange={event=>{const id=event.currentTarget.value;if(id)setDraft(value=>(value+' @'+name(id)+' ').slice(0,500));}}>
        <option value="">＠</option>{family.members.filter(person=>person.active).map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select>
      <label className="tpl-upload-inline">{photo?'已选图片':'添加图片'}<input type="file" accept="image/*" disabled={busy} onChange={async event=>{
      const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(!file)return;
      setBusy(true);try{setPhoto(await resizeCover(file,true));}catch(ex){setError(ex instanceof Error?ex.message:'图片处理失败。');}finally{setBusy(false);}
    }}/></label><button type="submit" aria-label="发送讨论" className="button primary" disabled={busy||(!draft.trim()&&!photo&&!reference)}><Send size={17}/></button></div>
  </form>;
  return <Drawer title="家庭提案审批" titleIcon={<CalendarDays size={21}/>} presentation="theme-travel" onClose={close} onCloseDetail={closeDetail} contentWidth={snapshot.canvasWidth??canvasWidth}
    footer={<div className="tpl-proposal-footer"><span><Wallet size={19}/>{snapshot.budgetMode==='none'?'无需预算':<>申请总额 <strong><Amount n={plan.amount}/></strong></>}</span>{footer}</div>}
    detail={detail&&<DetailPane title={discussions?'家庭讨论':supplement?'追加审批':current?label(current):'审批记录'} icon={discussions?<MessageSquare size={22}/>:current?<ModuleIcon type={current.type}/>:<Layers size={21}/>}
      onClose={closeDetail} footer={discussions?discussionFooter:undefined}>
      {current&&<div className="tpl-platform" style={templateStyle(snapshot)}><ModuleRenderer node={current} values={values} members={family.members} mode="display" full/></div>}
      {discussions&&(comments.length?<ul className="travel-message-list">{comments.map(item=>{
        const target=nodes.find(node=>node.id===item.templateReference);
        return <li key={item.id}>
        <Avatar member={family.members.find(person=>person.id===item.author)} size={36}/><div><strong>{name(item.author)}</strong> <time>{new Date(item.at).toLocaleString('zh-CN')}</time>
          {item.replyTo&&<small> · 回复 {name(comments.find(entry=>entry.id===item.replyTo)?.author??'')}</small>}{item.body&&<p>{item.body}</p>}
          {item.photo&&<img className="travel-message-photo" src={item.photo} alt="讨论图片"/>}
          {target&&<button type="button" className="travel-message-reference" onClick={()=>setDetail(target.id)}>{label(target)} <ChevronRight size={14}/></button>}
          <div className="application-message-actions"><button type="button" aria-pressed={item.reactions?.[member]==='like'} disabled={busy}
            onClick={()=>void act({id:plan.id,operation:'trip-comment-react',message:item.id,reaction:item.reactions?.[member]==='like'?null:'like'})}>赞 {Object.values(item.reactions??{}).filter(reaction=>reaction==='like').length}</button>
            <button type="button" onClick={()=>setReply(item.id)}>回复</button></div></div></li>;
      })}</ul>:<div className="tpl-empty">和家人聊聊这份提案吧。</div>)}
      {detail==='approval'&&<><p>申请人：{name(plan.author)}</p><p>当前可申请额度 <Amount n={available}/></p><p>{plan.reason}</p>{plan.ballot.members.map(id=><div className="detail-line" key={id}><span>{name(id)}</span><strong>{Object.hasOwn(plan.ballot.votes,id)?plan.ballot.votes[id]?'同意':'反对':'尚未投票'}</strong></div>)}</>}
      {supplement&&<>
        {plan.supplements.map(item=><div className="tpl-module tpl-supplement" key={item.id}>
          <h3><Amount n={item.amount}/> · {statusLabels[item.status]}</h3><p>{item.reason}</p>
          {item.status==='voting'&&<>
            <p>同意 {Object.values(item.ballot.votes).filter(Boolean).length} / {threshold(item.ballot.members.length)} 票</p>
            {member===plan.author?<button className="button outline" type="button" disabled={busy} onClick={()=>void act({operation:'template-supplement-withdraw',id:plan.id,supplement:item.id})}>撤回追加</button>:
              item.ballot.members.includes(member)&&!Object.hasOwn(item.ballot.votes,member)&&<div className="button-row">
                <button className="button outline" type="button" disabled={busy} onClick={()=>void act({operation:'template-supplement-vote',id:plan.id,supplement:item.id,yes:false})}>反对追加</button>
                <button className="button primary" type="button" disabled={busy} onClick={()=>void act({operation:'template-supplement-vote',id:plan.id,supplement:item.id,yes:true})}>同意追加</button></div>}
          </>}
        </div>)}
        {canSupplement&&!waiting&&<form className="tpl-inspector-fields" key={supplementId} onSubmit={event=>{
          event.preventDefault();
          const data=new FormData(event.currentTarget);
          try{void act({operation:'template-supplement',id:plan.id,supplement:supplementId,amount:cents(data.get('amount')),reason:String(data.get('reason')??'')},()=>setSupplementId(newId()));}
          catch(ex){setError(ex instanceof Error?ex.message:'请输入有效金额。');}
        }}>
          <label>追加金额（元）<input name="amount" inputMode="decimal" required placeholder="0.00"/></label>
          <label>追加理由<textarea name="reason" maxLength={250} required/></label>
          <button className="button primary" type="submit" disabled={busy}>提交追加审批</button>
        </form>}
      </>}
      {error&&<p className="form-error" role="alert">{error}</p>}
    </DetailPane>}>
    <header className="tpl-proposal-summary"><strong>{plan.name}</strong><small>{snapshot.name} · v{version} · {statusLabels[plan.status]}</small></header>
    <Canvas schema={snapshot} values={values} members={family.members} onDetail={setDetail} member={member} polls={plan.templatePolls}
      onVote={['approved','voting'].includes(plan.status)?(component,index)=>void act({id:plan.id,operation:'template-poll',component,index}):undefined}/>
    <button className="travel-discussion-summary" type="button" onClick={()=>setDetail('discussion')}><MessageSquare size={21}/><span><strong>家庭讨论 · {comments.length} 条留言</strong><small>{comments.at(-1)?.body||'和家人一起聊聊这份提案'}</small></span><ChevronRight size={17}/></button>
    <button className="text-button travel-approval-link" type="button" onClick={()=>setDetail('approval')}>审批记录与预算影响 <ChevronRight size={15}/></button>
    {(canSupplement||plan.supplements.length>0)&&<button className="text-button travel-approval-link" type="button" onClick={()=>setDetail('supplement')}>
      {waiting?'查看追加审批':canSupplement?'追加额度':'追加记录'} <ChevronRight size={15}/></button>}
    {['executing','completed','cancelled'].includes(plan.status)&&<p className="tpl-sample-note">实际净支出 <Amount n={actual(family,plan.id)}/> · 剩余锁定 <Amount n={planHeld(family,plan.id)}/></p>}
    {planBills(family,plan.id).map(item=><div className="detail-line" key={item.id}><span>{item.type==='refund'?'退款':'消费'} · {item.note||plan.name}</span><Amount n={item.amount}/></div>)}
    {execution}
    {!detail&&error&&<p className="form-error" role="alert">{error}</p>}{notice}
  </Drawer>;
}

