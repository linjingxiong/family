import {useEffect,useMemo,useRef,useState,type DragEvent,type ReactNode} from 'react';
import {ArrowDown,ArrowLeft,ArrowUp,Copy,Eye,GripVertical,Layers,Monitor,Palette,Plus,Redo2,Save,Search,Send,Settings2,Trash2,Undo2} from 'lucide-react';
import {Amount,Drawer} from './ui';
import {Canvas,ModuleIcon} from './template-renderer';
import {amountTypes,assets,blank,cloneNode,createNode,dateTypes,exampleValues,insert,label,mutate,photoUrl,themes,tidy,totalOf,types,walk,type ComponentType,type Config,type Node,type Schema,type Scope,type TemplateRecord} from './template-model';
import type {Member} from './domain';

export type TemplateRequest=<T>(path:string,body?:object)=>Promise<T>;
const groups=Array.from(new Set(Object.values(types).map(item=>item[1])));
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
  if(record)return <Designer key={record.id} record={record} request={command} members={members} close={()=>setRecord(undefined)}/>;
  const matches=records.filter(item=>[item.draft.name,item.draft.category,item.draft.description].join(' ').includes(filter.trim()));
  return <section className="tpl-platform tpl-management">
    <header className="tpl-page-head"><div><h1>模板管理</h1><p>组合家庭提案模块，发布给指定家庭或账户。</p></div>
      <button type="button" className="button primary" disabled={loading} onClick={()=>void create()}><Plus size={18}/>新建模板</button></header>
    <div className="tpl-management-tools"><div className="tpl-tabs"><button type="button" aria-pressed={section==='templates'} onClick={()=>setSection('templates')}>模板列表</button>
      <button type="button" aria-pressed={section==='components'} onClick={()=>setSection('components')}>基础组件库</button></div>
      {section==='templates'&&<label className="tpl-search"><Search size={17}/><input aria-label="搜索模板" placeholder="搜索模板名称或分类" value={filter} onChange={event=>setFilter(event.currentTarget.value)}/></label>}</div>
    <Feedback error={error} pending={loading}/>
    {section==='components'?groups.map(group=><section className="tpl-palette-section" key={group}><h2>{group}</h2><div className="tpl-library-grid">
      {Object.entries(types).filter(([,entry])=>entry[1]===group).map(([type,entry])=><div key={type}><ModuleIcon type={type as ComponentType} size={30}/><strong>{entry[0]}</strong><small>可在模板设计器中添加</small></div>)}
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
function Designer({record,request,members,close}:{record:TemplateRecord;request:(data:object)=>Promise<TemplateRecord>;members:Member[];close:()=>void}){
  const [history,setHistory]=useState<History>({past:[],current:record.draft,future:[]});
  const [meta,setMeta]=useState(record);
  const [selected,setSelected]=useState<string|undefined>(record.draft.components[0]?.id);
  const [mode,setMode]=useState<DesignMode>('design');
  const [device,setDevice]=useState('desktop'),[query,setQuery]=useState('');
  const [tab,setTab]=useState<'content'|'style'|'data'|'template'>('content');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const saving=useRef(false);
  const [dialog,setDialog]=useState<'preview'|'publish'|'versions'>();
  const [scope,setScope]=useState<Scope>(record.release?.audience??'all');
  const [targets,setTargets]=useState(record.release?.targets.join('\n')??'');
  const [library,setLibrary]=useState<'modules'|'tree'>('modules');
  const drag=useRef<{type?:ComponentType;id?:string}>();
  const schema=history.current;
  const flat=useMemo(()=>walk(schema.components),[schema.components]);
  const active=flat.find(item=>item.id===selected);
  const dirty=JSON.stringify(schema)!==JSON.stringify(meta.draft);
  const example=useMemo(()=>exampleValues(schema),[schema]);
  const values=mode==='empty'?{}:example;
  const change=(apply:(old:Schema)=>Schema)=>setHistory(current=>({past:[...current.past.slice(-49),current.current],current:apply(current.current),future:[]}));
  function step(direction:'undo'|'redo'){
    setHistory(current=>{
      const prev=direction==='undo'?current.past.at(-1):current.future[0];
      if(!prev)return current;
      return direction==='undo'?{past:current.past.slice(0,-1),current:prev,future:[current.current,...current.future]}:
        {past:[...current.past,current.current],current:prev,future:current.future.slice(1)};
    });
  }
  function select(id:string){setSelected(id);if(tab==='template')setTab('content');}
  function add(type:ComponentType,parent?:string){
    const item=createNode(type);
    change(old=>({...old,components:insert(old.components,parent,item),
      amountSources:amountTypes.includes(type)?[...old.amountSources,item.id]:old.amountSources}));
    select(item.id);
  }
  function move(id:string,parent?:string){
    const item=flat.find(entry=>entry.id===id);
    if(!item||walk([item]).some(entry=>entry.id===parent))return;
    change(old=>({...old,components:insert(mutate(old.components,id,()=>[]),parent,item)}));
  }
  function shift(id:string,by:number){
    function reorder(items:Node[]):Node[]{
      const index=items.findIndex(item=>item.id===id);
      if(index<0)return items.map(item=>item.children?{...item,children:reorder(item.children)}:item);
      const target=index+by;
      if(target<0||target>=items.length)return items;
      const result=[...items];const [item]=result.splice(index,1);result.splice(target,0,item);return result;
    }
    change(old=>({...old,components:reorder(old.components)}));
  }
  function remove(id:string){change(old=>tidy({...old,components:mutate(old.components,id,()=>[])}));if(selected===id)setSelected(undefined);}
  function duplicate(item:Node){
    const next=cloneNode(item);
    change(old=>({...old,components:mutate(old.components,item.id,entry=>[entry,next])}));select(next.id);
  }
  function drop(event:DragEvent,parent?:string){
    event.preventDefault();const value=drag.current;drag.current=undefined;
    if(value?.type)add(value.type,parent);else if(value?.id)move(value.id,parent);
  }
  function config(patch:Partial<Config>){
    if(!active)return;
    change(old=>({...old,components:mutate(old.components,active.id,item=>[{...item,config:{...item.config,...patch}}])}));
  }
  async function persist(operation:'save'|'publish'|'archive'|'restore',version?:number){
    if(saving.current)return;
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
  function tree(items:Node[]):ReactNode{
    return <ul className="tpl-tree">{items.map(item=><li key={item.id}><button type="button" aria-pressed={selected===item.id}
      draggable onDragStart={()=>{drag.current={id:item.id};}} onDragEnd={()=>{drag.current=undefined;}} onClick={()=>{select(item.id);setMode('design');}}>
      <GripVertical size={15}/><ModuleIcon type={item.type} size={15}/>{label(item)}</button>{item.children&&tree(item.children)}</li>)}</ul>;
  }
  function decorate(item:Node,rendered:ReactNode){
    return <div className={'tpl-design-node'+(selected===item.id?' selected':'')} onClick={event=>{event.stopPropagation();select(item.id);}}>
      <div className="tpl-design-controls">
        <button type="button" className="tpl-node-label" draggable onDragStart={event=>{event.dataTransfer.setData('text/plain',item.id);drag.current={id:item.id};}}
          onDragEnd={()=>{drag.current=undefined;}} onClick={()=>select(item.id)}><GripVertical size={14}/>{label(item)}</button>
        <div><button type="button" aria-label={'上移 '+label(item)} onClick={()=>shift(item.id,-1)}><ArrowUp size={14}/></button>
          <button type="button" aria-label={'下移 '+label(item)} onClick={()=>shift(item.id,1)}><ArrowDown size={14}/></button>
          <button type="button" aria-label={'复制 '+label(item)} onClick={()=>duplicate(item)}><Copy size={14}/></button>
          <button type="button" aria-label={'删除 '+label(item)} onClick={event=>{event.stopPropagation();remove(item.id);}}><Trash2 size={14}/></button></div>
      </div>{rendered}
    </div>;
  }
  const textSetting=(key:'label'|'title'|'subtitle'|'tag'|'text'|'placeholder',caption:string,maxLength:number)=>
    <label>{caption}<input value={active?.config[key]??''} maxLength={maxLength} onChange={event=>config({[key]:event.currentTarget.value})}/></label>;
  const checkSetting=(key:'required'|'expandable'|'allowTitleEdit'|'allowImageUpload'|'showDescription',caption:string,initial=false)=>
    <label className="tpl-check"><span>{caption}</span><input type="checkbox" checked={active?.config[key]??initial} onChange={event=>config({[key]:event.currentTarget.checked})}/></label>;
  const binding=(key:'dateRef'|'locationRef'|'originRef'|'destinationRef'|'optionsRef'|'metaDate'|'metaPlace'|'metaMembers',caption:string,allowed:ComponentType[])=>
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
      {kind==='choice'&&<label>下拉选项（逗号分隔）<input defaultValue={item.config.options?.join('，')??''} key={item.id} onBlur={event=>config({options:event.currentTarget.value.split(/[,，]/).map(s=>s.trim()).filter(Boolean)})}/></label>}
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
      {amountTypes.includes(kind)&&<label className="tpl-check">计入申请总额<input type="checkbox" checked={schema.amountSources.includes(item.id)} onChange={event=>{
        const checked=event.currentTarget.checked;change(old=>({...old,amountSources:checked?[...old.amountSources,item.id]:old.amountSources.filter(id=>id!==item.id)}));
      }}/></label>}
      {kind==='hero-cover'&&<>{binding('metaDate','封面日期',dateTypes)}{binding('metaPlace','封面地点',['location-picker'])}{binding('metaMembers','封面成员',['member-picker'])}</>}
      {kind==='route-map'&&<>{binding('originRef','起点',['location-picker'])}{binding('destinationRef','目的地',['location-picker'])}</>}
      {kind==='weather'&&<>{binding('dateRef','天气日期',dateTypes)}{binding('locationRef','天气地点',['location-picker'])}</>}
      {kind==='poll'&&binding('optionsRef','候选清单',['image-content-list'])}</>;
  }
  return <section className="tpl-platform tpl-editor"><header className="tpl-editor-toolbar">
    <button type="button" className="icon-button" aria-label="返回模板中心" onClick={back}><ArrowLeft size={19}/></button>
    <div className="tpl-editor-title"><h1>{schema.name}</h1><small>{busy?'正在保存…':dirty?'有未保存修改':meta.release?.active?'已发布 · v'+meta.release.version:'模板设计器'}</small></div>
    <div className="tpl-editor-actions">
      <button type="button" className="button outline" disabled={!history.past.length} onClick={()=>step('undo')}><Undo2 size={16}/>撤销</button><button type="button" className="button outline" disabled={!history.future.length} onClick={()=>step('redo')}><Redo2 size={16}/>重做</button>
      <button type="button" className="button outline" onClick={()=>setDialog('preview')}><Eye size={16}/>预览</button>
      <button type="button" className="button outline" disabled={busy} onClick={()=>void persist('save')}><Save size={16}/>保存</button>
      <button type="button" className="button primary" disabled={busy} onClick={()=>{setError('');setDialog('publish');}}><Send size={16}/>发布</button>
    </div>
  </header>
  {notice&&<div className="tpl-feedback" role="status">{notice}</div>}{!dialog&&<Feedback error={error}/>}
  <div className="tpl-editor-grid">
    <aside className="tpl-palette"><h2><Layers size={20}/>模块库</h2>
      <div className="tpl-tabs"><button type="button" aria-pressed={library==='modules'} onClick={()=>setLibrary('modules')}>基础模块</button><button type="button" aria-pressed={library==='tree'} onClick={()=>setLibrary('tree')}>结构树</button></div>
      {library==='tree'?tree(schema.components):<>
        <label className="tpl-search"><Search size={16}/><input aria-label="搜索模块" placeholder="搜索组件" value={query} onChange={event=>setQuery(event.currentTarget.value)}/></label>
        {groups.map(group=>{
          const options=Object.entries(types).filter(([,entry])=>entry[1]===group&&entry[0].includes(query.trim()));
          return options.length>0&&<section key={group} className="tpl-palette-section"><h3>{group}</h3><div className="tpl-palette-options">{options.map(([key,entry])=>{
            const kind=key as ComponentType;
            return <button type="button" key={key} draggable onDragStart={event=>{event.dataTransfer.setData('text/plain',key);drag.current={type:kind};}}
              onDragEnd={()=>{drag.current=undefined;}} onClick={()=>{add(kind,active?.type==='layout-container'?active.id:undefined);setMode('design');}}><ModuleIcon type={kind}/><span>{entry[0]}</span><Plus size={13}/></button>;
          })}</div></section>;
        })}</>}
    </aside>
    <div className="tpl-stage" onDragOver={event=>event.preventDefault()} onDrop={event=>drop(event)}>
      <div className="tpl-stage-toolbar"><div className="tpl-tabs">{([['design','结构'],['empty','空白'],['example','示例']] as const).map(([val,title])=>
        <button key={val} type="button" aria-pressed={mode===val} onClick={()=>setMode(val)}>{title}</button>)}</div>
        <label><Monitor size={16}/><select aria-label="预览宽度" value={device} onChange={event=>setDevice(event.currentTarget.value)}><option value="desktop">桌面</option><option value="tablet">平板</option><option value="narrow">窄窗</option></select></label></div>
      <div className={'tpl-stage-inner '+device}>
        <Canvas schema={schema} values={values} members={members} mode="design" decorate={mode==='design'?decorate:undefined} drop={mode==='design'?drop:undefined}/>
        {!schema.components.length&&<div className="tpl-stage-empty"><Layers size={30}/><h2>开始组合你的模板</h2><p>点击左侧组件，或把组件拖到这里。</p></div>}
        {mode==='design'&&schema.components.length>0&&<div className="tpl-drop-target">拖拽模块到主画布</div>}
        {schema.components.length>0&&<div className="tpl-stage-summary"><span>申请总额 <strong><Amount n={totalOf(schema,values)}/></strong></span><small>系统审批与预算摘要</small></div>}
      </div>
    </div>
    <aside className="tpl-inspector"><h2><Settings2 size={20}/>属性配置</h2>
      <div className="tpl-tabs">{([['content','内容'],['style','样式'],['data','数据'],['template','模板']] as const).map(([value,title])=>
        <button key={value} type="button" aria-pressed={tab===value} onClick={()=>setTab(value)}>{title}</button>)}</div>
      {tab==='template'?<div className="tpl-inspector-fields"><label>模板名称<input value={schema.name} maxLength={60} onChange={event=>{const name=event.currentTarget.value;change(old=>({...old,name}));}}/></label>
        <label>分类<input value={schema.category} maxLength={40} onChange={event=>{const category=event.currentTarget.value;change(old=>({...old,category}));}}/></label>
        <label>简介<textarea value={schema.description} maxLength={300} onChange={event=>{const description=event.currentTarget.value;change(old=>({...old,description}));}}/></label>
        <h3><Palette size={17}/>主题样式</h3><div className="tpl-theme-options">{Object.entries(themes).map(([key,theme])=><button type="button" key={key} aria-pressed={schema.themeId===key} onClick={()=>change(old=>({...old,themeId:key as Schema['themeId']}))}><i style={{background:theme.accent}}/>{theme.name}</button>)}</div>
        <button type="button" className="button outline" onClick={()=>setDialog('versions')}>版本与下架</button>
      </div>:active?<div className="tpl-inspector-fields" key={active.id}><h3><ModuleIcon type={active.type}/>{label(active)}</h3>{tab==='content'?contentFields(active):tab==='style'?styleFields(active):dataFields(active)}</div>:
        <p className="tpl-empty">选择画布中的模块以编辑属性。</p>}
    </aside>
  </div>
  {dialog==='preview'&&<Drawer title="提案预览" presentation="theme-travel" onClose={()=>setDialog(undefined)} footer={<button className="button outline" onClick={()=>setDialog(undefined)}>返回设计</button>}>
    <Canvas schema={schema} values={values} members={members}/></Drawer>}
  {dialog==='publish'&&<Drawer title="发布审批模板" onClose={()=>{if(!busy)setDialog(undefined);}} footer={<><button className="button outline" disabled={busy} onClick={()=>setDialog(undefined)}>取消</button>
    <button className="button primary" disabled={busy} onClick={()=>void persist('publish')}>确认发布</button></>}>
    <p>发布会保存新的版本。此前发起的提案保留原版本。</p>
    <div className="tpl-inspector-fields"><label>发布范围<select value={scope} onChange={event=>setScope(event.currentTarget.value as Scope)}><option value="all">全部家庭</option><option value="accounts">指定账户</option><option value="families">指定家庭</option></select></label>
      {scope!=='all'&&<label>{scope==='accounts'?'账户编号':'家庭编号'}（每行一个）<textarea value={targets} onChange={event=>setTargets(event.currentTarget.value)}/></label>}</div>
    <Feedback error={error} pending={busy}/></Drawer>}
  {dialog==='versions'&&<Drawer title="版本与发布记录" onClose={()=>{if(!busy)setDialog(undefined);}} footer={meta.release?.active&&<button className="button outline" disabled={busy} onClick={()=>void persist('archive')}>下架当前版本</button>}>
    {meta.versions.length?meta.versions.map(version=><div className="detail-line" key={version.version}><span>版本 {version.version} · {timestamp(version.created)}</span>
      <button type="button" className="text-button" disabled={busy} onClick={()=>void persist('restore',version.version)}>恢复为草稿</button></div>):<p>模板还没有发布版本。</p>}
    <Feedback error={error} pending={busy}/></Drawer>}
  </section>;
}

