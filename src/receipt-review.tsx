import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Check,Minus,Plus,Trash2,ShoppingBag,ZoomIn,ZoomOut} from 'lucide-react';
import {cents,money,memberName,type Family,type ReceiptItem,type BillReceipt} from './domain';
import {receiptAttachment} from './receipt-image';
import type {Draft,ReceiptImportContext,Receipt} from './receipt-import';
import meituan from './receipt-assets/merchant-platforms/meituan.webp';

export function MerchantIcon({receipt:r}:{receipt:BillReceipt}){
  const src=r.merchantIcon||(r.platform.includes('美团')?meituan:r.platformIcon);
  return src?<img className="rc-logo" src={src} alt=""/>:<span className="rc-logo">{r.merchant.slice(0,1)}</span>;
}
export function lineAmount(item:ReceiptItem) {
  return item.subtotal??(item.unit===null?null:Math.round(item.unit*(Number(item.qty)||1)));
}
export function ReceiptReview({family,context,draft,close,retry,done,children,nextReady}:{
  family:Family;context:ReceiptImportContext;draft:Draft;close:()=>void;retry:()=>void;done:()=>void;children:ReactNode;nextReady?:()=>void
}){
  const ref=useRef<HTMLDialogElement>(null);
  const [zoom,setZoom]=useState(1);
  const [slow,setSlow]=useState(false);
  useEffect(()=>{
    setSlow(false);
    if(draft.state!=='working')return;
    const timer=setTimeout(()=>setSlow(true),3500);
    return()=>clearTimeout(timer);
  },[draft.state]);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{const node=ref.current!;node.showModal();return()=>node.close();},[]);
  const scan=draft.state==='working'||draft.state==='waiting';
  function dismiss(){if(!busy)close();}
  return <dialog ref={ref} aria-label="截图记账" className={'rc-dialog'+(scan?' scanning':' ready')}
    onCancel={e=>{e.preventDefault();dismiss();}} onClick={e=>{if(e.target===e.currentTarget)dismiss();}}>
    <section className="rc-source" aria-label={scan?'正在识别截图':'原始截图'} aria-busy={scan}>
      <div className="rc-viewport"><img src={draft.url} alt="上传的账单原图" style={{width:zoom*100+'%',height:zoom*100+'%'}}/></div>
      <i/><i/><i/><i/>
      {scan?<div className="rc-beam" role="status" aria-label="正在识别"/>:<div className="rc-zoom">
        <button aria-label="缩小原图" onClick={()=>setZoom(Math.max(1,zoom-.5))}><ZoomOut size={17}/></button>
        <button aria-label="放大原图" onClick={()=>setZoom(Math.min(4,zoom+.5))}><ZoomIn size={17}/></button>
      </div>}
    </section>
    {scan&&(slow||nextReady)&&<button type="button" className="rc-background" onClick={nextReady??dismiss}>{nextReady?'先核对已识别的账单':'后台识别，返回账本'}</button>}
    {!scan&&<section className="rc-sheet">
      <header><span><Check size={15}/> 识别账单</span><fieldset disabled={busy}>{children}</fieldset></header>
      {draft.receipt?<Invoice {...{family,context,draft,done,busy,setBusy}} receipt={draft.receipt} close={dismiss}/>:
        <div className="rc-failure"><p role="alert">{draft.error}</p><button className="button primary" onClick={retry}>重新识别</button> <button className="button outline" onClick={dismiss}>返回账本</button></div>}
    </section>}
  </dialog>;
}

function Invoice({receipt:r,family:f,context,draft,done,close,busy,setBusy}:{
  receipt:Receipt;family:Family;context:ReceiptImportContext;draft:Draft;done:()=>void;close:()=>void;busy:boolean;setBusy:(b:boolean)=>void
}){
  const [error,setError]=useState('');
  const [editing,setEditing]=useState(false);
  const [,render]=useState(0);
  const refresh=()=>render(n=>n+1);
  const day=r.date.match(/^\d{4}-\d\d-\d\d/)?.[0]||new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  const category=f.categories.find(c=>c.name===r.category)?.id;
  const account=f.accounts.find(c=>c.name===r.payment)?.id??f.accounts[0]?.id;
  const fields=draft.fields??={};
  const [income,setIncome]=useState((fields.direction??r.direction)==='收入');
  const [paid,setPaid]=useState(fields.paid??(r.paid===null?'':(r.paid/100).toFixed(2)));
  function step(item:ReceiptItem,delta:number){
    const old=Number(item.qty)||1,qty=Math.max(1,old+delta);
    if(item.subtotal!==null)item.subtotal=Math.round(item.subtotal*qty/old);
    item.qty=String(qty);refresh();
  }
  async function submit(form:HTMLFormElement){
    if(busy)return;
    setError('');
    const data=new FormData(form);
    const get=(key:string)=>String(data.get(key)??'').trim();
    try{
      const merchant=get('merchant'),amount=cents(paid);
      const items=r.items.map((item,i)=>{
        const name=get('product'+i),subtotal=get('cost'+i);
        if(!name)throw Error('请填写商品名称。');
        return {...item,name,subtotal:subtotal?cents(subtotal,true):null};
      });
      const receipt:BillReceipt={merchant,platform:r.platform,branch:r.branch,items,merchantIcon:r.merchantIcon,platformIcon:r.platformIcon,payment:get('payment'),discount:r.discount};
      if(!merchant)throw Error('请填写商家名称。');
      const id=draft.id;
      setBusy(true);
      const key=[f.id,context.shared?context.member:'local',id].join('/');
      const stored=await receiptAttachment('readwrite',key,draft.file).then(()=>true,()=>false);
      try{
        await context.save({id,receipt,amount,date:get('date')+(get('time')?'T'+get('time'):''),account:get('account'),category:income?'income':get('category'),
          type:income?'income':'expense',member:context.member,note:get('note')||merchant.slice(0,100)});
      } catch(e){if(stored)await receiptAttachment('readwrite',key).catch(()=>{});throw e;}
      done();
    }catch(e){setError(e instanceof Error?e.message:'保存失败，请重试。');setBusy(false);}
  }
  return <form onChange={e=>{
    const field=e.target as HTMLInputElement;
    if(field.name)fields[field.name]=field.value;
  }} onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}>
    <fieldset disabled={busy} className="rc-scroll">
      <div className="rc-merchant"><MerchantIcon receipt={{...r,merchant:r.merchant||r.platform}}/>
        <div><input name="merchant" required aria-label="商家" maxLength={120} defaultValue={fields.merchant??(r.merchant||r.platform)} placeholder="填写商家名称"/>
        <div className="rc-meta">
          {income?<span>收入</span>:<select name="category" required aria-label="支出分类" defaultValue={fields.category??category??''}><option value="">选类别</option>{f.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
          <span>{memberName(f,context.member)}</span>
          <input type="date" aria-label="交易日期" name="date" required defaultValue={fields.date??day}/>
        </div></div>
      </div>
      <div className="rc-fields">
        <select aria-label="支付方式" name="payment" defaultValue={fields.payment??r.payment}><option value="">支付方式未记录</option>{Array.from(new Set([r.payment,'微信支付','支付宝','中国银行','招商银行','现金','其他'])).filter(Boolean).map(x=><option key={x}>{x}</option>)}</select>
        <select aria-label="记账账户" name="account" required defaultValue={fields.account??account}>{f.accounts.map(a=><option value={a.id} key={a.id}>{a.name}</option>)}</select>
      </div>
      {!f.accounts.length&&<button type="button" className="button outline" onClick={context.settings}>先去设置添加账户</button>}
      <div hidden={!editing} className="rc-extra">
        <select name="direction" aria-label="收支方向" value={income?'收入':'支出'} onChange={e=>setIncome(e.target.value==='收入')}><option>支出</option><option>收入</option></select>
        <input type="time" name="time" aria-label="交易时间" defaultValue={fields.time??r.date.slice(11,16)}/>
        <input name="note" aria-label="备注" maxLength={100} placeholder="添加备注" defaultValue={fields.note??r.note.slice(0,100)}/>
      </div>
      <h4>商品明细 <small>共 {r.items.length} 项</small></h4>
      {r.items.map((item,i)=>{
        const price=lineAmount(item);
        return <div className="rc-line" key={i}>
          {item.image?<img src={item.image} alt=""/>:<ShoppingBag size={20}/>}
          <input name={'product'+i} required aria-label={'商品名称'+(i+1)} title={item.name} maxLength={200} placeholder="商品名称" value={item.name} onChange={e=>{item.name=e.target.value;refresh();}}/>
          <div className="rc-step"><button type="button" aria-label="减少数量" disabled={Number(item.qty||1)<=1} onClick={()=>step(item,-1)}><Minus size={13}/></button>{item.qty||1}<button type="button" aria-label="增加数量" onClick={()=>step(item,1)}><Plus size={13}/></button></div>
          <label key={String(price)}>{price!==null?'¥':''}<input aria-label={'商品小计'+(i+1)} name={'cost'+i} inputMode="decimal" placeholder="待核对" defaultValue={price===null?'':(price/100).toFixed(2)}
            onBlur={e=>{try{item.subtotal=e.target.value?cents(e.target.value,true):null;item.unit=null;}catch{ /* 提交时显示金额错误 */ }}}/></label>
          <button type="button" aria-label={'删除'+item.name} onClick={()=>{r.items.splice(i,1);refresh();}}><Trash2 size={14}/></button>
        </div>;
      })}
      <button type="button" className="rc-add" onClick={()=>{r.items.push({name:'',qty:'1',unit:null,subtotal:null});refresh();}}>＋ 添加商品</button>
      <div className="rc-total"><strong>{income?'实际收入':'实付金额'}</strong><label>¥<input name="paid" aria-label="实际金额" required inputMode="decimal" placeholder="待核对" value={paid} onChange={e=>{r.estimated=false;setPaid(e.target.value);}}/></label></div>
      {r.estimated&&<small>已按订单合计预填，请核对实付金额。</small>}
    </fieldset>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <footer><button type="button" disabled={busy} onClick={close}>取消</button><button type="button" disabled={busy} className="button outline" onClick={()=>setEditing(!editing)}>{editing?'收起编辑':'修改账单'}</button><button className="button primary" disabled={busy||!f.accounts.length}><Check size={16}/>{busy?'保存中':'确认入账'}</button></footer>
  </form>;
}
