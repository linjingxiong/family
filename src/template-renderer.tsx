import {useState,type CSSProperties,type ReactNode} from 'react';
import {ArrowUpRight,ChartLine,ChartPie,Tag,RectangleEllipsis,BedDouble,Car,Utensils,Ticket,CalendarDays,Check,ChevronRight,CloudSun,Image,Images,Layers,LayoutGrid,ListChecks,MapPin,Minus,Plus,ReceiptText,Route,ShoppingBasket,Text,Trash2,UsersRound,Vote,Wallet} from 'lucide-react';
import {Amount,Avatar} from './ui';
import {resizeCover} from './trip-cover';
import {type Member,money} from './domain';
import {amountOf,assets,choiceValue,label,legacyDatePair,listTypes,persons,photoUrl,rows,themes,types,walk,type ComponentType,type Node,type Row,type Schema,type Value,type Values} from './template-model';
import {PlanDateRange} from './plan-fields';
import {TemplateMap} from './template-map';
import {canvasWidth,flow,geometry} from './template-layout';

const icons={tag:Tag,chart:ChartLine,progress:RectangleEllipsis,statistic:ChartPie,image:Image,images:Images,text:Text,minus:Minus,calendar:CalendarDays,users:UsersRound,map:MapPin,route:Route,weather:CloudSun,basket:ShoppingBasket,receipt:ReceiptText,vote:Vote,layout:LayoutGrid,wallet:Wallet,list:ListChecks};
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
  if(value&&typeof value==='object'&&!Array.isArray(value)&&'start' in value)return [value.start,value.end===value.start?undefined:value.end].filter(Boolean).join(' – ');
  return '';
};
type RendererProps={node:Node; values:Values; members:Member[]; familyName?:string; sample?:boolean; mode:'input'|'display'|'design'; member?:string; votes?:Record<string,number>;
  onConfigurePoll?:(id:string)=>void;onValue?:(value:Value)=>void; onDetail?:(id:string)=>void; onVote?:(id:string,index:number)=>void; full?:boolean};
export function PhotoUpload({onPhoto,label:caption='上传图片',onBusy,full=false}:{onPhoto:(photo:string)=>void;label?:string;onBusy?:(busy:boolean)=>void;full?:boolean}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  return <span className="tpl-upload">
    <label className="button outline"><Image size={15}/>{busy?'处理中…':caption}<input aria-label={caption} type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy}
      onChange={async event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(!file)return;
        setBusy(true);onBusy?.(true);setError('');
        try{onPhoto(await resizeCover(file,!full));}catch(ex){setError(ex instanceof Error?ex.message:'图片处理失败。');}
        finally{setBusy(false);onBusy?.(false);}}}/></label>
    {error&&<small role="alert">{error}</small>}
  </span>;
}
function Hero({node,values,members,mode,onValue,sample}:RendererProps){
  const c=node.config, value=values[node.id];
  const custom=value&&typeof value==='object'&&!Array.isArray(value)?value as {title?:string;photo?:string}:{};
  const src=custom.photo??photoUrl(c.assetId);
  const valueDate=c.metaDate?values[c.metaDate]:undefined;
  let date=dateLabel(valueDate);
  if(c.align==='bottom'&&valueDate&&typeof valueDate==='object'&&'start' in valueDate){
    const compact=(day:string)=>{const [,month,date]=day.split('-');return Number(month)+'月'+Number(date)+'日';};
    if(valueDate.start)date=compact(valueDate.start)+(valueDate.end&&valueDate.end!==valueDate.start?' – '+(valueDate.start.slice(0,7)===valueDate.end.slice(0,7)?Number(valueDate.end.slice(-2))+'日':compact(valueDate.end)):'');
  }
  const place=c.metaPlace?textValue(values[c.metaPlace]):'';
  const people=c.metaMembers?members.filter(person=>persons(values[c.metaMembers!]).includes(person.id)):[];
  return <>
    <div className={'tpl-hero '+(c.align??'left')+(src?' has-photo':'')} style={{minHeight:c.height??200,borderRadius:c.radius??15}}>
      {src&&<img src={src} alt=""/>}
      <div className="tpl-hero-copy">{c.tag&&<span><CalendarDays size={13}/>{c.tag}</span>}<h3>{custom.title||c.title||label(node)}</h3>{c.subtitle&&<p>{c.subtitle}</p>}</div>
      {(date||place||people.length>0)&&<div className="tpl-hero-meta">
        {date&&<span><CalendarDays size={17}/>{date}</span>}{sample?<span title="示例天气"><CloudSun size={19}/>16–23°C（示例）</span>:place&&<span><MapPin size={17}/>{place}</span>}
        {people.length>0&&<span><UsersRound size={17}/>{c.align!=='bottom'&&people.map(person=><Avatar member={person} key={person.id} size={24}/>)}{people.length} 人同行</span>}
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
  const entryName=product?'商品':gallery?'图片':'费用';
  const comparable=product&&node.config.variant==='list'&&mode!=='input';
  return <div className={'tpl-module tpl-list-module '+(mode==='input'?'tpl-list-input':'')+(gallery&&mode!=='input'?' tpl-gallery-editorial':'')}>
    <div className="tpl-module-heading"><h3><ModuleIcon type={node.type}/>{label(node)}</h3><small>共 {entries.length} 项</small></div>
    {shown.length>0&&<div className={'tpl-items '+((gallery||product)&&node.config.variant!=='list'?'cards ':'lines ')+(node.config.variant==='scroll'?'scroll':'')+(comparable?' tpl-product-table':'')} style={{'--tpl-columns':node.config.columns??3} as CSSProperties}>
      {comparable&&<div className="tpl-product-labels" aria-hidden="true"><span>商品</span><span>数量</span><span>单价</span><span>小计</span></div>}
      {shown.map((row,index)=>{
        const src=row.photo??photoUrl(row.assetId);
        const RowIcon=/住宿|酒店/.test(row.name)?BedDouble:/交通/.test(row.name)?Car:/餐|美食|砂锅/.test(row.name)?Utensils:/门票|温泉/.test(row.name)?Ticket:undefined;
        return <div key={index} className={'tpl-item'+(src?' has-photo':'')}>
          {src&&<img src={src} alt="" style={{aspectRatio:node.config.aspect==='square'?'1':node.config.aspect==='landscape'?'4/3':'16/9'}}/>}
          <div className="tpl-item-caption"><div>{RowIcon&&mode!=='input'&&<RowIcon className="tpl-row-icon" size={16} aria-hidden="true"/>}<strong>{row.name||'未命名'}</strong>{node.config.showDescription!==false&&row.detail&&<small>{row.detail}</small>}</div>
            {comparable&&<><span>{row.quantity??1}</span><Amount n={row.price??0}/></>}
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
    {!entries.length&&(mode==='input'?<button type="button" className="tpl-list-add-empty" aria-label="添加一项" onClick={add}><ModuleIcon type={node.type} size={24}/><span><strong>添加第一项{entryName}</strong><small>{product?'填写名称、数量与单价':gallery?'添加照片和说明':'填写用途与预计金额'}</small></span><Plus size={18}/></button>:<div className="tpl-empty">暂无{label(node)}</div>)}
    <div className="tpl-module-end">
      {mode==='input'&&entries.length>0&&entries.length<(node.config.maxItems??30)&&<button type="button" className="text-button" aria-label="添加一项" disabled={uploading} onClick={add}><Plus size={16}/>添加{entryName}</button>}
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
function ChoiceModule({node,values,mode,onValue}:RendererProps){
  const [adding,setAdding]=useState(false);
  const [draft,setDraft]=useState('');
  const [error,setError]=useState('');
  const value=choiceValue(values[node.id]);
  const options=Array.from(new Set([...(node.config.options??[]),...value.custom]));
  if(mode!=='input')return <section className="tpl-module tpl-field-display"><h3><ModuleIcon type={node.type}/>{label(node)}</h3><div>{value.selected||'未选择'}</div></section>;
  function add(){
    const option=draft.trim();
    if(!option){setError('请输入选项名称。');return;}
    if(!options.includes(option)&&value.custom.length>=20){setError('最多新增 20 个选项。');return;}
    onValue?.({selected:option,custom:options.includes(option)?value.custom:[...value.custom,option]});
    setAdding(false);setDraft('');setError('');
  }
  return <div className="tpl-input-field tpl-choice-field">
    <label>{label(node)}{node.config.required&&' *'}<select required={node.config.required} value={value.selected}
      onChange={event=>onValue?.({...value,selected:event.currentTarget.value})}><option value="">请选择</option>
      {options.map(option=><option key={option}>{option}</option>)}</select></label>
    <button type="button" className="button outline" onClick={()=>{setAdding(next=>!next);setError('');}} aria-expanded={adding}><Plus size={16}/>新增选项</button>
    {adding&&<div className="tpl-choice-add"><label>新选项名称<input autoFocus maxLength={60} value={draft} onChange={event=>setDraft(event.currentTarget.value)}
      onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();add();}}}/></label>
      <button type="button" className="button primary" onClick={add}>添加并选中</button>
      {error&&<small role="alert">{error}</small>}</div>}
  </div>;
}
function FieldModule({node,values,members,familyName,mode,onValue}:RendererProps){
  const value=values[node.id], c=node.config, caption=node.type==='date-range'&&label(node)==='日期范围'?'日期':label(node);
  let field:ReactNode;
  if(node.type==='location-picker'){
    const address=textValue(value);
    return <section className="tpl-module tpl-detail-card tpl-place-card">
      <h3><span className="tpl-detail-icon"><MapPin size={19}/></span>{caption}</h3>
      {mode==='input'?<label className="tpl-place-entry"><span>地点名称或详细地址{c.required?' *':''}</span><input required={c.required} maxLength={c.maxLength??100}
        placeholder={c.placeholder||'例如：惠州龙门温泉'} value={address} onChange={event=>onValue?.(event.currentTarget.value)}/></label>:
        <div className="tpl-place-info"><span>{address?'目的地':'等待填写'}</span><strong>{address||'填写提案时添加地点'}</strong></div>}
    </section>;
  }
  if(mode!=='input'){
    if(node.type==='member-picker'){
      const selected=members.filter(person=>persons(value).includes(person.id));
      return <section className="tpl-module tpl-detail-card tpl-member-card">
        <div className="tpl-module-heading"><h3><span className="tpl-detail-icon"><UsersRound size={19}/></span>{caption}</h3>{selected.length>0&&<small>{selected.length} 人参与</small>}</div>
        {selected.length>0?<ul className="tpl-member-tiles">{selected.map(person=><li key={person.id}><Avatar member={person} size={30}/><span>{person.name}</span></li>)}</ul>:
          <p className="tpl-detail-empty">填写提案时从当前家庭选择成员</p>}
      </section>;
    }else if(node.type==='amount')field=typeof value==='number'?<Amount n={value}/>:null;
    else field=dateLabel(value);
    return <div className="tpl-module tpl-field-display"><h3><ModuleIcon type={node.type}/>{caption}</h3><div>{field||<span className="muted">{mode==='design'?'等待填写':'未填写'}</span>}</div></div>;
  }
  if(node.type==='date-range'||node.type==='date-picker'||node.type==='date-time'){
    const hasTime=node.type==='date-time';
    const [day,clock]=textValue(value).split('T');
    const range=value&&typeof value==='object'&&'start' in value?value:{start:day,end:day};
    const localToday=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
    return <div className={'tpl-input-field tpl-date-field'+(hasTime?' with-time':'')}>
      <PlanDateRange today={localToday} label={caption} single={hasTime} allowSingle={!hasTime} value={{start:range.start??'',end:range.end??''}}
        onChange={next=>onValue?.(!next.start?'':hasTime?next.start+'T'+(clock||'00:00'):next)}/>
      {hasTime&&<label>时间<input type="time" disabled={!day} value={clock??''} onChange={event=>{if(event.currentTarget.value)onValue?.(day+'T'+event.currentTarget.value);}}/></label>}
    </div>;
  }
  if(node.type==='member-picker')return <fieldset className="tpl-input-field tpl-members-input tpl-detail-card"><legend>{caption}{c.required?' *':''}</legend>
    {familyName&&<small className="tpl-member-source">从「{familyName}」选择</small>}<div className="tpl-persons">
    {members.filter(person=>person.active).map(person=>{
      const selected=persons(value), checked=selected.includes(person.id);
      return <button key={person.id} type="button" className="tpl-member-option" aria-label={person.name} aria-pressed={checked}
        onClick={()=>onValue?.(checked?selected.filter(id=>id!==person.id):[...selected,person.id])}>
        <Avatar member={person} size={31}/><span>{person.name}</span>{checked&&<Check size={16}/>}
      </button>;
    })}</div>{!members.some(person=>person.active)&&<small>暂无可选成员</small>}</fieldset>;
  if(node.type==='amount')field=<MoneyInput value={typeof value==='number'?value:0} update={next=>onValue?.(next)}/>;
  else if(node.type==='text-area')field=<textarea required={c.required} maxLength={c.maxLength??500} placeholder={c.placeholder} value={textValue(value)} onChange={event=>onValue?.(event.currentTarget.value)}/>;
  else field=<input type="text" required={c.required} maxLength={c.maxLength??100}
    placeholder={c.placeholder} value={textValue(value)} onChange={event=>onValue?.(event.currentTarget.value)}/>;
  return <label className="tpl-input-field tpl-field"><span>{caption}{c.required&&' *'}</span>{field}</label>;
}
function GeneratedModule({node,values,mode,votes,member,onVote,onConfigurePoll}:RendererProps){
  const c=node.config;
  let content:ReactNode;
  if(node.type==='weather'){
    const location=c.locationRef?textValue(values[c.locationRef]):'';
    const date=c.dateRef?dateLabel(values[c.dateRef]):'';
    content=<p>{[location,date].filter(Boolean).join(' · ')}{location||date?' · ':''}暂未接入目的地预报</p>;
  }else{
    const options=c.optionsRef?rows(values[c.optionsRef]).map(item=>item.name):c.options??[];
    const choices=Object.values(votes??{});
    return <section className="tpl-module tpl-detail-card tpl-vote-card">
      <div className="tpl-module-heading"><h3><span className="tpl-detail-icon"><Vote size={19}/></span>{label(node)}</h3>{options.length>0&&<small>{options.length} 项候选</small>}</div>
      {options.length?<div className="tpl-poll">{options.map((name,index)=>{
        const count=choices.filter(choice=>choice===index).length;
        return <button type="button" key={index} disabled={!onVote||mode!=='display'} aria-pressed={Boolean(member&&votes?.[member]===index)} onClick={()=>onVote?.(node.id,index)}>
          <span className="tpl-vote-option"><i aria-hidden="true"/>{name||'未命名候选'}</span><small>{count} 票</small>
        </button>;
      })}</div>:<div className="tpl-vote-empty">
        <span>{c.optionsRef?'候选清单暂无内容':'暂无候选项'}</span>
        {mode==='design'&&onConfigurePoll&&<button type="button" onClick={()=>onConfigurePoll(node.id)}><Plus size={16}/>{c.optionsRef?'配置候选来源':'添加候选项'}</button>}
      </div>}
    </section>;
  }
  return <section className="tpl-module tpl-generated"><div className="tpl-module-heading"><h3><ModuleIcon type={node.type}/>{label(node)}</h3></div>{content}</section>;
}

function TextModule({node}:RendererProps){
  return node.type==='divider'?<hr className="tpl-divider"/>:<section className="tpl-editorial-heading"><h3>{node.config.title||label(node)}</h3>{node.config.text&&<p>{node.config.text}</p>}</section>;
}
function MetricModule({node,values}:RendererProps){
  const {config,type}=node;
  if(type==='badge')return <span className="tpl-badge"><Tag size={16}/>{config.text||label(node)}</span>;
  const bound=config.metricRef?values[config.metricRef]:undefined;
  const value=typeof bound==='number'?bound/100:config.metric;
  const series=config.series??[];
  const ceiling=Math.max(1,...series);
  const points=series.map((entry,index)=>[8+184*index/Math.max(1,series.length-1),52-44*entry/ceiling]);
  return <section className="tpl-module tpl-metric">
    <h3><ModuleIcon type={type}/>{label(node)}</h3>
    {type==='chart'?points.length>0?<svg viewBox="0 0 200 60" role="img" aria-label={'数据序列 '+series.join('、')}>
      <polyline points={points.map(point=>point.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5"/>
      {points.map(([x,y],index)=><circle key={index} cx={x} cy={y} r="3" fill="currentColor"/>)}
    </svg>:<p>待配置数据</p>:value===undefined?<p>待配置数值</p>:type==='progress'?
      <div className="tpl-progress-meter"><progress max={100} value={Math.max(0,Math.min(100,value))}/><strong>{value}%</strong></div>:<strong className="tpl-statistic">{value.toLocaleString('zh-CN')}</strong>}
  </section>;
}
const renderers={ badge:MetricModule,chart:MetricModule,progress:MetricModule,statistic:MetricModule,'hero-cover':Hero, 'image-content-list':ListModule, 'product-list':ListModule, 'expense-list':ListModule,
  'route-map':TemplateMap,weather:GeneratedModule,poll:GeneratedModule,text:TextModule,divider:TextModule,
  input:FieldModule,'text-area':FieldModule,amount:FieldModule,choice:ChoiceModule,'date-picker':FieldModule,'date-time':FieldModule,
  'date-range':FieldModule,'member-picker':FieldModule,'location-picker':FieldModule,'layout-container':undefined};
export function ModuleRenderer(props:RendererProps){
  const Renderer=renderers[props.node.type];
  return Renderer?<Renderer {...props}/>:<div className="tpl-empty">此版本暂不支持「{props.node.type}」</div>;
}
export function Canvas({schema,values,members,familyName,mode='display',onChange,onDetail,onVote,member,polls,decorate,drop,width,sample,reveal,onConfigurePoll,emptyState,onSelectBackground}:{schema:Schema;values:Values;members:Member[];familyName?:string;width?:number;sample?:boolean;reveal?:string;emptyState?:ReactNode;onSelectBackground?:()=>void;onConfigurePoll?:(id:string)=>void;
  mode?:RendererProps['mode'];onChange?:(id:string,value:Value)=>void;onDetail?:(id:string)=>void;onVote?:(id:string,index:number)=>void;member?:string;
  polls?:Record<string,Record<string,number>>;decorate?:(node:Node,rendered:ReactNode,parent?:string)=>ReactNode;drop?:(event:React.DragEvent,id:string)=>void}){
  const pair=mode==='design'&&decorate?undefined:legacyDatePair(schema);
  const unified=pair?(values[pair.primary]??values[pair.legacy]):undefined;
  const renderedValues=pair&&unified!==undefined?{...values,[pair.primary]:unified,[pair.legacy]:unified}:values;
  function render(item:Node,parent?:string):ReactNode{
    if(item.id===pair?.legacy||(item.config.inputOnly&&mode!=='input'&&!(mode==='design'&&reveal&&walk([item]).some(node=>node.id===reveal))))return null;
    const layout=item.config.layout;
    let content:ReactNode;
    if(item.type==='layout-container'){
      const direction=layout?.direction??'grid';
      const cols=layout?.columns??item.config.columns??2;
      const children=<div className={'tpl-layout tpl-flow-'+direction+(layout?.stack===false?' tpl-keep-flow':'')} style={flow(layout,cols,item.config.ratio)}
        onDragOver={drop?event=>event.preventDefault():undefined} onDrop={drop?event=>{event.stopPropagation();drop(event,item.id);}:undefined}>
        {item.children?.length?item.children.map(child=>render(child,item.id)):<div className="tpl-empty">加入子模块</div>}</div>;
      content=direction==='collapse'?<details className="tpl-layout-collapse" open={mode==='input'||mode==='design'||undefined}><summary>{label(item)}</summary>{children}</details>:children;
    }else{
      content=<ModuleRenderer node={item} values={renderedValues} members={members} familyName={familyName} sample={sample} mode={mode} onConfigurePoll={onConfigurePoll} onValue={value=>{onChange?.(item.id,value);if(pair?.primary===item.id)onChange?.(pair.legacy,value);}} onDetail={onDetail} member={member} votes={polls?.[item.id]} onVote={onVote}/>;
      if(layout)content=<div className="tpl-node-inset" style={flow(layout,1)}>{content}</div>;
    }
    return <div className="tpl-node" data-layout-id={item.id} data-width-mode={layout?.widthMode} data-height-mode={layout?.heightMode}
      style={geometry(layout)} key={item.id}>{decorate?decorate(item,content,parent):content}</div>;
  }
  const background=schema.background;
  const backgroundUrl=background?.photo??photoUrl(background?.assetId);
  return <div className={'tpl-canvas'+(mode==='input'?' tpl-canvas-input':'')+(backgroundUrl?' tpl-has-background':'')} onClick={event=>{if(event.target===event.currentTarget)onSelectBackground?.();}} style={{...templateStyle(schema),width:'min(100%, '+(width??schema.canvasWidth??canvasWidth)+'px)'}}>
    <div className={'tpl-layout tpl-root-flow tpl-flow-'+(schema.rootLayout?.direction??'column')+(schema.rootLayout?.stack===false?' tpl-keep-flow':'')}
      onClick={event=>{if(event.target===event.currentTarget)onSelectBackground?.();}}
      style={flow(schema.rootLayout,schema.rootLayout?.columns??2)}>{schema.components.map(item=>render(item))}</div>
    {backgroundUrl&&background&&<div className="tpl-proposal-background" aria-hidden="true" style={{
      backgroundImage:'url("'+backgroundUrl+'")',
      backgroundSize:background.fit==='custom'?(background.scale??100)+'% auto':background.fit??'cover',
      maskImage:'linear-gradient(to bottom, rgb(0 0 0 / '+(background.top??100)+'%), rgb(0 0 0 / '+(background.bottom??100)+'%))',
    }}/>}
    {emptyState}
  </div>;
}

