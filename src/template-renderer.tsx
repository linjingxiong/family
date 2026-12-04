import {useState,type CSSProperties,type ReactNode} from 'react';
import {ArrowUpRight,CalendarDays,ChevronRight,CloudSun,Image,Images,Layers,LayoutGrid,ListChecks,MapPin,Minus,Plus,ReceiptText,Route,ShoppingBasket,Text,Trash2,UsersRound,Vote,Wallet} from 'lucide-react';
import {Amount,Avatar} from './ui';
import {resizeCover} from './trip-cover';
import {type Member,money} from './domain';
import {amountOf,assets,label,listTypes,persons,photoUrl,rows,themes,types,type ComponentType,type Node,type Row,type Schema,type Value,type Values} from './template-model';

const icons={image:Image,images:Images,text:Text,minus:Minus,calendar:CalendarDays,users:UsersRound,map:MapPin,route:Route,weather:CloudSun,basket:ShoppingBasket,receipt:ReceiptText,vote:Vote,layout:LayoutGrid,wallet:Wallet,list:ListChecks};
export function ModuleIcon({type,size=19}:{type:ComponentType;size?:number}){
  const icon=types[type]?.[2] as keyof typeof icons;
  const Glyph=icons[icon]??Layers;
  return <Glyph size={size} aria-hidden="true"/>;
}

export function templateStyle(schema:Schema):CSSProperties{
  const theme=themes[schema.themeId]??themes.lavender;
  return {'--tpl-accent':theme.accent,'--tpl-paper':theme.paper} as CSSProperties;
}
const textValue=(value:Value|undefined)=>typeof value==='string'?value:'';
const dateLabel=(value:Value|undefined)=>{
  if(typeof value==='string')return value.replace('T',' · ');
  if(value&&typeof value==='object'&&!Array.isArray(value)&&'start' in value)return [value.start,value.end].filter(Boolean).join(' – ');
  return '';
};
type RendererProps={node:Node; values:Values; members:Member[]; mode:'input'|'display'|'design'; member?:string; votes?:Record<string,number>;
  onValue?:(value:Value)=>void; onDetail?:(id:string)=>void; onVote?:(id:string,index:number)=>void; full?:boolean};
function PhotoUpload({onPhoto,label:caption='上传图片',onBusy}:{onPhoto:(photo:string)=>void;label?:string;onBusy?:(busy:boolean)=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  return <span className="tpl-upload">
    <label className="button outline"><Image size={15}/>{busy?'处理中…':caption}<input aria-label={caption} type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy}
      onChange={async event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(!file)return;
        setBusy(true);onBusy?.(true);setError('');
        try{onPhoto(await resizeCover(file,true));}catch(ex){setError(ex instanceof Error?ex.message:'图片处理失败。');}
        finally{setBusy(false);onBusy?.(false);}}}/></label>
    {error&&<small role="alert">{error}</small>}
  </span>;
}
function Hero({node,values,members,mode,onValue}:RendererProps){
  const c=node.config, value=values[node.id];
  const custom=value&&typeof value==='object'&&!Array.isArray(value)?value as {title?:string;photo?:string}:{};
  const src=custom.photo??photoUrl(c.assetId);
  const date=c.metaDate?dateLabel(values[c.metaDate]):'';
  const place=c.metaPlace?textValue(values[c.metaPlace]):'';
  const people=c.metaMembers?members.filter(person=>persons(values[c.metaMembers!]).includes(person.id)):[];
  return <>
    <div className={'tpl-hero '+(c.align??'left')+(src?' has-photo':'')} style={{minHeight:c.height??200,borderRadius:c.radius??15}}>
      {src&&<img src={src} alt=""/>}
      <div className="tpl-hero-copy">{c.tag&&<span><CalendarDays size={13}/>{c.tag}</span>}<h3>{custom.title||c.title||label(node)}</h3>{c.subtitle&&<p>{c.subtitle}</p>}</div>
      {(date||place||people.length>0)&&<div className="tpl-hero-meta">
        {date&&<span><CalendarDays size={17}/>{date}</span>}{place&&<span><MapPin size={17}/>{place}</span>}
        {people.length>0&&<span><UsersRound size={17}/>{people.map(person=><Avatar member={person} key={person.id} size={24}/>)}{people.length} 人</span>}
      </div>}
    </div>
    {mode==='input'&&<div className="tpl-cover-input">
      {c.allowTitleEdit&&<label>封面标题<input value={custom.title??''} maxLength={100} placeholder={c.title} onChange={event=>onValue?.({...custom,title:event.currentTarget.value})}/></label>}
      {c.allowImageUpload&&<PhotoUpload onPhoto={photo=>onValue?.({...custom,photo})} label="上传封面"/>}
    </div>}
  </>;
}
function ListModule({node,values,mode,onValue,onDetail,full}:RendererProps){
  const entries=rows(values[node.id]);
  const gallery=node.type==='image-content-list',product=node.type==='product-list';
  const [editing,setEditing]=useState<number>();
  const [uploading,setUploading]=useState(false);
  const summary=!(full||mode==='input')&&node.config.expandable!==false;
  const shown=summary?entries.slice(0,node.config.previewCount??(gallery?3:4)):entries;
  function patch(index:number,update:Partial<Row>){onValue?.(entries.map((row,i)=>i===index?{...row,...update}:row));}
  function add(){onValue?.([...entries,{name:'',detail:'',...(product?{quantity:1,price:0}:gallery?{}:{amount:0})}]);setEditing(entries.length);}
  const rowAmount=(row:Row)=>product?(row.quantity??1)*(row.price??0):row.amount??0;
  return <div className="tpl-module">
    <div className="tpl-module-heading"><h3><ModuleIcon type={node.type}/>{label(node)}</h3><small>共 {entries.length} 项</small></div>
    {shown.length>0&&<div className={'tpl-items '+((gallery||product)&&node.config.variant!=='list'?'cards ':'lines ')+(node.config.variant==='scroll'?'scroll':'')} style={{'--tpl-columns':node.config.columns??3} as CSSProperties}>
      {shown.map((row,index)=>{
        const src=row.photo??photoUrl(row.assetId);
        return <div key={index} className={'tpl-item'+(src?' has-photo':'')}>
          {src&&<img src={src} alt="" style={{aspectRatio:node.config.aspect==='square'?'1':node.config.aspect==='landscape'?'4/3':'16/9'}}/>}
          <div className="tpl-item-caption"><div><strong>{row.name||'未命名'}</strong>{node.config.showDescription!==false&&row.detail&&<small>{row.detail}</small>}</div>
            {!gallery&&<Amount n={rowAmount(row)}/>}
            {mode==='input'&&<button type="button" className="text-button" onClick={()=>setEditing(editing===index?undefined:index)}>编辑</button>}
          </div>
          {mode==='input'&&editing===index&&<div className="tpl-row-input">
            <label>名称<input required value={row.name} maxLength={60} onChange={event=>patch(index,{name:event.currentTarget.value})}/></label>
            <label>说明<input value={row.detail} maxLength={180} onChange={event=>patch(index,{detail:event.currentTarget.value})}/></label>
            {product&&<label>数量<input type="number" min="1" max="10000" value={row.quantity??1} onChange={event=>patch(index,{quantity:Math.max(1,Math.floor(Number(event.currentTarget.value)))})}/></label>}
            {!gallery&&<label>{product?'单价（元）':'金额（元）'}<MoneyInput value={product?row.price??0:row.amount??0} update={amount=>patch(index,product?{price:amount}:{amount})}/></label>}
            {(gallery||product)&&<PhotoUpload onBusy={setUploading} onPhoto={photo=>patch(index,{photo})}/>}
            <button className="text-button" type="button" disabled={uploading} onClick={()=>{onValue?.(entries.filter((_,i)=>i!==index));setEditing(undefined);}}><Trash2 size={15}/>删除</button>
            <button className="text-button" type="button" disabled={uploading} onClick={()=>setEditing(undefined)}>完成</button>
          </div>}
        </div>;
      })}
    </div>}
    {!entries.length&&<div className="tpl-empty">暂无{label(node)}</div>}
    <div className="tpl-module-end">
      {mode==='input'&&entries.length<(node.config.maxItems??30)&&<button type="button" className="text-button" disabled={uploading} onClick={add}><Plus size={16}/>添加一项</button>}
      {summary&&onDetail&&entries.length>0&&<button type="button" className="text-button" onClick={()=>onDetail(node.id)}>查看全部 {entries.length} 项 <ChevronRight size={14}/></button>}
      {!gallery&&<strong>合计 <Amount n={amountOf(node,entries)}/></strong>}
    </div>
  </div>;
}
function MoneyInput({value,update}:{value:number;update:(value:number)=>void}){
  const [input,setInput]=useState(value?String(value/100):'');
  return <input type="number" min="0" max="999999999.99" step=".01" placeholder="0.00" value={input} onChange={event=>{
    const raw=event.currentTarget.value;
    setInput(raw);
    const [whole,fraction='']=raw.split('.');
    if(/^\d*(?:\.\d{0,2})?$/.test(raw))update(Number(whole)*100+Number(fraction.padEnd(2,'0')));
  }}/>;
}
function FieldModule({node,values,members,mode,onValue}:RendererProps){
  const value=values[node.id], c=node.config, caption=label(node);
  let field:ReactNode;
  if(mode!=='input'){
    if(node.type==='member-picker'){
      const selected=members.filter(person=>persons(value).includes(person.id));
      field=selected.length?<div className="tpl-persons">{selected.map(member=><span key={member.id}><Avatar member={member} size={26}/>{member.name}</span>)}</div>:null;
    }else if(node.type==='amount')field=typeof value==='number'?<Amount n={value}/>:null;
    else field=dateLabel(value);
    return <div className="tpl-module tpl-field-display"><h3><ModuleIcon type={node.type}/>{caption}</h3><div>{field||<span className="muted">{mode==='design'?'等待填写':'未填写'}</span>}</div></div>;
  }
  if(node.type==='date-range'){
    const range=(value??{}) as {start?:string;end?:string};
    return <fieldset className="tpl-module tpl-range"><legend>{caption}</legend>
      <label>开始日期<input type="date" value={range.start??''} required={c.required} onChange={event=>onValue?.({...range,start:event.currentTarget.value})}/></label>
      <label>结束日期<input type="date" min={range.start} value={range.end??''} required={c.required} onChange={event=>onValue?.({...range,end:event.currentTarget.value})}/></label>
    </fieldset>;
  }
  if(node.type==='member-picker')return <fieldset className="tpl-module"><legend>{caption}</legend><div className="tpl-persons">
    {members.filter(person=>person.active).map(person=><label key={person.id}><input type="checkbox" checked={persons(value).includes(person.id)} onChange={event=>{
      const selected=persons(value);onValue?.(event.currentTarget.checked?[...selected,person.id]:selected.filter(id=>id!==person.id));
    }}/><Avatar member={person} size={25}/>{person.name}</label>)}</div></fieldset>;
  if(node.type==='amount')field=<MoneyInput value={typeof value==='number'?value:0} update={next=>onValue?.(next)}/>;
  else if(node.type==='choice')field=<select required={c.required} value={textValue(value)} onChange={event=>onValue?.(event.currentTarget.value)}><option value="">请选择</option>{c.options?.map(option=><option key={option}>{option}</option>)}</select>;
  else if(node.type==='text-area')field=<textarea required={c.required} maxLength={c.maxLength??500} placeholder={c.placeholder} value={textValue(value)} onChange={event=>onValue?.(event.currentTarget.value)}/>;
  else field=<input type={node.type==='date-time'?'datetime-local':node.type==='date-picker'?'date':'text'} required={c.required} maxLength={c.maxLength??100}
    placeholder={c.placeholder} value={textValue(value)} onChange={event=>onValue?.(event.currentTarget.value)}/>;
  return <label className="tpl-module tpl-field"><span><ModuleIcon type={node.type}/>{caption}{c.required&&' *'}</span>{field}</label>;
}
function GeneratedModule({node,values,mode,votes,member,onVote,onDetail,full}:RendererProps){
  const c=node.config;
  let content:ReactNode;
  if(node.type==='route-map'){
    const origin=c.originRef?textValue(values[c.originRef]):'';
    const destination=c.destinationRef?textValue(values[c.destinationRef]):'';
    content=<>{origin&&destination?<p>{origin} → {destination}</p>:<p>{destination||'填写目的地后可打开地图'}</p>}
      {destination&&<>{full&&<iframe title="高德目的地地图" src={'https://www.amap.com/ssr/embed/search?'+new URLSearchParams({keyword:destination,platform:'pc'})} referrerPolicy="no-referrer"/>}
        {onDetail&&!full?<button className="text-button" type="button" onClick={()=>onDetail(node.id)}>查看地图 <ChevronRight size={14}/></button>:
          <a href={'https://uri.amap.com/search?'+new URLSearchParams({keyword:destination,view:'map',callnative:'0'})} target="_blank" rel="noreferrer">在高德地图打开 <ArrowUpRight size={14}/></a>}</>}</>;
  }else if(node.type==='weather'){
    const location=c.locationRef?textValue(values[c.locationRef]):'';
    const date=c.dateRef?dateLabel(values[c.dateRef]):'';
    content=<p>{[location,date].filter(Boolean).join(' · ')}{location||date?' · ':''}暂未接入目的地预报</p>;
  }else{
    const options=c.optionsRef?rows(values[c.optionsRef]):[];
    const choices=Object.values(votes??{});
    content=options.length?<div className="tpl-poll">{options.map((item,index)=>{
      const count=choices.filter(choice=>choice===index).length;
      return <button type="button" key={index} disabled={!onVote||mode!=='display'} aria-pressed={Boolean(member&&votes?.[member]===index)} onClick={()=>onVote?.(node.id,index)}>
        <span>{item.name||'未命名候选'}</span><small>{count} 票</small></button>;
    })}</div>:<p>暂无候选项</p>;
  }
  return <section className="tpl-module tpl-generated"><div className="tpl-module-heading"><h3><ModuleIcon type={node.type}/>{label(node)}</h3></div>{content}</section>;
}

function TextModule({node}:RendererProps){
  return node.type==='divider'?<hr className="tpl-divider"/>:<section className="tpl-module"><h3>{node.config.title||label(node)}</h3>{node.config.text&&<p>{node.config.text}</p>}</section>;
}
const renderers={ 'hero-cover':Hero, 'image-content-list':ListModule, 'product-list':ListModule, 'expense-list':ListModule,
  'route-map':GeneratedModule,weather:GeneratedModule,poll:GeneratedModule,text:TextModule,divider:TextModule,
  input:FieldModule,'text-area':FieldModule,amount:FieldModule,choice:FieldModule,'date-picker':FieldModule,'date-time':FieldModule,
  'date-range':FieldModule,'member-picker':FieldModule,'location-picker':FieldModule,'layout-container':undefined};
export function ModuleRenderer(props:RendererProps){
  const Renderer=renderers[props.node.type];
  return Renderer?<Renderer {...props}/>:<div className="tpl-empty">此版本暂不支持「{props.node.type}」</div>;
}
export function Canvas({schema,values,members,mode='display',onChange,onDetail,onVote,member,polls,decorate,drop}:{schema:Schema;values:Values;members:Member[];
  mode?:RendererProps['mode'];onChange?:(id:string,value:Value)=>void;onDetail?:(id:string)=>void;onVote?:(id:string,index:number)=>void;member?:string;
  polls?:Record<string,Record<string,number>>;decorate?:(node:Node,rendered:ReactNode)=>ReactNode;drop?:(event:React.DragEvent,id:string)=>void}){
  function render(item:Node):ReactNode{
    const cols=item.config.columns??2;
    const content=item.type==='layout-container'?<div className="tpl-layout" style={{'--tpl-track':item.config.ratio?.length===cols?item.config.ratio.map(r=>r+'fr').join(' '):'repeat('+cols+', minmax(0,1fr))'} as CSSProperties}
      onDragOver={drop?event=>event.preventDefault():undefined} onDrop={drop?event=>{event.stopPropagation();drop(event,item.id);}:undefined}>
      {item.children?.length?item.children.map(render):<div className="tpl-empty">加入子模块</div>}</div>:
      <ModuleRenderer node={item} values={values} members={members} mode={mode} onValue={value=>onChange?.(item.id,value)} onDetail={onDetail} member={member} votes={polls?.[item.id]} onVote={onVote}/>;
    return <div className="tpl-node" key={item.id}>{decorate?decorate(item,content):content}</div>;
  }
  return <div className="tpl-canvas" style={templateStyle(schema)}>{schema.components.map(render)}</div>;
}

