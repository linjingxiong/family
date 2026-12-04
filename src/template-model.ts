import catalog from '../template-catalog.json';
import {newId} from './id';
import type {LayoutProps} from './template-layout';

export const {themes,assets,types}=catalog;
export type ComponentType=keyof typeof types;
export type Config={
  layout?:LayoutProps;
  inputOnly?:boolean;locked?:boolean;metric?:number;series?:number[];metricRef?:string;
  label?:string;title?:string;subtitle?:string;tag?:string;text?:string;placeholder?:string;mapAddress?:string;assetId?:keyof typeof assets;
  required?:boolean;expandable?:boolean;allowTitleEdit?:boolean;allowImageUpload?:boolean;showDescription?:boolean;
  columns?:number;previewCount?:number;maxItems?:number;maxLength?:number;height?:number;radius?:number;ratio?:number[];
  variant?:'cards'|'list'|'scroll';align?:'left'|'center'|'bottom';aspect?:'wide'|'landscape'|'square';options?:string[];
  dateRef?:string;locationRef?:string;originRef?:string;destinationRef?:string;optionsRef?:string;metaDate?:string;metaPlace?:string;metaMembers?:string;
};
export type Node={id:string;type:ComponentType;version:1;config:Config;children?:Node[]};
export type TemplateBackground={assetId?:keyof typeof assets;photo?:string;fit?:'cover'|'contain'|'custom';scale?:number;top?:number;bottom?:number};
export type Schema={background?:TemplateBackground;name:string;description:string;category:string;themeId:keyof typeof themes;components:Node[];amountSources:string[];budgetMode?:'funded'|'none';canvasWidth?:number;rootLayout?:LayoutProps};
export type Release={id:string;version:number;snapshot:Schema;favorite:boolean};
export type Scope='all'|'accounts'|'families';
export type TemplateRecord={id:string;revision:number;updated:string;draft:Schema;versions:{version:number;created:string}[];usage:number;release?:{active:boolean;version:number;audience:Scope;targets:string[]}|null};
export type Row={name:string;detail:string;assetId?:keyof typeof assets;photo?:string;quantity?:number;price?:number;amount?:number};
export type ChoiceValue={selected:string;custom:string[]};
export type MapValue={address:string;lat?:number;lon?:number};
export type Value=string|number|string[]|Row[]|{start?:string;end?:string}|{title?:string;photo?:string}|ChoiceValue|MapValue;
export function choiceValue(value:Value|undefined):ChoiceValue{
  if(typeof value==='string')return {selected:value,custom:[]};
  return value&&typeof value==='object'&&'selected' in value?value:{selected:'',custom:[]};
}
export type Values=Record<string,Value>;
export type Proposal={template:string;version:number;snapshot:Schema;values:Values};
export type ProposalDraft=Proposal&{id:string;meta:{title:string;reason:string;category:string}};
export const listTypes:ComponentType[]=['image-content-list','expense-list','product-list'];
export const amountTypes:ComponentType[]=['expense-list','product-list','amount'];
export const dateTypes:ComponentType[]=['date-picker','date-time','date-range'];
export function walk(items:Node[]):Node[]{return items.flatMap(item=>[item,...walk(item.children??[])]);}
export function legacyDatePair(schema:Schema){
  const items=walk(schema.components);
  const singles=items.filter(item=>item.type==='date-picker'),ranges=items.filter(item=>item.type==='date-range');
  if(singles.length===1&&ranges.length===1)return {legacy:singles[0].id,primary:ranges[0].id};
}
export const label=(item:Node)=>item.config.label||types[item.type]?.[0]||item.type;
export function blank():Schema{return {name:'新审批模板',description:'',category:'家庭生活',themeId:'lavender',canvasWidth:800,components:[],amountSources:[]};}
export function createNode(type:ComponentType):Node{
  const config:Config={label:types[type][0]};
  if(type==='hero-cover')Object.assign(config,{title:'家庭生活提案',assetId:'mountain-cover',allowTitleEdit:true,allowImageUpload:true,height:200,radius:15});
  if(type==='image-content-list')Object.assign(config,{columns:3,previewCount:3,expandable:true});
  if(type==='expense-list'||type==='product-list')Object.assign(config,{previewCount:4,expandable:true});
  if(type==='layout-container')config.columns=2;
  if(type==='choice')config.options=['选项一','选项二'];
  return {id:newId(),type,config,version:1,...(type==='layout-container'?{children:[]}:{})};
}
export function mutate(items:Node[],id:string,transform:(item:Node)=>Node[]):Node[]{
  return items.flatMap(item=>item.id===id?transform(item):item.children?{...item,children:mutate(item.children,id,transform)}:item);
}
export function insert(items:Node[],parent:string|undefined,node:Node):Node[]{
  return parent?mutate(items,parent,item=>[{...item,children:[...(item.children??[]),node]}]):[...items,node];
}
export function cloneNode(root:Node):Node{
  const ids=new Map(walk([root]).map(item=>[item.id,newId()]));
  function copy(item:Node):Node{
    const config={...item.config};
    const refs=['dateRef','locationRef','originRef','destinationRef','optionsRef','metaDate','metaPlace','metaMembers','metricRef'] as const;
    for(const key of refs){const value=config[key];if(value&&ids.has(value))config[key]=ids.get(value);}
    return {...item,id:ids.get(item.id)!,config,children:item.children?.map(copy)};
  }
  return copy(root);
}
export function tidy(schema:Schema):Schema{
  const ids=new Set(walk(schema.components).map(item=>item.id));
  const refs=['dateRef','locationRef','originRef','destinationRef','optionsRef','metaDate','metaPlace','metaMembers','metricRef'] as const;
  function scrub(items:Node[]):Node[]{
    return items.map(item=>{
      const config={...item.config};
      for(const key of refs){const value=config[key];if(value&&!ids.has(value))delete config[key];}
      return {...item,config,children:item.children?scrub(item.children):undefined};
    });
  }
  return {...schema,components:scrub(schema.components),amountSources:schema.amountSources.filter(id=>ids.has(id))};
}
export const rows=(value:Value|undefined)=>Array.isArray(value)?value.filter((item):item is Row=>typeof item==='object'):[] as Row[];
export const persons=(value:Value|undefined)=>Array.isArray(value)?value.filter((item):item is string=>typeof item==='string'):[];
export function amountOf(node:Node,value:Value|undefined){
  if(node.type==='amount')return typeof value==='number'?value:0;
  return rows(value).reduce((total,row)=>total+(node.type==='product-list'?(row.quantity??1)*(row.price??0):row.amount??0),0);
}
export function totalOf(schema:Schema,values:Values){
  if(schema.budgetMode==='none')return 0;
  const ids=new Set(schema.amountSources);
  return walk(schema.components).reduce((sum,item)=>sum+(ids.has(item.id)?amountOf(item,values[item.id]):0),0);
}
export function photoUrl(asset?:keyof typeof assets){
  return asset&&assets[asset]?import.meta.env.BASE_URL+'images/'+assets[asset].path:undefined;
}
const examples:Record<string,{date:string;place:string;origin?:string;rows:Row[];images?:Row[]}> = {
  mountain:{date:'2026-12-05',place:'惠州龙门温泉',origin:'广州',rows:[{name:'住宿（1晚）',detail:'山景大床房 · 1 晚',amount:48000},{name:'交通（往返）',detail:'油费、过路费',amount:20000},{name:'餐饮（2天）',detail:'两天三餐',amount:22000},{name:'门票（温泉）',detail:'双人体验',amount:10000}],images:[{name:'品尝砂锅粥',detail:'当地风味',assetId:'congee'},{name:'山景温泉',detail:'晚餐前泡汤',assetId:'mountain-cover'},{name:'度假住宿',detail:'阳光和柔软的床品',assetId:'hotel'}]},
  market:{date:'2026-12-04',place:'社区菜市场',rows:[{name:'新鲜番茄',detail:'500 克',quantity:1,price:800,assetId:'tomato'},{name:'上海青',detail:'500 克',quantity:1,price:500,assetId:'greens'},{name:'土鸡蛋',detail:'10 枚',quantity:1,price:1600,assetId:'eggs'}]},
  cinema:{date:'2026-12-07',place:'万达影城',rows:[{name:'电影票',detail:'家庭三人票',amount:15000},{name:'爆米花',detail:'大桶',amount:3200},{name:'饮料',detail:'三杯',amount:3600}],images:[{name:'远星来信',detail:'科幻 · 冒险',assetId:'space'},{name:'竹林奇遇',detail:'动画 · 合家欢',assetId:'animation'},{name:'我们的海边',detail:'故事 · 温情',assetId:'story'}]},
};
export function exampleValues(schema:Schema,members:{id:string}[]=[]):Values{
  const data=examples[schema.themeId]??examples.mountain;
  const result:Values={};
  for(const item of walk(schema.components)){
    switch(item.type){
      case 'date-picker':result[item.id]=data.date;break;
      case 'date-time':result[item.id]=data.date+'T19:30';break;
      case 'date-range':result[item.id]={start:data.date,end:data.date.slice(0,8)+String(Number(data.date.slice(-2))+1).padStart(2,'0')};break;
      case 'member-picker':result[item.id]=members.slice(0,3).map(member=>member.id);break;
      case 'location-picker':result[item.id]=item.id==='origin'&&data.origin?data.origin:data.place;break;
      case 'amount':result[item.id]=2800;break;
      case 'choice':if(item.config.options?.[0])result[item.id]=item.config.options[0];break;
      case 'text-area':case 'input':result[item.id]='和家人商量后再一起出发。';break;
      case 'expense-list':case 'product-list':result[item.id]=data.rows;break;
      case 'image-content-list':result[item.id]=data.images??[];break;
    }
  }
  return result;
}

