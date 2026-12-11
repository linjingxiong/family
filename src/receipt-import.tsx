import {useEffect,useRef,useState,type ChangeEvent,type DragEvent} from 'react';
import {newId} from './id';
import {Upload} from 'lucide-react';
import {type Bill,type Family,type BillReceipt,cents} from './domain';
import {ReceiptReview} from './receipt-review';
import {Primary} from './ui';
import {dataUrl, fingerprint, prepareReceiptImage, receiptCropper} from './receipt-image';
import './receipt-import.css';

export type ReceiptDefaults = Partial<Pick<Bill,'type'|'amount'|'category'|'account'|'date'|'note'>>;
export type ReceiptImportContext = {
  member:string;
  recognize:(image:string,signal:AbortSignal)=>Promise<{text:string}>;
  save:(bill:Bill)=>Promise<void>|void;
  update:(bill:Bill)=>Promise<void>|void;
  settings:()=>void;
  shared?:boolean;
};
export type Receipt = BillReceipt & {date:string;category:string;note:string;location:string;direction:string;paid:number|null;total:number|null;estimated:boolean};
export type Draft = {id:string; file:File; url:string; state:'waiting'|'working'|'ready'|'error'; receipt?:Receipt; error?:string; fields?:Record<string,string>};
const text=(value:unknown)=>typeof value==='string'?value.trim():'';
function amount(value:unknown) {
  if(typeof value!=='string'&&typeof value!=='number')return null;
  try{return cents(String(value).trim().replace(/^[¥￥]/,''),true);}catch{return null;}
}
function parseReceipt(raw:string,crops:Awaited<ReturnType<typeof receiptCropper>>|undefined):Receipt {
  let value;
  try {value=JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1));}
  catch {throw new Error('模型未返回可用的识别结果。');}
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('模型未返回可用的识别结果。');
  const products:{名称?:unknown;数量?:unknown;单价?:unknown;小计?:unknown;规格?:unknown;图片区域?:unknown}[]=Array.isArray(value.商品)
    ?value.商品.filter((row:unknown)=>row&&typeof row==='object'&& !Array.isArray(row)&&text((row as {名称?:unknown}).名称)):[];

  const meituan=text(value.平台).includes('美团');
  const regions=meituan?crops?.findOrderThumbnails(products.length):undefined;
  const actual=amount(value.实际扣款)??amount(value.实际收款)??amount(value.实付金额)??amount(value.实付);
  const total=amount(value.订单合计);
  const estimated=actual===null&&meituan&&!!total&&value.收支方向!=='收入'&&!/待支付|未支付|未付款|待付款|取消|退款|关闭|失败/.test(text(value.订单状态??value.状态));
  const receipt:Receipt={
    merchant:text(value.商户),branch:text(value.门店),platform:text(value.平台),date:text(value.交易时间),payment:text(value.支付方式),
    note:text(value.备注),location:text(value.地点),discount:amount(value.优惠金额),category:text(value.消费分类),direction:text(value.收支方向)|| (amount(value.实际收款)===null?'':'收入'),
    paid:estimated?total:actual,total,estimated,
    merchantIcon:crops?.crop(value.商户图标),platformIcon:crops?.crop(value.平台图标),
    items:products.flatMap((row,index)=>text(row.名称)?
      [{name:text(row.名称),qty:typeof row.数量==='number'?String(row.数量):text(row.数量),unit:amount(row.单价),subtotal:amount(row.小计),spec:text(row.规格),image:crops?.crop(regions?.[index])??crops?.crop(row.图片区域)}]:[]),
  };

  if(!receipt.merchant&&receipt.paid===null&&receipt.total===null&&!receipt.items.length)throw new Error('未读到账单，请检查原图。');
  return receipt;
}
export function ReceiptImport({family,context,empty=false}:{family:Family;context:ReceiptImportContext;empty?:boolean}) {
  const input=useRef<HTMLInputElement>(null);
  const drafts=useRef<Draft[]>([]);
  // One in-memory cache per mounted family/member. Never cache edited drafts or failed requests.
  const requests=useRef(new Map<string,Promise<Receipt>>());
  const recent=useRef(new Map<string,{receipt:Receipt;expires:number}>());
  const controller=useRef(new AbortController());
  const [rows,setRows]=useState<Draft[]>([]);
  const [current,setCurrent]=useState('');
  const [open,setOpen]=useState(false);

  const [notice,setNotice]=useState('');


  useEffect(()=>{controller.current=new AbortController();const signal=controller.current;
    return()=>{signal.abort();drafts.current.forEach(row=>URL.revokeObjectURL(row.url));};
  },[]);
  const copy=()=>setRows([...drafts.current]);
  function pump() {
    const signal=controller.current.signal;
    let working=drafts.current.filter(row=>row.state==='working').length;
    for(const row of drafts.current) {
      if(working>=2)break;
      if(row.state!=='waiting')continue;
      working++;row.state='working';
      void (async()=>{
        try {
          const key=await fingerprint(row.file);
          signal.throwIfAborted();
          const cached=recent.current.get(key);
          if(cached&&cached.expires>Date.now()){
            row.receipt=structuredClone(cached.receipt);row.state='ready';return;
          }
          let result=requests.current.get(key);
          if(!result) {
            result=prepareReceiptImage(row.file).then(async source=>{
              const image=await dataUrl(source);
              signal.throwIfAborted();
              const original=receiptCropper(row.file).catch(()=>undefined);
              try {
                const {text}=await context.recognize(image,signal);
                signal.throwIfAborted();
                const receipt=parseReceipt(text,await original);
                if(recent.current.size>=6)recent.current.delete(recent.current.keys().next().value!);
                recent.current.set(key,{receipt,expires:Date.now()+300_000});
                return receipt;
              } finally {
                (await original)?.close();
              }
            });
            requests.current.set(key,result);
            const release=()=>requests.current.delete(key);
            void result.then(release,release);
          }
          row.receipt=structuredClone(await result);row.state='ready';
        } catch(error) {
          if(signal.aborted)return;
          row.state='error';row.error=error instanceof Error?error.message:'识别失败，请重试。';
        } finally {
          if(!signal.aborted){copy();pump();}
        }
      })();
    }
    copy();
  }
  function add(files:FileList|null) {
    const incoming=Array.from(files??[]);
    const accepted=incoming.filter(file=>['image/jpeg','image/png','image/webp'].includes(file.type)&&file.size<=15*1024*1024);
    setNotice(accepted.length!==incoming.length?'已跳过格式不支持或超过 15 MB 的图片。':'');
    if(!accepted.length)return;
    const batch:Draft[]=accepted.map(file=>({id:newId(),file,url:URL.createObjectURL(file),state:'waiting'}));
    drafts.current.push(...batch);setCurrent(batch[0].id);setOpen(true);pump();
  }
  const selected=rows.find(row=>row.id===current);
  const pending=rows.length;
  const ready=rows.find(row=>row.state==='ready');
  const choose=()=>input.current?.click();
  const onDrop=(event:DragEvent)=>{event.preventDefault();add(event.dataTransfer.files);};
  return <section className={empty?'receipt-intake is-empty':'receipt-intake'} onDragOver={event=>event.preventDefault()} onDrop={onDrop}>
    <input type="file" multiple accept="image/png,image/jpeg,image/webp" ref={input} hidden
      onChange={(event:ChangeEvent<HTMLInputElement>)=>{add(event.currentTarget.files);event.currentTarget.value='';}}/>
    {empty&&<><img className="receipt-intake-art" alt="" src={import.meta.env.BASE_URL+'ledger-empty.webp'}/><h3>还没有账单</h3>
      <p>上传付款或订单截图，识别后可核对账单。</p></>}
    <div className="receipt-intake-actions"><Primary onClick={choose}><Upload size={17}/>{empty?'上传第一张账单':'上传账单'}</Primary>
      {pending>0&&<button className="button outline" onClick={()=>{if(ready)setCurrent(ready.id);setOpen(true);}}>{ready?'待核对':rows.some(row=>row.state==='error')?'待重试':'识别中'} · {pending} 张</button>}</div>
    {empty&&<small>PNG、JPG、WebP · 单张不超过 15 MB</small>}
    {notice&&<p className="form-error" role="alert">{notice}</p>}
    {open&&selected&&<ReceiptReview key={selected.id} family={family} context={context} draft={selected}
      nextReady={ready&&!selected.receipt?()=>setCurrent(ready.id):undefined}
      close={()=>setOpen(false)} retry={()=>{selected.state='waiting';pump();}}
      done={()=>{
        URL.revokeObjectURL(selected.url);
        drafts.current=drafts.current.filter(row=>row!==selected);
        copy();
        if(drafts.current.length)setCurrent((drafts.current.find(row=>row.state==='ready')??drafts.current[0]).id);
        else {requests.current.clear();setOpen(false);}
      }}>
      {rows.length>1&&<select aria-label="选择账单" value={current} onChange={e=>setCurrent(e.target.value)}>
        {rows.map((row,i)=><option key={row.id} value={row.id}>{i+1} / {rows.length} · {row.receipt?.merchant||row.file.name}</option>)}
      </select>}
    </ReceiptReview>}
  </section>;
}
