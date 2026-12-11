import {useEffect,useRef,useState} from 'react';
import {ChevronDown,ArrowUpRight,MessageCircle,Star,CreditCard,CalendarDays,UserRound,Tag} from 'lucide-react';
import {categoryName,memberName,money,type Family,type Bill,type MerchantReview} from './domain';
import type {ReceiptImportContext} from './receipt-import';
import {receiptAttachment} from './receipt-image';
import {lineAmount,MerchantIcon} from './receipt-review';
import alipay from './receipt-assets/payment-methods/alipay.webp';
import wechat from './receipt-assets/payment-methods/wechat.webp';
import boc from './receipt-assets/payment-methods/boc.webp';
import cmb from './receipt-assets/payment-methods/cmb.webp';

const paymentIcons=new Map([['支付宝',alipay],['微信支付',wechat],['中国银行',boc],['招商银行',cmb]]);
function reviewsFor(f:Family,b:Bill){return (f.reviews??[]).filter(x=>x.merchant===b.receipt?.merchant);}
const stars=[1,2,3,4,5];

export function ReceiptRow({f,b,onClick,highlight,context}:{context?:ReceiptImportContext;f:Family;b:Bill;onClick:()=>void;highlight:boolean}){
  const r=b.receipt!,reviews=reviewsFor(f,b);
  const rating=reviews.length?Math.round(reviews.reduce((sum,x)=>sum+x.stars,0)/reviews.length):0;
  const payment=paymentIcons.get(r.payment);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const editable=context&&(!context.shared||context.member===b.member);
  async function change(next:Bill){
    setError('');setBusy(true);
    try{await context?.update(next);}catch(e){setError(e instanceof Error?e.message:'更新失败');}finally{setBusy(false);}
  }
  function picker(label:string,value:string,options:{id:string;name:string}[],select:(v:string)=>void){
    return <><ChevronDown size={15}/><select aria-label={label} value={value} disabled={busy} onChange={e=>select(e.target.value)}>
      {options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
    </select></>;
  }
  return <div className={'bill-row rc-row'+(highlight?' just-saved':'')} onClick={e=>{if(!(e.target as HTMLElement).closest('select'))onClick();}}>
    <span className="rc-brand"><MerchantIcon receipt={r}/><span><button className="rc-name" title={r.merchant} aria-label={r.merchant+'账单详情'}>{r.merchant}</button>
      <span className="rc-rating" aria-label={rating?rating+'星':'尚未评价'}>{stars.map(n=><Star key={n} size={14} fill={n<=rating?'currentColor':'none'}/>)}{reviews.some(x=>x.comment)&&<MessageCircle size={14}/>}</span></span></span>
    <span className="rc-select">{categoryName(f,b.category)}{editable&&b.type==='expense'&&picker('修改分类',b.category,f.categories,category=>void change({...b,category}))}</span>
    <span className="rc-thumbs">{[0,1,2,3].map(i=>r.items[i]?.image?<img key={i} src={r.items[i].image} alt={r.items[i].name}/>:<i key={i} aria-hidden="true"/>)}</span>
    <span className="rc-select" title={r.payment||'支付方式未记录'}>{payment?<img className="rc-pay" src={payment} alt={r.payment}/>:<CreditCard size={21}/>}{editable&&picker('修改支付方式',r.payment,Array.from(new Set(['',...paymentIcons.keys(),'现金','其他',r.payment])).map(id=>({id,name:id||'未记录'})),payment=>void change({...b,receipt:{...r,payment}}))}</span>
    <span className="rc-select">{memberName(f,b.member)}{editable&&!context.shared&&picker('修改成员',b.member,f.members.filter(m=>m.active),member=>void change({...b,member}))}</span>
    <strong className={b.type==='income'||b.type==='refund'?'positive':''}>{b.type==='expense'?'−':b.type==='transfer'?'':'+'}{money(b.amount)}</strong>
    {error&&<small className="form-error" role="alert">{error}</small>}
  </div>;
}

export function ReceiptDetails({f,b,actor,save,shared=false}:{shared?:boolean;f:Family;b:Bill;actor:string;save:(review:MerchantReview)=>Promise<void>|void}){
  const r=b.receipt!,reviews=reviewsFor(f,b),mine=reviews.find(x=>x.member===actor);
  const [rating,setRating]=useState(mine?.stars??0),[comment,setComment]=useState(mine?.comment??'');
  const [status,setStatus]=useState(''),[pending,setPending]=useState(false);
  const [image,setImage]=useState('');
  const subtotal=r.items.reduce((sum,x)=>sum+(lineAmount(x)??0),0);
  const complete=r.items.length>0&&r.items.every(x=>lineAmount(x)!==null)&&subtotal-(r.discount??0)===b.amount;
  const preview=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    let active=true,url='';
    if(!shared||actor===b.member)void receiptAttachment('readonly',[f.id,shared?actor:'local',b.id].join('/')).then(file=>{
      if(active&&file){url=URL.createObjectURL(file);setImage(url);}
    }).catch(()=>{});
    return()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[actor,f.id,b.member,b.id,shared]);
  async function submit(){
    setPending(true);
    try{await save({member:actor,merchant:r.merchant,stars:rating,comment:comment.trim()});setStatus('评价已保存');}
    catch(e){setStatus(e instanceof Error?e.message:'保存失败，请重试。');}
    finally{setPending(false);}
  }
  return <div className="rc-detail">
    <div className="rc-merchant"><MerchantIcon receipt={r}/><div><strong>{r.merchant}</strong><small>{[r.platform,r.branch].filter(Boolean).join(' · ')||'截图记账'}</small></div>
      {image&&<><button className="rc-original" aria-label="查看原始截图" onClick={()=>preview.current?.showModal()}><img alt="" src={image}/><ArrowUpRight size={16}/></button>
        <dialog ref={preview} className="rc-preview" onClick={e=>{e.stopPropagation();preview.current?.close();}}><img alt="原始截图" src={image}/></dialog></>}
    </div>
    <div className="rc-facts"><span><Tag/>{categoryName(f,b.category)}</span><span><UserRound/>{memberName(f,b.member)}</span><span><CalendarDays/>{b.date.replace('T',' ')}</span><span><CreditCard/>{r.payment||'未记录'}</span></div>
    <small>账户 · {f.accounts.find(x=>x.id===b.account)?.name}{b.note!==r.merchant&&b.note?'　备注 · '+b.note:''}</small>
    <h4>商品明细（{r.items.length}）</h4>
    {r.items.map((x,i)=>{const price=lineAmount(x);return <div className="rc-product" key={i}>{x.image?<img src={x.image} alt=""/>:<i/>}<span>{x.name}<small>{x.spec}</small></span><span>× {x.qty||1}</span><strong>{price===null?'待核对':money(price)}</strong></div>;})}
    {complete&&!!r.discount&&<div className="rc-discount">商品合计 <b>{money(subtotal)}</b></div>}
    {!!r.discount&&<div className="rc-discount">优惠金额 <span>−{money(Math.abs(r.discount))}</span></div>}
    <div className="rc-total">{b.type==='income'?'实际收入':'实际支付'}<strong>{money(b.amount)}</strong></div>
    <details><summary>家庭评价　<small>{reviews.length?reviews.length+' 位成员评价':'暂无家人评价'}</small></summary>
      {reviews.map(x=><p key={x.member}><b>{memberName(f,x.member)} · {x.stars} 星</b>　{x.comment}</p>)}
    </details>
    <div className="rc-stars"><b>我的评价</b>{stars.map(n=><button key={n} aria-label={n+'星'} aria-pressed={n===rating} onClick={()=>{setRating(n);setStatus('');}}><Star size={22} fill={n<=rating?'currentColor':'none'}/></button>)}<small>{memberName(f,actor)}</small></div>
    <textarea aria-label="消费评价" maxLength={200} value={comment} placeholder="写下这次的消费体验（可选）" onChange={e=>{setComment(e.target.value);setStatus('');}}/>
    <div className="rc-save"><small role="status">{status||comment.length+' / 200'}</small><button className="button primary" disabled={!rating||pending} onClick={submit}>保存评价</button></div>
  </div>;
}
