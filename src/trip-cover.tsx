import {useEffect,useId,useState} from 'react';
import {ArrowDown,ArrowUp,ArrowUpRight,CalendarDays,Check,CloudSun,Heart,ImagePlus,MapPin,Minus,Plus,X} from 'lucide-react';
import type {ReactNode} from 'react';
import type {Plan,PlanTrip,TripPhoto} from './domain';
import {planDateLabel} from './plan-fields';

const atmosphere=import.meta.env.BASE_URL+'images/plan-covers/hot-spring.webp';
export const coverSource=(cover:PlanTrip['cover'])=>cover==='atmosphere'?atmosphere:cover&&('upload' in cover?cover.upload:cover.url);
const hotSpring=(destination:string,activity:string)=>/温泉|泡汤/.test(destination+' '+activity);
const plain=(html:string)=>new DOMParser().parseFromString(html,'text/html').body.textContent?.trim()||'';

type CommonsFile={
  imageinfo?: {mime:string;width:number;height:number;thumburl?:string;descriptionurl:string;
    extmetadata?:Record<string,{value:string}>}[];
  index:number;
};

async function searchPhotos(destination:string,activity:string,signal:AbortSignal):Promise<TripPhoto[]>{
  const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',
    generator:'search',gsrnamespace:'6',gsrlimit:'24',gsrsearch:[destination,activity].filter(Boolean).join(' '),
    prop:'imageinfo',iiprop:'url|size|mime|extmetadata',iiurlwidth:'1280',
    iiextmetadatafilter:'Artist|LicenseShortName|ImageDescription|Categories'});
  const response=await fetch('https://commons.wikimedia.org/w/api.php?'+params,{signal,referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('图片搜索暂不可用。');
  const result=await response.json();
  if(result.error)throw Error('图片搜索暂不可用。');
  return ((result.query?.pages??[]) as CommonsFile[]).sort((a,b)=>a.index-b.index).flatMap(file=>{
    const image=file.imageinfo?.[0];
    if(!image?.thumburl||!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//.test(image.thumburl)||
        !image.descriptionurl?.startsWith('https://commons.wikimedia.org/wiki/File:')||
        !['image/jpeg','image/webp','image/png'].includes(image.mime)||
        image.width<900||image.width/image.height<1.3)return [];
    const author=plain(image.extmetadata?.Artist?.value??'').slice(0,180);
    const license=plain(image.extmetadata?.LicenseShortName?.value??'');
    if(!author||!/^(CC BY(?:-SA)? [234]\.\d|CC0|Public domain)$/i.test(license))return [];
    if(image.thumburl.length>1000||image.descriptionurl.length>1000)return [];
    const subject=decodeURIComponent(image.descriptionurl.split('/wiki/File:')[1]).replaceAll('_',' ')+' '+plain(image.extmetadata?.ImageDescription?.value??'')+' '+plain(image.extmetadata?.Categories?.value??'');
    if(hotSpring(destination,activity)&&(!/hot[ -]?springs?|hotspring|onsen|温泉|泡汤/i.test(subject)||/度假村|酒店|餐厅|连廊|entrance|lobby|hotel|restaurant|resort/i.test(subject)&&!/pool|bath|汤池|水面|泉池/i.test(subject)))return [];
    if(!activity&&!hotSpring(destination,activity)&&!/landscape|panorama|scenic|waterfall|mountain|lake|coast|beach|风景|全景|瀑布|山|湖|海滩|公园/i.test(subject))return [];
    return [{url:image.thumburl,page:image.descriptionurl,author,license}];
  }).slice(0,5);
}

export async function resizeCover(file:File,thumbnail=false){
  if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)||file.size>10*1024*1024)throw Error('请选择 10 MB 以内的 JPG、PNG、WebP 或 AVIF 图片。');
  const bitmap=await createImageBitmap(file);
  try{
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('2d');
    if(!context)throw Error('当前浏览器无法处理图片。');
    for(const width of thumbnail?[640,480,320]:[1200,900,640,480]){
      const scale=Math.min(1,width/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      context.fillStyle='#fff';
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL('image/jpeg',.73);
      if(data.length<=(thumbnail?38_000:100_000))return data;
    }
    throw Error('封面无法压缩，请换一张图片。');
  }finally{bitmap.close();}
}

export function TripFields({trip,onChange,onPreview}:{trip?:PlanTrip;onChange:(trip?:PlanTrip)=>void;onPreview?:(source?:string)=>void}){
  const destinationId=useId();
  const activityId=useId();
  const [photos,setPhotos]=useState<TripPhoto[]>([]);
  const [status,setStatus]=useState('');
  const [retry,setRetry]=useState(0);
  const [uploading,setUploading]=useState(false);
  const destination=trip?.destination.trim()??'';
  const activity=trip?.activity.trim()??'';
  const cover=trip?.cover;
  const [failedSource,setFailedSource]=useState('');
  useEffect(()=>{
    if(!destination)return;
    const controller=new AbortController();
    const timer=window.setTimeout(()=>{
      setPhotos([]);setStatus('正在找适合这个地点的照片…');
      void searchPhotos(destination,activity,AbortSignal.any([controller.signal,AbortSignal.timeout(7000)]))
        .then(items=>{
          if(controller.signal.aborted)return;
          setPhotos(items);setStatus(items.length?'':'暂未找到合适的地点照片。');
        }).catch(()=>{
          if(!controller.signal.aborted)setStatus('在线找图暂不可用，可以上传照片。');
        });
    },550);
    return()=>{window.clearTimeout(timer);controller.abort();};
  },[destination,activity,retry]);
  const selected=cover&&coverSource(cover)!==failedSource?cover:photos[0]??(hotSpring(destination,activity)&&failedSource!==atmosphere?'atmosphere':undefined);
  // Store the current recommendation alongside manually selected covers.
  const serialized=trip?JSON.stringify({...trip,cover:selected}):'';
  const source=coverSource(selected);
  useEffect(()=>{onPreview?.(trip?source:undefined);},[onPreview,Boolean(trip),source]);
  function update(patch:Partial<PlanTrip>){
    if(!trip)return;
    setPhotos([]);setStatus('');setFailedSource('');
    onChange({...trip,...patch,cover:cover&&typeof cover==='object'&&'upload' in cover?cover:undefined});
  }
  return <div className="wide trip-fields">
    <label className="trip-toggle"><input type="checkbox" checked={!!trip} disabled={uploading} onChange={event=>{
      setPhotos([]);setStatus('');setFailedSource('');
      onChange(event.target.checked?{destination:'',activity:''}:undefined);
    }}/>使用「外出游玩」样式</label>
    <input type="hidden" name="trip" value={serialized}/>
    <input type="hidden" name="tripUploadPending" value={uploading?'yes':''}/>
    {trip&&<>
      <div className="trip-field-row">
        <div className="field"><label htmlFor={destinationId}>目的地</label><input id={destinationId} value={trip.destination} disabled={uploading} required maxLength={60} placeholder="例如 惠州龙门" onChange={e=>update({destination:e.currentTarget.value})}/></div>
        <div className="field"><label htmlFor={activityId}>活动（可选）</label><input id={activityId} value={trip.activity} disabled={uploading} maxLength={30} placeholder="例如 温泉" onChange={e=>update({activity:e.currentTarget.value})}/></div>
      </div>
      {source&&<img key={source} className="trip-form-cover" src={source} alt="封面预览" referrerPolicy="no-referrer" onError={()=>{
        setFailedSource(source);setPhotos(items=>items.filter(photo=>photo.url!==source));
        if(coverSource(cover)===source)onChange({...trip,cover:undefined});
      }}/>}
      <div className="trip-cover-controls">
        <button className="button outline" type="button" disabled={uploading||!destination} onClick={()=>{
          const alternatives=[...photos.filter(photo=>photo.url!==failedSource),...(hotSpring(destination,activity)?['atmosphere' as const]:[])];
          if(alternatives.length>1||alternatives.length===1&&coverSource(selected)!==coverSource(alternatives[0])){
            const index=alternatives.findIndex(photo=>coverSource(photo)===coverSource(selected));
            onChange({...trip,cover:alternatives[(index+1)%alternatives.length]});
          }else setRetry(value=>value+1);
        }}><ImagePlus size={15} aria-hidden="true"/>{photos.length?'更换封面':'重新找图'}</button>
        <label className="trip-upload">{uploading?'处理图片中…':'上传封面'}<input type="file" aria-label="上传封面" disabled={uploading} accept="image/jpeg,image/png,image/webp,image/avif" onChange={async e=>{
          const file=e.currentTarget.files?.[0];
          e.currentTarget.value='';
          if(!file)return;
          setUploading(true);
          try{
            const upload=await resizeCover(file);
            setFailedSource('');setStatus('');onChange({...trip,cover:{upload}});
          }catch(error){setStatus(error instanceof Error?error.message:'无法读取封面。');}
          finally{setUploading(false);}
        }}/></label>
        <CoverCredit cover={selected}/>
      </div>
      {status&&<small className="muted" role="status">{status}</small>}
      <div className="trip-highlight-editor">
        <strong>这次的小期待</strong>
        {(trip.highlights??[]).map((item,index)=><div className="trip-highlight-edit-row" key={index}>
          <input aria-label={'小期待标题 '+(index+1)} required disabled={uploading} maxLength={32} placeholder="例如 砂锅粥" value={item.title} onChange={e=>editHighlight(index,{title:e.currentTarget.value})}/>
          <input aria-label={'小期待说明 '+(index+1)} disabled={uploading} maxLength={70} placeholder="补一句说明（可选）" value={item.detail} onChange={e=>editHighlight(index,{detail:e.currentTarget.value})}/>
          <label className="trip-upload">{item.photo?'更换照片':'配图'}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" aria-label={'小期待配图 '+(index+1)} disabled={uploading} onChange={async e=>{
            const file=e.currentTarget.files?.[0];e.currentTarget.value='';
            if(!file)return;
            setUploading(true);
            try{editHighlight(index,{photo:await resizeCover(file,true)});}
            catch(error){setStatus(error instanceof Error?error.message:'无法读取照片。');}
            finally{setUploading(false);}
          }}/></label>
          <div className="trip-highlight-edit-actions">
            <button type="button" className="icon-button" aria-label={'上移小期待 '+(index+1)} disabled={uploading||index===0} onClick={()=>moveHighlight(index,-1)}><ArrowUp size={15}/></button>
            <button type="button" className="icon-button" aria-label={'下移小期待 '+(index+1)} disabled={uploading||index===(trip.highlights?.length??0)-1} onClick={()=>moveHighlight(index,1)}><ArrowDown size={15}/></button>
            <button type="button" className="icon-button" aria-label={'移除小期待 '+(index+1)} disabled={uploading} onClick={()=>onChange({...trip,highlights:trip.highlights?.filter((_,i)=>i!==index)})}><X size={15}/></button>
          </div>
        </div>)}
        {(trip.highlights?.length??0)<8&&<button type="button" className="text-button" disabled={uploading} onClick={()=>onChange({...trip,highlights:[...(trip.highlights??[]),{title:'',detail:''}]})}><Plus size={15}/>添加小期待</button>}
      </div>
    </>}
  </div>;
  function editHighlight(index:number,patch:Partial<NonNullable<PlanTrip['highlights']>[number]>){
    if(trip)onChange({...trip,highlights:trip.highlights?.map((item,i)=>i===index?{...item,...patch}:item)});
  }
  function moveHighlight(index:number,direction:number){
    if(!trip?.highlights)return;
    const items=[...trip.highlights];
    const target=index+direction;
    if(target<0||target>=items.length)return;
    const [item]=items.splice(index,1);
    items.splice(target,0,item);
    onChange({...trip,highlights:items});
  }
}

function CoverCredit({cover}:{cover:PlanTrip['cover']}){
  if(cover==='atmosphere')return <small className="trip-credit">温泉氛围示意图</small>;
  if(!cover||'upload' in cover)return null;
  return <a className="trip-credit" href={cover.page} target="_blank" rel="noreferrer">{cover.author} · {cover.license} · Wikimedia Commons</a>;
}

export function TripApprovalCover({plan,replace,signature}:{plan:Plan;replace?:(file:File)=>void;signature?:ReactNode}){
  const [failed,setFailed]=useState('');
  const trip=plan.trip;
  if(!trip)return null;
  const cover=trip.cover??(hotSpring(trip.destination,trip.activity)?'atmosphere':undefined);
  const source=coverSource(cover);
  const visible=source&&source!==failed;
  const map='https://uri.amap.com/search?'+new URLSearchParams({keyword:trip.destination,view:'map',src:'jiayouyu',callnative:'0'});
  if(signature)return <section className="trip-invitation" aria-label="出游邀请">
    <div className="invitation-photo">{visible&&<img src={source} alt="" onError={()=>setFailed(source)}/>}<span className="invitation-tag" lang="en">Family Trip</span></div>
    <div className="invitation-paper">
      <div><strong className="invitation-title">{trip.destination}</strong><p>山间温泉 · 放松身心的周末小旅行</p><div className="invitation-signature">{signature}</div></div>
      <div className="invitation-date"><span><CalendarDays size={16}/>出行日期</span><strong>{planDateLabel(plan)}（周六）</strong><small>当天往返</small></div>
      <span className="invitation-postmark" aria-hidden="true">♧<small>山间小旅行</small></span>
    </div>
    <div className="invitation-travel">
      <div className="invitation-weather"><CloudSun size={48} strokeWidth={1.25} aria-hidden="true"/><div><small>目的地天气 · 示例预报</small><strong>16–23°C</strong><span>多云 · 降雨概率 20%</span></div></div>
      <InvitationMap href={map}/>
    </div>
  </section>;
  return <section className={'trip-approval-cover'+(visible?' with-photo':'')} aria-label="出游信息">
    {visible&&<div className="trip-hero">
      <img src={source} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(source)}/>
      <div className="trip-hero-haze" aria-hidden="true"><img src={source} alt="" referrerPolicy="no-referrer"/></div>
      {plan.status==='approved'&&<span className="trip-approved-mark" aria-hidden="true"><Check size={14}/>已通过</span>}
    </div>}
    {replace&&<label className={'trip-upload trip-replace'+(visible?' has-cover':'')}>{visible?'更换封面':'上传封面'}<input type="file" aria-label={visible?'更换封面':'上传封面'} accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)replace(file);}}/></label>}
    <div className="trip-itinerary">
      <div><CalendarDays size={19} aria-hidden="true"/><span><small>出游日期</small><strong>{planDateLabel(plan,true)}</strong></span></div>
      <a href={map} target="_blank" rel="noreferrer"><MapPin size={19} aria-hidden="true"/><span><small>在高德地图查看</small><strong>{trip.destination}</strong></span></a>
    </div>
    {visible&&<CoverCredit cover={cover}/>}
  </section>;
}

export function InvitationMap({href,origin='惠州市',terrain}:{href:string;origin?:string;terrain?:string}){
  const [zoom,setZoom]=useState(1);
  return <div className="invitation-map" aria-label="出游路线示意">
    <div className="invitation-map-layer" style={{scale:zoom}}>
      {terrain&&<img className="invitation-map-terrain" src={terrain} alt=""/>}
      <svg viewBox="0 0 480 120" preserveAspectRatio="none" aria-hidden="true">
        {!terrain&&<>
        <path fill="#ced8b2" d="M5 0H480V62L425 40 391 68 349 32 289 65 255 41 208 64 139 21 91 58 45 34 0 50Z"/>
        <path fill="#bbcea6" d="M0 99 57 67 88 74 156 48 203 62 245 53 289 78 341 52 398 78 480 51V120H0Z"/>
        <path fill="#dce5c7" d="M0 116 86 98 152 105 218 76 283 114 338 84 407 97 480 87V120H0Z"/>
        <path d="M31 -8Q11 19 64 42T107 85Q107 105 169 124M408 -5Q382 28 416 73T450 124" fill="none" stroke="#96c9da" strokeWidth="4"/>
        <path d="M-5 93Q74 28 130 58T273 71Q342 98 488 5M73 126Q154 84 203 86T334 26L348 0M177 -5Q160 20 219 39T344 84L383 121" fill="none" stroke="#fff8e5" strokeWidth="5"/>
        <path d="M-5 93Q74 28 130 58T273 71Q342 98 488 5M73 126Q154 84 203 86T334 26L348 0" fill="none" stroke="#e2c68b" strokeWidth="1.4"/>
        </>}
        <path d="M105 86C142 64 177 94 213 69S261 70 280 49 308 57 335 33" fill="none" stroke="#fff9ff" strokeWidth="7"/>
        <path d="M105 86C142 64 177 94 213 69S261 70 280 49 308 57 335 33" fill="none" stroke="#9348e9" strokeWidth="3.5"/>
        <circle cx="105" cy="86" r="5" fill="#9348e9" stroke="white" strokeWidth="2"/>
      </svg>
      <span className="invitation-map-origin">{terrain&&<MapPin size={12}/>} {origin}</span><span className="invitation-map-target"><MapPin size={14}/>龙门温泉</span>
    </div>
    <small>路线示意</small><a href={href} target="_blank" rel="noreferrer">查看路线 <ArrowUpRight size={13}/></a>
    <div className="invitation-map-zoom"><button type="button" aria-label="放大路线" disabled={zoom>=1.6} onClick={()=>setZoom(value=>value+.2)}><Plus size={15}/></button><button type="button" aria-label="缩小路线" disabled={zoom<=1} onClick={()=>setZoom(value=>Math.max(1,value-.2))}><Minus size={15}/></button></div>
  </div>;
}

export function TripHighlights({plan,member,react}:{plan:Plan;member:string;react?:(index:number,liked:boolean)=>void}){
  const items=plan.trip?.highlights;
  if(!items?.length)return null;
  return <section className="trip-highlights" aria-label="这次的小期待"><h3>这次的小期待</h3>
    <div className="trip-highlights-grid">{items.map((item,index)=>{
      const liked=item.hearts?.includes(member)??false;
      return <article key={index}>
        {item.photo&&<img src={item.photo} alt=""/>}
        <div><strong>{item.title}</strong>{react&&<button type="button" aria-label={'我也期待：'+item.title} aria-pressed={liked} onClick={()=>react(index,!liked)}><Heart size={17} fill={liked?'currentColor':'none'}/></button>}</div>
        {item.detail&&<p>{item.detail}</p>}
        {!!item.hearts?.length&&<small>{item.hearts.length} 人也期待</small>}
      </article>;
    })}</div>
  </section>;
}
