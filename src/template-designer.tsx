import {useEffect,useMemo,useRef,useState,type CSSProperties,type DragEvent,type PointerEvent,type ReactNode} from 'react';
import {Link2,Unlink2,ChevronRight,EllipsisVertical,ArrowDown,ArrowLeft,ArrowUp,Box,Copy,Archive,Lock,LockOpen,Hand,MousePointer2,Ellipsis,Check,PanelLeft,Rows2,AlignHorizontalJustifyStart,AlignHorizontalJustifyCenter,AlignHorizontalJustifyEnd,AlignHorizontalSpaceBetween,Pencil,Eye,GripVertical,LayoutGrid,Layers,Maximize,Minus,Monitor,Palette,Plus,Redo2,Save,Search,Send,Settings2,Smartphone,Trash2,Undo2,X} from 'lucide-react';
import {Amount,Drawer} from './ui';
import {Canvas,ModuleIcon,PhotoUpload} from './template-renderer';
import {amountTypes,assets,blank,cloneNode,createNode,dateTypes,exampleValues,insert,label,listTypes,mutate,photoUrl,rows,themes,tidy,totalOf,types,walk,type ComponentType,type Config,type Node,type Schema,type Scope,type TemplateRecord,type TemplateBackground,type Values} from './template-model';
import type {Member} from './domain';
import {canvasWidth,type LayoutProps,type SizeMode} from './template-layout';
import starterTemplates from '../starter-templates.json';

export type TemplateRequest=<T>(path:string,body?:object)=>Promise<T>;
const groups=Array.from(new Set(Object.values(types).map(item=>item[1])));
const libraryEntries=Object.entries(types).filter(([type])=>type!=='date-picker');
const examples=(starterTemplates as unknown as Schema[]).map(schema=>({
  ...schema,canvasWidth:schema.canvasWidth??700,components:schema.themeId==='market'?
    mutate(schema.components,'products',item=>[{...item,config:{...item.config,variant:'list'}}]):schema.components,
}));

const moduleDetails:Partial<Record<ComponentType,string>>={
  'hero-cover':'大图、标题与基本信息','image-content-list':'照片、说明与卡片','product-list':'商品、数量与单价','expense-list':'费用分类与总额',
  'date-range':'单日或往返日期','date-time':'日期与时间','location-picker':'填写地点或地址','route-map':'地图与出行地点',
  'member-picker':'从当前家庭选择','layout-container':'横向、纵向或网格',poll:'候选项与投票结果',choice:'预设与自定义选项',
};
const paletteSections=[
  {name:'基础组件',types:['hero-cover','image-content-list','text','text-area','divider','badge']},
  {name:'业务组件',types:['chart','expense-list','progress','statistic']},
  {name:'布局容器',types:['layout-container']},
  {name:'高级组件',types:['route-map','amount','product-list','choice','input','date-range','date-time','member-picker','location-picker','weather','poll']},
] satisfies {name:string;types:ComponentType[]}[];
const timestamp=(value:string)=>new Date(value).toLocaleString('zh-CN',{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
function Feedback({error,pending}:{error:string;pending?:boolean}){
  return <>{pending&&<p className="tpl-feedback" role="status">正在处理…</p>}{error&&<p className="tpl-feedback form-error" role="alert">{error}</p>}</>;
}
export function TemplateAdmin({request,members}:{request:TemplateRequest;members:Member[]}){
  const [records,setRecords]=useState<TemplateRecord[]>([]);
  const [record,setRecord]=useState<TemplateRecord>();
  const [loading,setLoading]=useState(true),[error,setError]=useState('');
  const [filter,setFilter]=useState('');
  const [section,setSection]=useState<'templates'|'components'>('templates');
  useEffect(()=>{
    let active=true;
    request<TemplateRecord[]>('template-admin').then(items=>{if(active)setRecords(items);}).catch(ex=>{if(active)setError(ex.message);})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[request]);
  async function command(data:object){
    const next=await request<TemplateRecord>('template-admin',data);
    setRecords(items=>[next,...items.filter(item=>item.id!==next.id)]);
    return next;
  }
  async function create(source?:TemplateRecord){
    setLoading(true);setError('');
    try{setRecord(await command(source?{operation:'copy',id:source.id}:{operation:'create',draft:blank()}));}
    catch(ex){setError(ex instanceof Error?ex.message:'无法创建模板。');}
    finally{setLoading(false);}
  }
  if(record)return <Designer key={record.id} record={record} records={records} switchRecord={setRecord} request={command} members={members} close={()=>setRecord(undefined)}/>;
  const matches=records.filter(item=>[item.draft.name,item.draft.category,item.draft.description].join(' ').includes(filter.trim()));
  return <section className="tpl-platform tpl-management">
    <header className="tpl-page-head"><div><h1>模板管理</h1><p>组合家庭提案模块，发布给指定家庭或账户。</p></div>
      <button type="button" className="button primary" disabled={loading} onClick={()=>void create()}><Plus size={18}/>新建模板</button></header>
    <div className="tpl-management-tools"><div className="tpl-tabs"><button type="button" aria-pressed={section==='templates'} onClick={()=>setSection('templates')}>模板列表</button>
      <button type="button" aria-pressed={section==='components'} onClick={()=>setSection('components')}>基础组件库</button></div>
      {section==='templates'&&<label className="tpl-search"><Search size={17}/><input aria-label="搜索模板" placeholder="搜索模板名称或分类" value={filter} onChange={event=>setFilter(event.currentTarget.value)}/></label>}</div>
    <Feedback error={error} pending={loading}/>
    {section==='components'?groups.map(group=><section className="tpl-palette-section" key={group}><h2>{group}</h2><div className="tpl-library-grid">
      {libraryEntries.filter(([,entry])=>entry[1]===group).map(([type,entry])=><div key={type}><ModuleIcon type={type as ComponentType} size={30}/><strong>{entry[0]}</strong><small>可在模板设计器中添加</small></div>)}
    </div></section>):<div className="tpl-record-grid">{matches.map(item=><article key={item.id}>
      <TemplateThumbnail schema={item.draft}/>
      <div className="tpl-record-body"><div className="tpl-record-title"><h2>{item.draft.name}</h2><span className="tpl-badge">{item.release?.active?'已发布':item.release?'已下架':'草稿'}</span></div>
        <p>{item.draft.description||item.draft.category}</p>
        <small>{item.draft.category} · {walk(item.draft.components).length} 个模块 · {item.release?'版本 '+item.release.version:'未发布'} · 已使用 {item.usage} 次</small>
        <small>更新于 {timestamp(item.updated)}{item.release?' · '+({all:'全部家庭',families:'指定家庭',accounts:'指定账户'}[item.release.audience]):''}</small>
        <footer><button type="button" className="button outline" onClick={()=>void create(item)}><Copy size={15}/>复制</button><button type="button" className="button primary" onClick={()=>setRecord(item)}>打开设计器</button></footer>
      </div></article>)}
    {!matches.length&&!loading&&!error&&<p className="tpl-empty">暂无匹配的模板。</p>}</div>}
  </section>;
}
export function TemplateThumbnail({schema}:{schema:Schema}){
  const cover=walk(schema.components).find(item=>item.type==='hero-cover');
  const src=photoUrl(cover?.config.assetId);
  const theme=themes[schema.themeId];
  return <div className="tpl-thumbnail" style={{background:theme.accent}}>{src&&<img src={src} alt=""/>}<span>{theme.name}</span></div>;
}

type History={past:Schema[];current:Schema;future:Schema[]};
type DesignMode='design'|'empty'|'example';
function Designer({record,records,switchRecord,request,members,close}:{record:TemplateRecord;records:TemplateRecord[];switchRecord:(record:TemplateRecord)=>void;request:(data:object)=>Promise<TemplateRecord>;members:Member[];close:()=>void}){
  const [history,setHistory]=useState<History>({past:[],current:record.draft,future:[]});
  const [meta,setMeta]=useState(record);
  const [selected,setSelected]=useState<string|undefined>(()=>walk(record.draft.components).find(item=>item.type==='layout-container'&&item.children?.some(child=>child.type==='route-map'))?.id??record.draft.components[0]?.id);
  const [mode,setMode]=useState<DesignMode>('design');
  const [exampleTheme,setExampleTheme]=useState('draft');
  const [exampleSelection,setExampleSelection]=useState<string>();
  const [testValues,setTestValues]=useState<Values>({});
  const [device,setDevice]=useState('desktop'),[query,setQuery]=useState('');
  const [tab,setTab]=useState<'content'|'style'|'layout'|'data'|'template'>('layout');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const saving=useRef(false);
  const [backgroundUploading,setBackgroundUploading]=useState(false);
  const [dialog,setDialog]=useState<'preview'|'publish'|'versions'|'viewport'>();
  const [scope,setScope]=useState<Scope>(record.release?.audience??'all');
  const [targets,setTargets]=useState(record.release?.targets.join('\n')??'');
  const [library,setLibrary]=useState<'modules'|'tree'|'pages'>('modules');
  const drag=useRef<{type?:ComponentType;id?:string;direction?:LayoutProps["direction"]}>();
  const [zoom,setZoom]=useState<number>();
  const [viewport,setViewport]=useState('1440x900');
  const [customViewport,setCustomViewport]=useState<string>();
  const [showRulers,setShowRulers]=useState(true);
  const [libraryCompact,setLibraryCompact]=useState(false);
  const [advanced,setAdvanced]=useState(false);
  const [collapsed,setCollapsed]=useState<string[]>([]);
  const [dropTarget,setDropTarget]=useState<string>();
  const [dragging,setDragging]=useState(false);
  const [dimensions,setDimensions]=useState({width:0,height:0});
  const stage=useRef<HTMLDivElement>(null);
  const resizing=useRef<{axis:'width'|'height';start:number;size:number;original:string;node:HTMLElement}>();
  const splitting=useRef<{start:number;left:number;total:number;first:HTMLElement;second:HTMLElement}>();
  const schema=history.current;
  const flat=useMemo(()=>walk(schema.components),[schema.components]);
  const active=flat.find(item=>item.id===selected);
  const exampleSchema=examples.find(item=>item.themeId===exampleTheme);
  const shownSchema=mode==='example'?(exampleSchema??(schema.components.length?schema:examples[0])):schema;
  const illustrated=mode!=='empty'&&shownSchema.themeId==='mountain';
  const shownNodes=useMemo(()=>walk(shownSchema.components),[shownSchema.components]);
  const exampleNode=shownNodes.find(node=>node.id===exampleSelection)??shownNodes.find(node=>listTypes.includes(node.type))??shownNodes[0];
  const frameWidth=device==='desktop'?(shownSchema.canvasWidth??canvasWidth):Math.min(shownSchema.canvasWidth??canvasWidth,device==='tablet'?520:375);
  const [fit,setFit]=useState(0.55);
  const [hand,setHand]=useState(false);
  const [grid,setGrid]=useState(false);
  const [appearanceCorners,setAppearanceCorners]=useState(false);
  const [guide,setGuide]=useState<{axis:'x'|'y';position:number}>();
  const [space,setSpace]=useState(false);
  const [linkedPadding,setLinkedPadding]=useState(false);
  const pan=useRef<{x:number;y:number;left:number;top:number}>();
  const zoomFactor=(zoom??Math.round(fit*100))/100;
  const adjustZoom=(delta:number)=>setZoom(Math.max(15,Math.min(200,Math.round(zoomFactor*100)+delta)));
  const [viewportWidth,viewportHeight]=(device==='narrow'?'375x812':device==='tablet'?'768x1024':viewport).split('x').map(Number);
  useEffect(()=>{
    const node=selected?stage.current?.querySelector<HTMLElement>('[data-layout-id="'+CSS.escape(selected)+'"]'):null;
    if(!node)return;
    const measure=()=>setDimensions({width:node.offsetWidth,height:node.offsetHeight});
    measure();
    const observer=new ResizeObserver(measure);observer.observe(node);
    return ()=>observer.disconnect();
  },[selected,mode]);
  useEffect(()=>{
    const region=stage.current;
    if(!region)return;
    const measure=()=>setFit(Math.max(.15,Math.min(1,(region.clientWidth-78)/viewportWidth,(region.clientHeight-80)/viewportHeight)));
    measure();
    const observer=new ResizeObserver(measure);observer.observe(region);
    return ()=>observer.disconnect();
  },[viewportWidth,viewportHeight]);
  useEffect(()=>{setZoom(undefined);setGuide(undefined);},[viewportWidth,viewportHeight]);
  useEffect(()=>{
    const region=stage.current;
    if(!region)return;
    const wheel=(event:WheelEvent)=>{
      if(!event.ctrlKey&&!event.metaKey)return;
      event.preventDefault();
      adjustZoom(event.deltaY>0?-5:5);
    };
    region.addEventListener('wheel',wheel,{passive:false});
    return ()=>region.removeEventListener('wheel',wheel);
  },[zoomFactor]);
  const dirty=JSON.stringify(schema)!==JSON.stringify(meta.draft);
  const example=useMemo(()=>exampleValues(shownSchema,members),[shownSchema,members]);
  const values=mode==='empty'?testValues:example;
  const budgetSetting=<label>预算方式<select value={schema.budgetMode??'funded'} onChange={event=>{
    const budgetMode=event.currentTarget.value==='none'?'none':undefined;
    setError('');change(old=>({...old,budgetMode}));
  }}><option value="funded">需要预算</option><option value="none">无需预算</option></select>
    {schema.budgetMode==='none'&&<small>照常发起审批，通过时不占用预备池。</small>}
  </label>;
  const testValue=(id:string,value:Values[string])=>setTestValues(current=>({...current,[id]:value}));
  const change=(apply:(old:Schema)=>Schema)=>setHistory(current=>({past:[...current.past.slice(-49),current.current],current:apply(current.current),future:[]}));
  function step(direction:'undo'|'redo'){
    setHistory(current=>{
      const prev=direction==='undo'?current.past.at(-1):current.future[0];
      if(!prev)return current;
      return direction==='undo'?{past:current.past.slice(0,-1),current:prev,future:[current.current,...current.future]}:
        {past:[...current.past,current.current],current:prev,future:current.future.slice(1)};
    });
  }
  function select(id:string){setSelected(id);if(tab==='template')setTab('layout');}
  function add(type:ComponentType,parent?:string,before?:string,direction?:LayoutProps['direction']){
    if(parent&&flat.find(node=>node.id===parent)?.config.locked)return;
    const item=createNode(type);
    if(type==='layout-container'){
      item.config.layout={direction:direction??'column',gap:12};
    }
    change(old=>({...old,components:before?mutate(old.components,before,entry=>[item,entry]):insert(old.components,parent,item),
      amountSources:amountTypes.includes(type)?[...old.amountSources,item.id]:old.amountSources}));
    select(item.id);
  }
  function move(id:string,parent?:string,before?:string){
    const item=flat.find(entry=>entry.id===id);
    if(!item||item.config.locked||flat.find(node=>node.id===parent)?.config.locked||walk([item]).some(entry=>entry.id===parent||entry.id===before))return;
    change(old=>{const remaining=mutate(old.components,id,()=>[]);
      return {...old,components:before?mutate(remaining,before,entry=>[item,entry]):insert(remaining,parent,item)};
    });
    select(id);
  }
  function shift(id:string,by:number){
    if(flat.find(item=>item.id===id)?.config.locked)return;
    function reorder(items:Node[]):Node[]{
      const index=items.findIndex(item=>item.id===id);
      if(index<0)return items.map(item=>item.children?{...item,children:reorder(item.children)}:item);
      const target=index+by;
      if(target<0||target>=items.length)return items;
      const result=[...items];const [item]=result.splice(index,1);result.splice(target,0,item);return result;
    }
    change(old=>({...old,components:reorder(old.components)}));
  }
  function remove(id:string){if(flat.find(item=>item.id===id)?.config.locked)return;change(old=>tidy({...old,components:mutate(old.components,id,()=>[])}));if(selected===id)setSelected(undefined);}
  function duplicate(item:Node){
    const next=cloneNode(item);
    change(old=>({...old,components:mutate(old.components,item.id,entry=>[entry,next])}));select(next.id);
  }
  function drop(event:DragEvent,parent?:string,before?:string){
    event.preventDefault();event.stopPropagation();const value=drag.current;drag.current=undefined;setDropTarget(undefined);
    if(value)setMode('design');
    if(value?.type)add(value.type,parent,before,value.direction);else if(value?.id)move(value.id,parent,before);
  }
  function config(patch:Partial<Config>){
    if(!active||(active.config.locked&&patch.locked===undefined))return;
    change(old=>({...old,components:mutate(old.components,active.id,item=>[{...item,config:{...item.config,...patch}}])}));
  }
  function layoutChange(patch:Partial<LayoutProps>){
    if(active)config({layout:{...active.config.layout,...patch}});
    else change(old=>({...old,rootLayout:{...old.rootLayout,...patch}}));
  }
  function selectTemplate(){
    if(mode==='design'){setSelected(undefined);setTab('template');}
  }
  function backgroundFields(){
    const background=schema.background??{};
    const image=background.photo??photoUrl(background.assetId);
    const setBackground=(patch:Partial<TemplateBackground>)=>change(old=>({...old,background:{...old.background,...patch}}));
    const opacity=(key:'top'|'bottom',caption:string)=><label>{caption}<span className="tpl-background-range">
      <input aria-label={caption} type="range" min={0} max={100} value={background[key]??100} onChange={event=>setBackground({[key]:event.currentTarget.valueAsNumber})}/>
      <output>{background[key]??100}%</output>
    </span></label>;
    return <section className="tpl-template-background-fields">
      <h3>模板背景</h3>
      {image&&<img src={image} alt="当前模板背景素材"/>}
      <label>背景素材<select value={background.assetId??''} onChange={event=>{
        const assetId=event.currentTarget.value as TemplateBackground['assetId'];
        if(assetId)setBackground({assetId,photo:undefined});
        else change(old=>({...old,background:undefined}));
      }}><option value="">{background.photo?'已上传图片':'不使用背景图'}</option>
        {Object.entries(assets).map(([key,asset])=><option key={key} value={key}>{asset.name}</option>)}
      </select></label>
      <div className="tpl-background-actions">
        <PhotoUpload full label="上传背景图" onBusy={setBackgroundUploading} onPhoto={photo=>setBackground({photo,assetId:undefined})}/>
        {image&&<button type="button" className="button outline" disabled={backgroundUploading} onClick={()=>change(old=>({...old,background:undefined}))}>移除背景</button>}
      </div>
      {image&&<>
        <label>图片大小<select value={background.fit??'cover'} onChange={event=>setBackground({fit:event.currentTarget.value as TemplateBackground['fit']})}>
          <option value="cover">铺满</option><option value="contain">完整显示</option><option value="custom">自定义宽度</option>
        </select></label>
        {background.fit==='custom'&&<label>图片宽度比例<span className="tpl-background-range">
          <input aria-label="图片宽度比例" type="range" min={25} max={300} value={background.scale??100} onChange={event=>setBackground({scale:event.currentTarget.valueAsNumber})}/>
          <output>{background.scale??100}%</output>
        </span></label>}
        {opacity('top','顶部不透明度')}{opacity('bottom','底部不透明度')}
      </>}
    </section>;
  }
  function layoutFields(){
    const settings=active?.config.layout??(!active?schema.rootLayout:undefined)??{};
    const container=!active||active.type==='layout-container';
    function number(key:keyof LayoutProps,caption:string,fallback:number|undefined,low=0,high=1600){
      const value=settings[key]??fallback;
      return <label><span>{caption}</span><input aria-label={caption} title={caption} key={String(value)} type="number" min={low} max={high} defaultValue={typeof value==='number'?value:undefined} placeholder={key==='minWidth'?'最小':key==='maxWidth'?'最大':'自动'}
        onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}
        onBlur={event=>{const n=event.currentTarget.valueAsNumber;
          if(event.currentTarget.value===''){layoutChange({[key]:undefined});return;}
          if(Number.isInteger(n)&&n>=low&&n<=high&&n!==value){
            if(linkedPadding&&key.startsWith('padding'))layoutChange({paddingTop:n,paddingRight:n,paddingBottom:n,paddingLeft:n});
            else layoutChange({[key]:n});
          }
          else if(!(Number.isInteger(n)&&n>=low&&n<=high))event.currentTarget.value=typeof value==='number'?String(value):'';
        }}/></label>;
    }
    function selectLayout(key:keyof LayoutProps,caption:string,defaultValue:string,options:Record<string,string>){
      return <label>{caption}<select aria-label={caption} value={String(settings[key]??defaultValue)} onChange={event=>layoutChange({[key]:event.currentTarget.value})}>
        {Object.entries(options).map(([value,name])=><option value={value} key={value}>{name}</option>)}</select></label>;
    }
    const sizeModes:Record<SizeMode,string>={fixed:'固定尺寸',fill:'填充',hug:'随内容',ratio:'宽高比'};
    const direction=settings.direction??(active?'grid':'column');
    const ratioChildren=active?.children;
    function columnShare(index:number){
      const children=ratioChildren??[];
      const total=children.reduce((sum,child)=>sum+(child.config.layout?.weight??1),0);
      const share=Math.round(100*(children[index]?.config.layout?.weight??1)/total);
      return <label>{index===0?'左列比例':'右列比例'}<input aria-label={index===0?'左列比例':'右列比例'} key={share} type="number" min={5} max={95} defaultValue={share} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}
        onBlur={event=>{
          const value=event.currentTarget.valueAsNumber;
          if(!Number.isInteger(value)||value<5||value>95){event.currentTarget.value=String(share);return;}
          if(value===share||!active)return;
          change(old=>({...old,components:mutate(old.components,active.id,node=>[{...node,children:node.children?.map((child,i)=>({...child,config:{...child.config,layout:{...child.config.layout,widthMode:'fill',weight:i===index?value:100-value}}}))}])}));
        }}/></label>;
    }
    function color(key:'borderColor'|'backgroundColor'|'shadowColor',caption:string,fallback:string){
      const value=settings[key]??fallback;
      return <label className="tpl-color-field" title={caption}>
        <input aria-label={caption} type="color" value={value} onChange={event=>layoutChange({[key]:event.currentTarget.value})}/>
        <span>{value.toUpperCase()}</span>
      </label>;
    }
    return <>
      {!active&&<label>画布宽度（px）<input type="number" min={360} max={1000} key={schema.canvasWidth} defaultValue={schema.canvasWidth??canvasWidth}
        onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}
        onBlur={event=>{const width=event.currentTarget.valueAsNumber;
          if(Number.isInteger(width)&&width>=360&&width<=1000)change(old=>({...old,canvasWidth:width}));
          else event.currentTarget.value=String(schema.canvasWidth??canvasWidth);
        }}/></label>}
      {container&&<details className="tpl-property-group" open><summary>布局</summary>
        <div className="tpl-property-line"><span>布局方向</span><div className="tpl-inspector-segments">
          <button type="button" aria-label="水平排列" aria-pressed={direction==='row'} onClick={()=>layoutChange({direction:'row'})}><PanelLeft size={17}/></button>
          <button type="button" aria-label="垂直排列" aria-pressed={direction==='column'} onClick={()=>layoutChange({direction:'column'})}><Rows2 size={17}/></button>
          <details className="tpl-layout-more">
            <summary aria-label="更多布局方式"><EllipsisVertical size={16}/></summary>
            <div>
              <button type="button" aria-label="网格排列" aria-pressed={direction==='grid'} onClick={event=>{layoutChange({direction:'grid'});event.currentTarget.closest('details')?.removeAttribute('open');}}><LayoutGrid size={15}/>网格</button>
              {active&&<button type="button" aria-label="折叠布局" aria-pressed={direction==='collapse'} onClick={event=>{layoutChange({direction:'collapse'});event.currentTarget.closest('details')?.removeAttribute('open');}}><Layers size={15}/>折叠</button>}
            </div>
          </details>
        </div></div>
        {(['alignItems','justifyItems'] as const).map(key=>{
          const options=key==='alignItems'?['start','center','end','stretch']:['start','center','end','between'];
          const names=key==='alignItems'?['起始对齐','居中对齐','末尾对齐','拉伸对齐']:['起始排列','居中排列','末尾排列','两端分布'];
          return <div key={key} className="tpl-property-line"><span>{key==='alignItems'?'对齐方式':'分布方式'}</span><div className="tpl-inspector-segments">
            {options.map((value,index)=>{
              const Icon=[AlignHorizontalJustifyStart,AlignHorizontalJustifyCenter,AlignHorizontalJustifyEnd,AlignHorizontalSpaceBetween][index];
              return <button type="button" key={value} title={names[index]} aria-label={names[index]} aria-pressed={(settings[key]??'start')===value} onClick={()=>layoutChange({[key]:value})}><Icon size={17}/></button>;
            })}
          </div></div>;
        })}
        {(settings.direction??(active?'grid':'column'))==='grid'&&number('columns','网格列数',active?.config.columns??2,1,6)}
        {number('gap','组件间距（px）',8,0,96)}
        {direction==='row'&&ratioChildren?.length===2&&<div className="tpl-property-line tpl-column-ratio"><span>列宽比例</span><div className="tpl-property-pair">{columnShare(0)}{columnShare(1)}</div></div>}
      </details>}
      {active&&<details className="tpl-property-group" open><summary>尺寸</summary>
        <div className="tpl-property-line"><span>宽高模式</span><div className="tpl-property-pair">{selectLayout('widthMode','宽度模式','fill',sizeModes)}{selectLayout('heightMode','高度模式','hug',sizeModes)}</div></div>
        <div className="tpl-property-line tpl-current-dimensions"><span>实际尺寸</span><output>{dimensions.width} × {dimensions.height} px</output></div>
        <div className="tpl-layout-field-pair">
          {settings.widthMode==='fixed'&&number('width','宽度（px）',240,24)}
          {settings.heightMode==='fixed'&&number('height','高度（px）',160,24)}
          {settings.widthMode==='fill'&&number('weight','横向填充权重',1,1,100)}
        </div>
        {(settings.widthMode==='ratio'||settings.heightMode==='ratio')&&<div className="tpl-layout-field-pair">{number('aspectWidth','比例宽',16,1,100)}{number('aspectHeight','比例高',9,1,100)}</div>}
        <div className="tpl-property-line"><span>宽度限制</span><div className="tpl-property-pair">{number('minWidth','最小宽度',undefined)}{number('maxWidth','最大宽度',undefined,24)}</div></div>
      </details>}
      {active&&<details className="tpl-property-group" open><summary>外观</summary>
        <div className="tpl-property-line"><span>圆角</span><div className="tpl-property-pair">
          {number('cornerRadius','圆角（px）',0,0,48)}
          <button type="button" className="tpl-property-button" aria-pressed={appearanceCorners} onClick={()=>setAppearanceCorners(value=>!value)}>独立四角</button>
        </div></div>
        {appearanceCorners&&<div className="tpl-layout-field-pair">{number('cornerTopLeft','左上',settings.cornerRadius,0,48)}{number('cornerTopRight','右上',settings.cornerRadius,0,48)}{number('cornerBottomLeft','左下',settings.cornerRadius,0,48)}{number('cornerBottomRight','右下',settings.cornerRadius,0,48)}</div>}
        <div className="tpl-property-line"><span>边框</span><div className="tpl-property-pair">{number('borderWidth','边框（px）',0,0,12)}{color('borderColor','边框颜色','#e5e7eb')}</div></div>
        <div className="tpl-property-line"><span>背景</span><div className="tpl-property-pair">{color('backgroundColor','背景颜色','#ffffff')}{number('backgroundOpacity','背景透明度（%）',settings.backgroundColor?100:0,0,100)}</div></div>
        <label className="tpl-switch"><span>阴影</span><input type="checkbox" checked={settings.shadow===true} onChange={event=>layoutChange({shadow:event.currentTarget.checked})}/></label>
        {settings.shadow&&<div className="tpl-layout-field-pair">{number('shadowX','水平偏移',0,-40,40)}{number('shadowY','垂直偏移',3,-40,40)}{number('shadowBlur','模糊',10,0,80)}{number('shadowSpread','扩散',0,-20,30)}
          <label>阴影颜色<input type="color" value={settings.shadowColor??'#dcd9e8'} onChange={event=>layoutChange({shadowColor:event.currentTarget.value})}/></label></div>}
      </details>}
      <details className="tpl-property-group" open><summary>内边距</summary><div className="tpl-box-model">
        {number('paddingTop','上',0,0,96)}{number('paddingRight','右',0,0,96)}{number('paddingBottom','下',0,0,96)}{number('paddingLeft','左',0,0,96)}
        <span className="tpl-padding-content" aria-hidden="true">内容区域</span>
        <button type="button" className="tpl-property-button tpl-padding-link" title="联动四边" aria-label="联动四边" aria-pressed={linkedPadding} onClick={()=>setLinkedPadding(value=>!value)}>{linkedPadding?<Link2 size={16}/>:<Unlink2 size={16}/>}</button>
      </div></details>
      <details className="tpl-property-group tpl-advanced-layout"><summary>高级布局</summary>
        {container&&<details className="tpl-layout-compact tpl-narrow-layout"><summary>窄窗布局</summary><label className="tpl-check">窄窗上下排列<input type="checkbox" checked={settings.stack!==false} onChange={event=>layoutChange({stack:event.currentTarget.checked})}/></label></details>}
        {active&&<details className="tpl-layout-compact tpl-height-limits"><summary>高度限制</summary>{number('minHeight','最小高度',undefined)}{number('maxHeight','最大高度',undefined,24)}</details>}
      </details>
    </>;
  }
  async function persist(operation:'save'|'publish'|'archive'|'restore',version?:number){
    if(saving.current||backgroundUploading)return;
    saving.current=true;
    setBusy(true);setError('');setNotice('');
    try{
      const next=await request({operation,id:meta.id,revision:meta.revision,draft:tidy(schema),version,audience:scope,targets:targets.split(/[\s,，]+/).filter(Boolean)});
      setMeta(next);
      if(operation==='restore')change(()=>next.draft);
      if(operation==='save'||operation==='publish')setHistory(current=>current.current===schema?{...current,current:next.draft}:current);
      if(operation!=='save')setDialog(undefined);
      setNotice(operation==='publish'?'模板已发布':operation==='archive'?'模板已下架':operation==='restore'?'历史版本已复制到草稿':'草稿已保存');
    }catch(ex){setError(ex instanceof Error?ex.message:'保存失败。');}
    finally{saving.current=false;setBusy(false);}
  }
  useEffect(()=>{
    if(!dirty||busy||dialog||error||!schema.name.trim()||!schema.category.trim())return;
    const timer=window.setTimeout(()=>void persist('save'),3000);
    return ()=>window.clearTimeout(timer);
  },[schema,dirty,busy,dialog,error]);
  function back(){
    if(!dirty||window.confirm('当前还有未保存的模板修改，确定离开？'))close();
  }
  function indicator(item:Node,parent?:string){
    return {onDragOver:(event:DragEvent)=>{event.preventDefault();event.stopPropagation();setDropTarget(item.id);},
      onDragLeave:()=>setDropTarget(current=>current===item.id?undefined:current),onDrop:(event:DragEvent)=>drop(event,parent,item.id)};
  }
  function tree(items:Node[],parent?:string):ReactNode{
    return <ul className="tpl-tree">{items.map(item=><li key={item.id} className={dropTarget===item.id?'tpl-layer-drop':undefined}>
      <div className="tpl-layer-row">
        {item.children&&<button type="button" className="tpl-layer-disclosure" aria-label={'展开或折叠 '+label(item)} aria-expanded={!collapsed.includes(item.id)}
          onClick={()=>setCollapsed(old=>old.includes(item.id)?old.filter(id=>id!==item.id):[...old,item.id])}>{collapsed.includes(item.id)?'▸':'▾'}</button>}
        <button type="button" aria-pressed={selected===item.id} {...indicator(item,parent)}
          draggable={!item.config.locked} onDragStart={event=>{event.dataTransfer.setData('text/plain',item.id);drag.current={id:item.id};}} onDragEnd={()=>{drag.current=undefined;setDropTarget(undefined);}} onClick={()=>{
            select(item.id);setMode('design');requestAnimationFrame(()=>stage.current?.querySelector('[data-layout-id="'+CSS.escape(item.id)+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'}));
          }}><GripVertical size={15}/><ModuleIcon type={item.type} size={15}/>{label(item)}</button>
        <button type="button" className="tpl-layer-lock" aria-label={(item.config.locked?'解锁 ':'锁定 ')+label(item)} onClick={()=>change(old=>({...old,components:mutate(old.components,item.id,node=>[{...node,config:{...node.config,locked:!node.config.locked}}])}))}>{item.config.locked?<Lock size={14}/>:<LockOpen size={14}/>}</button>
        {item.children&&<button type="button" aria-label={'拖入 '+label(item)} title="拖入容器" onDragOver={event=>event.preventDefault()} onDrop={event=>drop(event,item.id)}>＋</button>}
      </div>{item.children&&!collapsed.includes(item.id)&&tree(item.children,item.id)}</li>)}</ul>;
  }
  function resizeHandle(axis:'width'|'height',edge:'start'|'end'='end'){
    function next(event:PointerEvent<HTMLButtonElement>){
      const dragSize=resizing.current;
      if(!dragSize)return;
      return Math.max(24,Math.min(1600,Math.round(dragSize.size+((axis==='width'?event.clientX:event.clientY)-dragSize.start)*(edge==='start'?-1:1)/zoomFactor)));
    }
    return <button type="button" className={'tpl-resize tpl-resize-'+axis+(edge==='start'?' tpl-resize-start':'')} aria-label={(axis==='width'?'拖动调整宽度':'拖动调整高度')+(edge==='start'?'（起边）':'')}
      onPointerDown={event=>{const node=event.currentTarget.closest<HTMLElement>('.tpl-node');if(!node)return;
        event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);
        resizing.current={axis,start:axis==='width'?event.clientX:event.clientY,size:axis==='width'?node.offsetWidth:node.offsetHeight,original:node.style[axis],node};}}
      onPointerMove={event=>{const size=next(event);if(size!==undefined&&resizing.current)resizing.current.node.style[axis]=size+'px';}}
      onPointerUp={event=>{const size=next(event),activeResize=resizing.current;resizing.current=undefined;
        if(activeResize&&size!==undefined){activeResize.node.style[axis]=activeResize.original;if(size!==activeResize.size)layoutChange({[axis]:size,[axis+'Mode']:'fixed'});}}}
      onPointerCancel={()=>{const current=resizing.current;resizing.current=undefined;if(current)current.node.style[current.axis]=current.original;}}/>;
  }
  function decorate(item:Node,rendered:ReactNode,parent?:string){
    const enclosing=parent?flat.find(node=>node.id===parent):undefined;
    const siblings=enclosing?.children??schema.components;
    const sibling=siblings[siblings.findIndex(node=>node.id===item.id)+1];
    const horizontal=(parent?enclosing?.config.layout?.direction:schema.rootLayout?.direction)==='row';
    const split=horizontal&&sibling&&(!item.config.layout?.widthMode||item.config.layout.widthMode==='fill')&&
      (!sibling.config.layout?.widthMode||sibling.config.layout.widthMode==='fill');
    return <div className={'tpl-design-node'+(selected===item.id?' selected':'')} onClick={event=>{event.stopPropagation();select(item.id);}}>
      <div className={'tpl-insert-line'+(dropTarget===item.id?' active':'')} aria-label={'插入到 '+label(item)+' 前'} {...indicator(item,parent)}/>
      <div className="tpl-design-controls">
        <button type="button" className="tpl-node-label" draggable={!item.config.locked} onDragStart={event=>{event.dataTransfer.setData('text/plain',item.id);drag.current={id:item.id};}}
          onDragEnd={()=>{drag.current=undefined;}} onClick={()=>select(item.id)}><GripVertical size={14}/>{label(item)}</button>
        <div className="tpl-floating-actions"><button type="button" aria-label={'上移 '+label(item)} onClick={()=>shift(item.id,-1)}><ArrowUp size={14}/></button>
          <button type="button" aria-label={'下移 '+label(item)} onClick={()=>shift(item.id,1)}><ArrowDown size={14}/></button>
          <button type="button" aria-label={'复制 '+label(item)} onClick={()=>duplicate(item)}><Copy size={14}/></button>
          <button type="button" aria-label={'删除 '+label(item)} onClick={event=>{event.stopPropagation();remove(item.id);}}><Trash2 size={14}/></button><button type="button" aria-label="编辑组件属性" onClick={()=>setTab('layout')}><Settings2 size={15}/></button></div>
      </div><div className="tpl-design-content">{rendered}</div>
      {selected===item.id&&<><output className="tpl-dimension-badge">{dimensions.width} × {dimensions.height}</output>{!item.config.locked&&<>{resizeHandle('width')}{resizeHandle('height')}{resizeHandle('width','start')}{resizeHandle('height','start')}</>}{['tl','tr','bl','br'].map(corner=><i aria-hidden="true" className={'tpl-selection-corner '+corner} key={corner}/>)}</>}
      {split&&<button type="button" className="tpl-column-divider" aria-label={'调整 '+label(item)+' 和 '+label(sibling)+' 的比例'}
        onPointerDown={event=>{
          const first=event.currentTarget.closest<HTMLElement>('.tpl-node'),second=first?.nextElementSibling;
          if(!first||!(second instanceof HTMLElement)||getComputedStyle(first.parentElement!).flexDirection!=='row')return;
          event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);
          splitting.current={start:event.clientX,left:first.offsetWidth,total:first.offsetWidth+second.offsetWidth,first,second};
        }}
        onPointerMove={event=>{const value=splitting.current;if(!value)return;
          const share=Math.max(5,Math.min(95,Math.round(100*(value.left+(event.clientX-value.start)/zoomFactor)/value.total)));
          value.first.style.flexGrow=String(share);value.second.style.flexGrow=String(100-share);
        }}
        onPointerCancel={()=>{const value=splitting.current;splitting.current=undefined;if(value){
          value.first.style.flexGrow=String(item.config.layout?.weight??'');value.second.style.flexGrow=String(sibling.config.layout?.weight??'');
        }}}
        onPointerUp={()=>{const value=splitting.current;splitting.current=undefined;if(!value)return;
          const share=Math.max(5,Math.min(95,Math.round(100*value.first.offsetWidth/value.total)));
          const weighted=(node:Node,weight:number)=>({...node,config:{...node.config,layout:{...node.config.layout,widthMode:'fill' as const,weight}}});
          change(old=>({...old,components:mutate(mutate(old.components,item.id,node=>[weighted(node,share)]),sibling.id,node=>[weighted(node,100-share)])}));
        }}/>}
    </div>;
  }
  const textSetting=(key:'label'|'title'|'subtitle'|'tag'|'text'|'placeholder'|'mapAddress',caption:string,maxLength:number)=>
    <label>{caption}<input value={active?.config[key]??''} maxLength={maxLength} onChange={event=>config({[key]:event.currentTarget.value})}/></label>;
  const checkSetting=(key:'required'|'expandable'|'allowTitleEdit'|'allowImageUpload'|'showDescription'|'inputOnly',caption:string,initial=false)=>
    <label className="tpl-check"><span>{caption}</span><input type="checkbox" checked={active?.config[key]??initial} onChange={event=>config({[key]:event.currentTarget.checked})}/></label>;
  const binding=(key:'dateRef'|'locationRef'|'originRef'|'destinationRef'|'optionsRef'|'metaDate'|'metaPlace'|'metaMembers'|'metricRef',caption:string,allowed:ComponentType[])=>
    <label>{caption}<select value={active?.config[key]??''} onChange={event=>config({[key]:event.currentTarget.value||undefined})}>
      <option value="">未绑定</option>{flat.filter(item=>allowed.includes(item.type)).map(item=><option key={item.id} value={item.id}>{label(item)}</option>)}</select></label>;
  function contentFields(item:Node){
    const kind=item.type;
    return <>{textSetting('label','模块名称',80)}
      {(kind==='hero-cover'||kind==='text')&&textSetting('title','主标题',100)}
      {kind==='hero-cover'&&<>{textSetting('subtitle','副标题',180)}{textSetting('tag','标签',40)}
        <label>封面素材<select value={item.config.assetId??''} onChange={event=>config({assetId:(event.currentTarget.value||undefined) as Config['assetId']})}>
          <option value="">无图片</option>{Object.entries(assets).map(([key,value])=><option value={key} key={key}>{value.name}</option>)}</select></label>
        {item.config.assetId&&<img className="tpl-inspector-photo" src={photoUrl(item.config.assetId)} alt="封面素材"/>}
        {checkSetting('allowTitleEdit','允许填写人编辑标题')}{checkSetting('allowImageUpload','允许填写人上传封面')}</>}
      {kind==='text'&&<label>正文<textarea maxLength={1000} value={item.config.text??''} onChange={event=>config({text:event.currentTarget.value})}/></label>}
      {(kind==='input'||kind==='text-area')&&textSetting('placeholder','输入提示',120)}
      {kind==='route-map'&&textSetting('mapAddress','默认地址（可选）',100)}
      {kind==='choice'&&<label>下拉选项（逗号分隔）<input defaultValue={item.config.options?.join('，')??''} key={item.id} onBlur={event=>config({options:event.currentTarget.value.split(/[,，]/).map(s=>s.trim()).filter(Boolean)})}/></label>}
      {kind==='badge'&&<label>标签文字<input maxLength={80} value={item.config.text??''} onChange={event=>config({text:event.currentTarget.value})}/></label>}
      {['input','text-area','choice','amount','date-picker','date-time','date-range','member-picker','location-picker','image-content-list','product-list','expense-list'].includes(kind)&&checkSetting('required','填写时必填')}</>;
  }
  function styleFields(item:Node){
    const kind=item.type;
    const number=(key:'height'|'radius'|'columns'|'previewCount'|'maxItems',caption:string,min:number,max:number,initial:number)=>
      <label>{caption}<input type="number" min={min} max={max} value={item.config[key]??initial} onChange={event=>{
        const value=event.currentTarget.valueAsNumber;if(Number.isInteger(value)&&value>=min&&value<=max)config({[key]:value});
      }}/></label>;
    return <>{kind==='hero-cover'&&<>{number('height','封面高度',140,300,200)}{number('radius','图片圆角',1,24,15)}
      <label>文字位置<select value={item.config.align??'left'} onChange={event=>config({align:event.currentTarget.value as Config['align']})}><option value="left">左侧</option><option value="center">居中</option><option value="bottom">底部</option></select></label></>}
      {['layout-container','image-content-list','product-list'].includes(kind)&&number('columns','显示列数',1,4,kind==='layout-container'?2:3)}
      {kind==='layout-container'&&checkSetting('inputOnly','仅在填写时显示',false)}
      {kind==='layout-container'&&<label>列宽比（例如 1:2）<input defaultValue={item.config.ratio?.join(':')??''} key={item.id} onBlur={event=>{
        const value=event.currentTarget.value;config({ratio:value?value.split(':').map(Number):undefined});
      }}/></label>}
      {['image-content-list','product-list','expense-list'].includes(kind)&&<>
        <label>显示方式<select value={item.config.variant??(kind==='expense-list'?'list':'cards')} onChange={event=>config({variant:event.currentTarget.value as Config['variant']})}><option value="cards">卡片</option><option value="list">列表</option><option value="scroll">横向滚动</option></select></label>
        {number('previewCount','摘要显示条数',1,10,kind==='image-content-list'?3:4)}{number('maxItems','最大条数',1,30,30)}
        {checkSetting('expandable','允许展开详情',true)}{checkSetting('showDescription','显示说明',true)}</>}
    </>;
  }
  function dataFields(item:Node){
    const kind=item.type;
    const parent=flat.find(entry=>entry.children?.some(child=>child.id===item.id));
    return <><label>所属布局<select value={parent?.id??''} onChange={event=>move(item.id,event.currentTarget.value||undefined)}>
      <option value="">主画布</option>{flat.filter(entry=>entry.type==='layout-container'&&!walk([item]).some(descendant=>entry.id===descendant.id)).map(entry=><option key={entry.id} value={entry.id}>{label(entry)}</option>)}</select></label>
      {amountTypes.includes(kind)&&<label className="tpl-check">计入申请总额<input type="checkbox" disabled={schema.budgetMode==='none'} checked={schema.budgetMode!=='none'&&schema.amountSources.includes(item.id)} onChange={event=>{
        const checked=event.currentTarget.checked;change(old=>({...old,amountSources:checked?[...old.amountSources,item.id]:old.amountSources.filter(id=>id!==item.id)}));
      }}/></label>}
      {kind==='chart'&&<label>数据序列（用逗号分隔）<input key={item.id+String(item.config.series)} defaultValue={item.config.series?.join(', ')} onBlur={event=>{
        const input=event.currentTarget.value.trim();
        const entries=input?input.split(/[,，]/).map(value=>Number(value.trim())):[];
        if(entries.length<=20&&entries.every(value=>Number.isFinite(value)&&value>=0&&value<=1000000))config({series:entries});
        else event.currentTarget.value=item.config.series?.join(', ')??'';
      }}/></label>}
      {(kind==='progress'||kind==='statistic')&&<>
        {binding('metricRef','绑定金额字段',['amount'])}
        <label>{kind==='progress'?'默认百分比':'默认数值'}<input type="number" min={0} max={kind==='progress'?100:1000000} defaultValue={item.config.metric} key={item.id+String(item.config.metric)} onBlur={event=>{
          const value=event.currentTarget.valueAsNumber;
          if(event.currentTarget.value==='')config({metric:undefined});
          else if(Number.isFinite(value)&&value>=0&&value<=(kind==='progress'?100:1000000))config({metric:value});
          else event.currentTarget.value=String(item.config.metric??'');
        }}/></label>
      </>}
      {kind==='hero-cover'&&<>{binding('metaDate','封面日期',dateTypes)}{binding('metaPlace','封面地点',['location-picker'])}{binding('metaMembers','封面成员',['member-picker'])}</>}
      {kind==='route-map'&&<>{binding('originRef','起点',['location-picker'])}{binding('destinationRef','目的地',['location-picker'])}</>}
      {kind==='weather'&&<>{binding('dateRef','天气日期',dateTypes)}{binding('locationRef','天气地点',['location-picker'])}</>}
      {kind==='poll'&&<>
        {binding('optionsRef','候选清单',['image-content-list'])}
        {!item.config.optionsRef&&<label>候选项（每行一个）<textarea key={item.id} maxLength={1200} rows={4} placeholder={'例如：\n周六上午\n周日下午'} defaultValue={item.config.options?.join('\n')??''} onBlur={event=>{
          const options=[...new Set(event.currentTarget.value.split(/\r?\n/).map(value=>value.trim()).filter(Boolean))].slice(0,20).map(value=>value.slice(0,60));
          if(options.join('\n')!==(item.config.options??[]).join('\n'))config({options});
        }}/></label>}
      </>}</>;
  }
  const samplePicker=<label className="tpl-example-picker"><span>示例主题</span><select value={exampleTheme==='draft'&&!schema.components.length?'mountain':exampleTheme} onChange={event=>{setExampleTheme(event.currentTarget.value);setExampleSelection(undefined);}}>
    {schema.components.length>0&&<option value="draft">当前模板</option>}
    {examples.map(item=><option key={item.themeId} value={item.themeId}>{item.name}</option>)}
  </select></label>;
  useEffect(()=>{
    function keyboard(event:KeyboardEvent){
      const typing=(event.target as HTMLElement|null)?.closest('input,textarea,select,[contenteditable=true]');
      const modifier=event.ctrlKey||event.metaKey;
      const key=event.key.toLowerCase();
      if(modifier&&key==='s'){event.preventDefault();void persist('save');return;}
      if(modifier&&key==='k'){
        event.preventDefault();setLibrary('modules');
        requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.tpl-reference-editor .tpl-search input')?.focus());
        return;
      }
      if(typing||dialog)return;
      if(modifier&&key==='z'){event.preventDefault();step(event.shiftKey?'redo':'undo');}
      else if(modifier&&key==='d'&&active){event.preventDefault();duplicate(active);}
      else if(key==='escape')setSelected(undefined);
      else if(key==='delete'&&active){event.preventDefault();remove(active.id);}
      else if(key===' '){event.preventDefault();setSpace(true);}
      else if(active&&(key==='arrowup'||key==='arrowdown')){event.preventDefault();shift(active.id,key==='arrowup'?-1:1);}
    }
    const release=(event:KeyboardEvent)=>{if(event.key===' ')setSpace(false);};
    const blur=()=>setSpace(false);
    window.addEventListener('keydown',keyboard);window.addEventListener('keyup',release);window.addEventListener('blur',blur);
    return ()=>{window.removeEventListener('keydown',keyboard);window.removeEventListener('keyup',release);window.removeEventListener('blur',blur);};
  });
  return <section className="tpl-platform tpl-editor tpl-workbench tpl-reference-editor" data-compact={libraryCompact} data-device={device} data-dragging={dragging} onDragStartCapture={()=>setDragging(true)} onDragEndCapture={()=>{setDragging(false);setDropTarget(undefined);}}><header className="tpl-editor-toolbar">
    <button type="button" className="tpl-editor-brand" aria-label="返回模板中心" onClick={back}><Box size={30}/></button>
    <div className="tpl-editor-title"><h1>家有余 · 模板设计器</h1></div>
    <select className="tpl-document-name" aria-label="切换模板" value={meta.id} onChange={event=>{
      const target=records.find(item=>item.id===event.currentTarget.value);
      if(target&&(!dirty||window.confirm('当前修改尚未保存，确定切换模板？')))switchRecord(target);
    }}>{records.map(item=><option key={item.id} value={item.id}>{item.id===meta.id?schema.name:item.draft.name}</option>)}</select>
    <span className="tpl-document-state" role={notice&&!busy&&!dirty?'status':undefined}><Check size={15}/>{busy?'正在保存…':error?'保存失败':dirty?'未保存':notice||(meta.release?.active?'已发布 · v'+meta.release.version:'已保存 '+new Date(meta.updated).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}))}</span>
    <div className="tpl-editor-actions">
      <button type="button" className="button outline" disabled={!history.past.length} aria-label="撤销" onClick={()=>step('undo')}><Undo2 size={20}/></button><button type="button" className="button outline" disabled={!history.future.length} aria-label="重做" onClick={()=>step('redo')}><Redo2 size={20}/></button>
      <button type="button" className="button outline" onClick={()=>setDialog('preview')}><Eye size={16}/>预览</button>
      <button type="button" className="button outline" disabled={busy||backgroundUploading} onClick={()=>void persist('save')}><Save size={16}/>保存</button>
      <button type="button" className="button primary" disabled={busy||backgroundUploading} onClick={()=>{setError('');setDialog('publish');}}><Send size={16}/>发布</button>
    </div>
  </header>
  {!dialog&&<Feedback error={error}/>}
  <div className="tpl-editor-grid">
    <nav className="tpl-reference-rail" aria-label="设计器导航">
      <button type="button" aria-pressed={mode==='design'&&tab!=='data'&&tab!=='template'} onClick={()=>{setMode('design');setLibrary('modules');setTab('layout');}}><Pencil size={22}/>设计</button>
      <button type="button" aria-label="返回模板列表" onClick={back}><LayoutGrid size={22}/>模板</button>
      <button type="button" aria-pressed={tab==='data'} onClick={()=>{setLibrary('modules');setQuery('图片');}}><Archive size={22}/>素材</button>
      <button type="button" aria-label="模板设置" aria-pressed={tab==='template'} onClick={()=>{setMode('design');setTab('template');}}><Settings2 size={23}/>设置</button>
      <button type="button" className="tpl-rail-collapse" aria-label={libraryCompact?'展开组件库':'收起组件库'} onClick={()=>setLibraryCompact(value=>!value)}>{libraryCompact?'»':'«'}</button>
    </nav>
    <aside className="tpl-palette" aria-label="基础组件库">
      <div className="tpl-tabs"><button type="button" aria-label="基础模块" aria-pressed={library==='modules'} onClick={()=>setLibrary('modules')}>组件</button><button type="button" aria-label="结构树" aria-pressed={library==='tree'} onClick={()=>setLibrary('tree')}>图层</button><button type="button" aria-pressed={library==='pages'} onClick={()=>setLibrary('pages')}>页面</button></div>
      {library==='pages'?<button type="button" className="tpl-layer-root" onClick={()=>{setSelected(undefined);setTab('layout');}}>提案画布</button>:library==='tree'?<><button type="button" className="tpl-layer-root" onClick={()=>{setSelected(undefined);setTab('layout');}}
        onDragOver={event=>event.preventDefault()} onDrop={event=>drop(event)}>提案画布 · {schema.canvasWidth??canvasWidth}px</button>{tree(schema.components)}<div className="tpl-layer-system">系统审批操作栏</div></>:<>
        <label className="tpl-search"><Search size={16}/><input aria-label="搜索模块" placeholder="搜索组件…" value={query} onChange={event=>setQuery(event.currentTarget.value)}/><kbd>Ctrl K</kbd></label>
        {paletteSections.map(({name,types:kinds})=>{
          const options=kinds.filter(kind=>types[kind][0].includes(query.trim()));
          const expanded=name!=='高级组件'||advanced||Boolean(query.trim());
          return options.length>0&&<section key={name} className="tpl-palette-section" data-group={name}>
            <h3>{name==='高级组件'?<button type="button" className="text-button" onClick={()=>setAdvanced(value=>!value)} aria-expanded={expanded}>{expanded?'⌄':'›'} 高级组件</button>:<>⌄　{name}</>}</h3>
            {expanded&&<div className="tpl-palette-options">{options.map(kind=>{
              const caption=types[kind][0];
              const displayNames:Partial<Record<ComponentType,string>>={'image-content-list':'图片画廊',text:'图文卡片','text-area':'文本'};
              const tile=(title:string,direction?:LayoutProps['direction'])=><button type="button" key={title} aria-label={title} draggable onDragStart={event=>{
                event.dataTransfer.setData('text/plain',kind);drag.current={type:kind,direction};
              }} onDragEnd={()=>{drag.current=undefined;}} onClick={()=>{add(kind,active?.type==='layout-container'?active.id:undefined,undefined,direction);setMode('design');}}>
                <i>{direction==='row'?<PanelLeft size={28}/>:direction==='column'?<Rows2 size={28}/>:<ModuleIcon type={kind} size={28}/>}</i>
                <span><strong>{displayNames[kind]??title}</strong></span></button>;
              return kind==='layout-container'?<div className="tpl-palette-layout-tiles" key={kind}>
                {tile('水平布局','row')}{tile('垂直布局','column')}{tile('网格布局','grid')}
              </div>:tile(caption);
            })}</div>}</section>;
        })}</>}
    </aside>
    <div className="tpl-stage" onDragOver={event=>event.preventDefault()} onDrop={event=>drop(event)}>
      <div className="tpl-stage-toolbar">
        <div className="tpl-device-toggle" role="group" aria-label="预览设备">
          <button type="button" aria-label="桌面端" aria-pressed={device==='desktop'} onClick={()=>setDevice('desktop')}><Monitor size={18}/>Web</button>
          <button type="button" aria-label="手机端" aria-pressed={device==='narrow'} onClick={()=>setDevice('narrow')}><Smartphone size={18}/>手机</button>
          <button type="button" aria-label="平板预览" aria-pressed={device==='tablet'} onClick={()=>setDevice('tablet')}><Plus size={17}/></button>
        </div>
        <label className="tpl-viewport-select">画布尺寸<select aria-label="画布尺寸" value={device==='desktop'?viewport:device==='narrow'?'375x812':'768x1024'} onChange={event=>{
          const size=event.currentTarget.value;
          if(size==='custom'){setDialog('viewport');return;}
          if(size==='375x812')setDevice('narrow');
          else if(size==='768x1024')setDevice('tablet');
          else{setViewport(size);setDevice('desktop');}
        }}><option value="1440x900">1440 × 900 (16:10)</option><option value="1920x1080">1920 × 1080 (16:9)</option><option value="1366x768">1366 × 768</option><option value="375x812">375 × 812</option><option value="768x1024">768 × 1024</option>{customViewport&&<option value={customViewport}>{customViewport.replace('x',' × ')}</option>}<option value="custom">自定义尺寸…</option></select></label>
        <div className="tpl-reference-zoom">
          <button type="button" aria-label="缩小" onClick={()=>adjustZoom(-5)}><Minus size={16}/></button>
          <input aria-label="画布缩放" key={zoomFactor} defaultValue={Math.round(zoomFactor*100)+'%'} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}} onBlur={event=>{
            const value=parseInt(event.currentTarget.value,10);
            if(Number.isFinite(value))setZoom(Math.max(15,Math.min(200,value)));
            event.currentTarget.value=Math.round((Number.isFinite(value)?Math.max(15,Math.min(200,value))/100:zoomFactor)*100)+'%';
          }}/>
          <button type="button" aria-label="放大" onClick={()=>adjustZoom(5)}><Plus size={16}/></button>
        </div>
        <div className="tpl-stage-tools">
          <button type="button" aria-label="抓手工具" aria-pressed={hand} onClick={()=>setHand(true)}><Hand size={18}/></button>
          <button type="button" aria-label="选择工具" aria-pressed={!hand} onClick={()=>setHand(false)}><MousePointer2 size={18}/></button>
          <button type="button" aria-label="适应画布" onClick={()=>{setZoom(undefined);stage.current?.scrollTo(0,0);}}><Maximize size={18}/></button>
          <button type="button" aria-label="网格" aria-pressed={grid} onClick={()=>setGrid(value=>!value)}><LayoutGrid size={18}/></button>
          <details className="tpl-stage-menu"><summary aria-label="更多画布设置"><Ellipsis size={20}/></summary><div>
            <button type="button" aria-pressed={showRulers} onClick={()=>setShowRulers(value=>!value)}>显示标尺</button>
            <button type="button" className="tpl-frame-size" onClick={event=>{setSelected(undefined);setTab('layout');event.currentTarget.closest('details')?.removeAttribute('open');}} aria-label={frameWidth+'px'}>提案宽度 · {frameWidth} px</button>
            {([['design','结构'],['empty','空白'],['example','示例']] as const).map(([val,title])=><button key={val} type="button" aria-pressed={mode===val} onClick={event=>{if(val==='empty'&&mode!==val)setTestValues({});setMode(val);event.currentTarget.closest('details')?.removeAttribute('open');}}>{title}</button>)}
          </div></details>
        </div>
      </div>
      {mode==='example'&&<div className="tpl-preview-context"><span>示例预览 · {shownSchema.name}</span>{samplePicker}</div>}
      <div className="tpl-stage-inner" ref={stage} data-hand={hand||space} onPointerDown={event=>{
        if(!(hand||space)||event.button!==0)return;
        const region=event.currentTarget;
        region.setPointerCapture(event.pointerId);
        pan.current={x:event.clientX,y:event.clientY,left:region.scrollLeft,top:region.scrollTop};
      }} onPointerMove={event=>{
        if(!pan.current)return;
        const region=event.currentTarget;
        region.scrollLeft=pan.current.left+pan.current.x-event.clientX;
        region.scrollTop=pan.current.top+pan.current.y-event.clientY;
      }} onLostPointerCapture={()=>{pan.current=undefined;}}>
        <div className="tpl-reference-board" style={{width:viewportWidth*zoomFactor}}>
          {showRulers&&(['x','y'] as const).map(axis=>{
            const length=axis==='x'?viewportWidth:viewportHeight;
            const step=axis==='x'?200:100;
            const ticks=[...Array.from({length:Math.ceil(length/step)},(_,index)=>index*step).filter(value=>length-value>=step*.35),length];
            return <div key={axis} className={'tpl-ruler tpl-ruler-'+axis} aria-label={axis==='x'?'水平标尺':'垂直标尺'} style={{'--ruler-tick':10*zoomFactor+'px'} as CSSProperties} onPointerDown={event=>{
              if(event.button!==0)return;
              event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);
            }} onPointerUp={event=>{
              const surface=event.currentTarget.parentElement?.querySelector('.tpl-browser-viewport')?.getBoundingClientRect();
              if(!surface)return;
              const position=(axis==='x'?event.clientX-surface.left:event.clientY-surface.top)/zoomFactor;
              if(position>=0&&position<=length)setGuide({axis,position});
            }}>{ticks.map(tick=><span key={tick} style={axis==='x'?{left:tick*zoomFactor}:{top:tick*zoomFactor}}>{tick.toLocaleString('en-US')}</span>)}</div>;
          })}
          <div className="tpl-browser-window">
          {device!=='narrow'&&<div className="tpl-browser-chrome" aria-hidden="true"><i/><i/><i/></div>}
          <div className="tpl-browser-viewport" data-grid={grid} style={{height:viewportHeight*zoomFactor}} onClick={event=>{if(event.target===event.currentTarget)selectTemplate();}}>
          {selected&&mode==='design'&&<div className="tpl-guide tpl-guide-x" style={{left:(guide?.axis==='x'?guide.position:viewportWidth/2)*zoomFactor}}/>}
          {(guide?.axis==='y'||selected&&mode==='design')&&<div className="tpl-guide tpl-guide-y" style={{top:(guide?.axis==='y'?guide.position:viewportHeight/2)*zoomFactor}}/>}
          <div className="tpl-frame" onClick={event=>{if(event.target===event.currentTarget)selectTemplate();}} data-device={device} data-theme={shownSchema.themeId} style={{width:Math.min(frameWidth,viewportWidth),zoom:zoomFactor} as CSSProperties}>
          {shownSchema.components.length>0&&<div className="tpl-proposal-heading"><strong>{shownSchema.themeId==='mountain'?'出行计划申请':'家庭提案申请'}</strong><button type="button" aria-label="取消选中" onClick={()=>setSelected(undefined)}><X size={22}/></button></div>}
        <Canvas schema={shownSchema} width={frameWidth} values={values} members={members} sample={illustrated} reveal={selected} onSelectBackground={selectTemplate}
          emptyState={!shownSchema.components.length&&<div className="tpl-stage-empty" onClick={selectTemplate}><span className="tpl-empty-icon"><Layers size={28}/></span><h2>添加第一个模块</h2><p>从模块库选择组件，或先查看一份完整示例。</p>
          <button type="button" className="button outline" onClick={event=>{event.stopPropagation();setMode('example');}}><Eye size={16}/>查看完整示例</button></div>} mode={mode==='empty'?'input':mode==='example'?'display':'design'} onChange={testValue} onConfigurePoll={id=>{select(id);setTab('data');requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>('.tpl-inspector textarea')?.focus());}} decorate={mode==='design'?decorate:mode==='example'?(item,rendered)=>
          <div className={'tpl-example-module'+(exampleNode?.id===item.id?' selected':'')} onClick={event=>{event.stopPropagation();setExampleSelection(item.id);}}>{rendered}</div>:undefined} drop={mode==='design'?drop:undefined}/>
        {mode==='design'&&schema.components.length>0&&<div className="tpl-drop-target" aria-label="拖拽模块到主画布"><span>拖拽模块到主画布</span></div>}
        {shownSchema.components.length>0&&<div className="tpl-stage-summary"><span>申请总额 <strong><Amount n={totalOf(shownSchema,values)}/></strong></span><button type="button" className="button primary" onClick={()=>setDialog('preview')} aria-label="预览提案"><Send size={17}/>发起计划</button></div>}
      </div></div></div></div></div>
    </div>
    <aside className="tpl-inspector"><h2><Settings2 size={20}/>{mode==='example'?'示例组件':tab==='layout'&&!active?'画布设置':active?'组件设置':'页面设置'}</h2>
      {mode==='example'&&exampleNode?<div className="tpl-example-inspector">
        <h3><ModuleIcon type={exampleNode.type}/>{label(exampleNode)}</h3>
        <p>{moduleDetails[exampleNode.type]??types[exampleNode.type][1]}</p>
        <label>查看组件<select value={exampleNode.id} onChange={event=>setExampleSelection(event.currentTarget.value)}>
          {shownNodes.filter(item=>item.type!=='layout-container'||item.id===exampleNode.id).map(item=><option value={item.id} key={item.id}>{label(item)}</option>)}
        </select></label>
        {listTypes.includes(exampleNode.type)&&<><h3>示例内容 · {rows(values[exampleNode.id]).length} 项</h3>
          <ul>{rows(values[exampleNode.id]).map((row,index)=><li key={index}>{row.assetId&&<img src={photoUrl(row.assetId)} alt=""/>}<span><strong>{row.name}</strong><small>{row.detail}</small></span></li>)}</ul></>}
        <button type="button" className="button outline" onClick={()=>setMode('design')}>返回编辑模板</button>
      </div>:<>
      <div className="tpl-tabs">{([['layout','属性'],['style','样式'],['data','数据'],['content','交互']] as const).map(([value,title])=>
        <button key={value} type="button" aria-label={value==='layout'?'布局':value==='content'?'内容':undefined} aria-pressed={tab===value} onClick={()=>setTab(value)}>{title}</button>)}</div>
      {tab==='template'?<div className="tpl-inspector-fields">{backgroundFields()}<label>模板名称<input value={schema.name} maxLength={60} onChange={event=>{const name=event.currentTarget.value;change(old=>({...old,name}));}}/></label>
        {budgetSetting}
        <label>分类<input value={schema.category} maxLength={40} onChange={event=>{const category=event.currentTarget.value;change(old=>({...old,category}));}}/></label>
        <label>简介<textarea value={schema.description} maxLength={300} onChange={event=>{const description=event.currentTarget.value;change(old=>({...old,description}));}}/></label>
        <h3><Palette size={17}/>主题样式</h3><div className="tpl-theme-options">{Object.entries(themes).map(([key,theme])=><button type="button" key={key} aria-pressed={schema.themeId===key} onClick={()=>change(old=>({...old,themeId:key as Schema['themeId']}))}><i style={{background:theme.accent}}/>{theme.name}</button>)}</div>
        <button type="button" className="button outline" onClick={()=>setDialog('versions')}>版本与下架</button>
      </div>:tab==='layout'?<div className="tpl-inspector-fields" key={active?.id??'canvas'}><h3>{active&&<ModuleIcon type={active.type}/>} {active?label(active):'提案画布'}{active&&<button type="button" className="tpl-lock-node" aria-label={active.config.locked?'解锁组件':'锁定组件'} onClick={()=>config({locked:!active.config.locked})}>{active.config.locked?<Lock size={17}/>:<LockOpen size={17}/>}</button>}</h3><fieldset disabled={active?.config.locked}>{layoutFields()}</fieldset></div>:active?<div className="tpl-inspector-fields" key={active.id}><h3><ModuleIcon type={active.type}/>{label(active)}</h3>{tab==='content'?contentFields(active):tab==='style'?styleFields(active):dataFields(active)}</div>:
        <div className="tpl-inspector-idle"><p>选择画布或图层中的组件设置内容和尺寸。</p><button type="button" className="button outline" onClick={()=>setTab('layout')}>画布设置</button></div>}</>}
    </aside>
  </div>
  {dialog==='viewport'&&<Drawer title="自定义画布尺寸" onClose={()=>setDialog(undefined)} footer={<button type="submit" form="tpl-viewport-form" className="button primary">应用</button>}>
    <form id="tpl-viewport-form" className="tpl-inspector-fields" onSubmit={event=>{
      event.preventDefault();
      const values=new FormData(event.currentTarget);
      const size=Number(values.get('width'))+'x'+Number(values.get('height'));
      if(!['1440x900','1920x1080','1366x768','375x812','768x1024'].includes(size))setCustomViewport(size);
      setViewport(size);setDevice('desktop');setDialog(undefined);
    }}>
      <label>宽度（px）<input name="width" type="number" min={320} max={3840} required defaultValue={viewport.split('x')[0]}/></label>
      <label>高度（px）<input name="height" type="number" min={480} max={2160} required defaultValue={viewport.split('x')[1]}/></label>
    </form>
  </Drawer>}
  {dialog==='preview'&&<Drawer title="提案预览" presentation="theme-travel" contentWidth={frameWidth} onClose={()=>setDialog(undefined)} footer={<button className="button outline" onClick={()=>setDialog(undefined)}>返回设计</button>}>
    <Canvas schema={shownSchema} values={values} members={members} width={frameWidth} sample={illustrated} mode={mode==='empty'?'input':'display'} onChange={testValue}/></Drawer>}
  {dialog==='publish'&&<Drawer title="发布审批模板" onClose={()=>{if(!busy)setDialog(undefined);}} footer={<><button className="button outline" disabled={busy} onClick={()=>setDialog(undefined)}>取消</button>
    <button className="button primary" disabled={busy} onClick={()=>void persist('publish')}>确认发布</button></>}>
    <p>发布会保存新的版本。此前发起的提案保留原版本。</p>
    <div className="tpl-inspector-fields">{budgetSetting}<label>发布范围<select value={scope} onChange={event=>setScope(event.currentTarget.value as Scope)}><option value="all">全部家庭</option><option value="accounts">指定账户</option><option value="families">指定家庭</option></select></label>
      {scope!=='all'&&<label>{scope==='accounts'?'账户编号':'家庭编号'}（每行一个）<textarea value={targets} onChange={event=>setTargets(event.currentTarget.value)}/></label>}</div>
    <Feedback error={error} pending={busy}/></Drawer>}
  {dialog==='versions'&&<Drawer title="版本与发布记录" onClose={()=>{if(!busy)setDialog(undefined);}} footer={meta.release?.active&&<button className="button outline" disabled={busy} onClick={()=>void persist('archive')}>下架当前版本</button>}>
    {meta.versions.length?meta.versions.map(version=><div className="detail-line" key={version.version}><span>版本 {version.version} · {timestamp(version.created)}</span>
      <button type="button" className="text-button" disabled={busy} onClick={()=>void persist('restore',version.version)}>恢复为草稿</button></div>):<p>模板还没有发布版本。</p>}
    <Feedback error={error} pending={busy}/></Drawer>}
  </section>;
}

