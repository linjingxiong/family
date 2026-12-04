import {useEffect,useState} from 'react';
import {ArrowUpRight,Crosshair,MapPin,Route} from 'lucide-react';
import {label,type MapValue,type Node,type Values} from './template-model';

type Coordinates={lat:number;lon:number};
let currentLocation:Promise<Coordinates>|undefined;
const localAddresses=new Map<string,Promise<string>>();
function locate(){
  if(!navigator.geolocation)return Promise.reject(new Error('此浏览器不支持定位。'));
  currentLocation??=new Promise<Coordinates>((resolve,reject)=>{
    navigator.geolocation.getCurrentPosition(({coords})=>resolve({
      lat:Number(coords.latitude.toFixed(3)),lon:Number(coords.longitude.toFixed(3)),
    }),reject,{timeout:7000,maximumAge:120000});
  }).catch(error=>{currentLocation=undefined;throw error;});
  return currentLocation;
}
function neighborhood({lat,lon}:Coordinates){
  const key=lat.toFixed(2)+','+lon.toFixed(2);
  if(!localAddresses.has(key)){
    const params=new URLSearchParams({lat:lat.toFixed(2),lon:lon.toFixed(2),zoom:'13',format:'jsonv2','accept-language':'zh-CN'});
    localAddresses.set(key,fetch('https://nominatim.openstreetmap.org/reverse?'+params,{signal:AbortSignal.timeout(5000)}).then(async response=>{
      if(!response.ok)return '';
      const {address}=await response.json();
      if(!address)return '';
      return [address.city??address.town??address.county,address.suburb??address.city_district??address.village]
        .filter(Boolean).filter((part,index,parts)=>parts.indexOf(part)===index).join(' · ').slice(0,100);
    }).catch(()=>''));
  }
  return localAddresses.get(key)!;
}
function mapLinks(address:string,coordinates?:Coordinates){
  if(coordinates){
    const {lat,lon}=coordinates;
    const bbox=[Math.max(-180,lon-.014),Math.max(-85,lat-.008),Math.min(180,lon+.014),Math.min(85,lat+.008)];
    return {
      embed:'https://www.openstreetmap.org/export/embed.html?'+new URLSearchParams({bbox:bbox.join(','),layer:'mapnik',marker:lat+','+lon}),
      external:'https://www.openstreetmap.org/?mlat='+lat+'&mlon='+lon+'#map=15/'+lat+'/'+lon,
    };
  }
  return {
    embed:'https://www.amap.com/ssr/embed/search?'+new URLSearchParams({keyword:address,platform:'pc'}),
    external:'https://uri.amap.com/search?'+new URLSearchParams({keyword:address,view:'map',callnative:'0'}),
  };
}
export function TemplateMap({node,values,mode,onValue,onDetail,full,sample}:{
  node:Node;values:Values;mode:'input'|'display'|'design';onValue?:(value:MapValue)=>void;onDetail?:(id:string)=>void;full?:boolean;sample?:boolean;
}){
  const config=node.config;
  const bound=(key?:string)=>key&&typeof values[key]==='string'?String(values[key]).trim():'';
  const value=values[node.id];
  const saved=value&&typeof value==='object'&&'address' in value?value:undefined;
  const [local,setLocal]=useState<MapValue>();
  const [draft,setDraft]=useState('');
  const [manual,setManual]=useState<MapValue>();
  const [status,setStatus]=useState<'idle'|'loading'|'unavailable'>('idle');
  const [retry,setRetry]=useState(0);
  const origin=bound(config.originRef);
  const destination=bound(config.destinationRef);
  const explicit:MapValue|undefined=destination?{address:destination}:manual??saved??(config.mapAddress?{address:config.mapAddress}:undefined);
  const editable=mode!=='display';
  const needsLocation=editable&&!explicit;
  useEffect(()=>{
    if(!needsLocation)return;
    let active=true;
    setStatus('loading');
    locate().then(coordinates=>{
      if(!active)return;
      setLocal({...coordinates,address:'当前位置附近'});
      setStatus('idle');
      void neighborhood(coordinates).then(address=>{if(active&&address)setLocal({...coordinates,address});});
    }).catch(()=>{if(active)setStatus('unavailable');});
    return ()=>{active=false;};
  },[needsLocation,retry]);
  const shown=explicit??local;
  const coordinates=shown?.lat!==undefined&&shown.lon!==undefined?{lat:shown.lat,lon:shown.lon}:undefined;
  const links=shown?mapLinks(shown.address,coordinates):undefined;
  function choose(place:MapValue){
    setManual(place);
    if(mode==='input')onValue?.(place);
  }
  return <section className="tpl-module tpl-map-card">
    <div className="tpl-module-heading"><h3><Route size={19}/>{label(node)}</h3>{links&&<a className="tpl-map-open" href={links.external} target="_blank" rel="noreferrer">打开地图 <ArrowUpRight size={14}/></a>}</div>
    {links?<div className={'tpl-map-viewport'+(full?' expanded':'')+(sample?' tpl-map-sample':'')}>
      {sample?<><img src={import.meta.env.BASE_URL+'images/approval-themes/terrain-map.webp'} alt="示例地图地形"/><svg className="tpl-sample-route" viewBox="0 0 320 125" preserveAspectRatio="none" aria-hidden="true">
        <path d="M45 99 76 88 105 68 135 68 158 84 184 71 201 71 244 39" fill="none" stroke="#7827f6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
        <circle cx="45" cy="99" r="7" fill="white" stroke="#7827f6" strokeWidth="5"/>
        <circle cx="244" cy="39" r="7" fill="white" stroke="#7827f6" strokeWidth="5"/>
      </svg><small>路线示意</small></>:
        <iframe key={links.embed} title={coordinates?'当前位置附近地图':'目的地图'} src={links.embed} referrerPolicy="no-referrer"/>}</div>:
      <div className="tpl-map-empty"><MapPin size={24}/><span>{status==='loading'?'正在读取当前位置…':status==='unavailable'?'无法获取当前位置，仍可手动填写地址':'输入地址后显示地图'}</span></div>}
    {shown&&<div className="tpl-map-caption"><MapPin size={16}/><span>{origin&&destination?<>{origin} → </>:null}{shown.address}</span>{!explicit&&<small>定位预览</small>}</div>}
    {editable&&!destination&&<div className="tpl-map-controls">
      <label><span>地图地址</span><input maxLength={100} value={draft} placeholder="输入城市、街道或地点" onChange={event=>setDraft(event.currentTarget.value)}
        onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();if(draft.trim())choose({address:draft.trim()});}}}/></label>
      <button type="button" className="button outline" disabled={!draft.trim()} onClick={()=>choose({address:draft.trim()})}>查看地址</button>
      {!explicit&&local&&mode==='input'&&<button type="button" className="button outline" onClick={()=>choose(local)}>使用此位置</button>}
      {!explicit&&status==='unavailable'&&<button type="button" className="text-button" onClick={()=>setRetry(value=>value+1)}><Crosshair size={15}/>重试定位</button>}
    </div>}
    {links&&onDetail&&!full&&<button type="button" className="text-button tpl-map-details" onClick={()=>onDetail(node.id)}>查看地图详情 <ArrowUpRight size={14}/></button>}
  </section>;
}
