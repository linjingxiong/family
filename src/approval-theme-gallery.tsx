import {useState,type ReactNode} from 'react';
import {ArrowUpRight,CalendarDays,Check,Coffee,MapPin,MessageCircle,Ticket,Utensils} from 'lucide-react';
import {Amount,Drawer} from './ui';
import {TravelApplicationPreview} from './travel-application-preview';

const asset=(path:string)=>import.meta.env.BASE_URL+'images/'+path;
const themes=[
  {id:'travel',label:'外出游玩',title:'惠州 · 龙门温泉之旅',image:'approval-themes/autumn-hot-spring.webp'},
  {id:'purchase',label:'家庭采购',title:'买一台家庭咖啡机',amount:249900,image:'plan-covers/coffee.webp'},
  {id:'show',label:'电影与演出',title:'周五一起看脱口秀',amount:36000,image:null},
  {id:'celebration',label:'聚餐与庆祝',title:'结婚纪念日晚餐',amount:52000,image:'approval-themes/anniversary-dinner.webp'},
] as const;
type Theme=typeof themes[number];

function ReviewCard({theme,close,children}:{theme:Exclude<Theme,{id:'travel'}>;close:()=>void;children:ReactNode}){
  const [decision,setDecision]=useState<'yes'|'no'>();
  const [message,setMessage]=useState('');
  const [writing,setWriting]=useState(false);
  return <Drawer title={theme.title} kicker={theme.label} presentation="theme-review" onClose={close} footer={<div className="theme-review-footer">
      {writing&&!decision&&<label className="theme-gallery-message">审批留言<textarea value={message} onChange={e=>setMessage(e.currentTarget.value)} maxLength={250}/></label>}
      <div className="theme-review-actions">{decision?<><span className="theme-gallery-result" role="status">{decision==='yes'?<Check size={17}/>:null}{decision==='yes'?'已同意（示例）':'已不同意（示例）'}{message.trim()&&' · '+message.trim()}</span><button className="button outline" onClick={()=>{setDecision(undefined);setWriting(false);setMessage('');}}>重置预览</button></>:<>
        <button className="text-button" type="button" aria-expanded={writing} onClick={()=>setWriting(value=>!value)}><MessageCircle size={17}/>添加留言</button>
        <button className="button outline" onClick={()=>setDecision('no')}>不同意</button><button className="button primary" onClick={()=>setDecision('yes')}>同意</button>
      </>}</div>
    </div>}>
    <div className="theme-gallery-total"><span>申请总额</span><strong><Amount n={theme.amount}/></strong></div>
    <div className="theme-gallery-section">{children}</div>
  </Drawer>;
}

export function ApprovalThemeGallery(){
  const [active,setActive]=useState<Theme|undefined>(()=>new URLSearchParams(location.search).get('theme')==='travel'?themes[0]:undefined);
  return <main className="theme-gallery">
    <header className="theme-gallery-top"><a href="?workspace=shared#plans">家有余</a><span>本地示例 · 审批主题</span></header>
    <div className="theme-gallery-intro"><h1>审批主题预览</h1><p>同一份家庭决定，四种不同的呈现方式。</p></div>
    <div className="theme-gallery-grid">
      {themes.map(theme=><button key={theme.id} className="theme-gallery-entry" onClick={()=>setActive(theme)}>
        <span className="theme-entry-cover">{theme.image?<img src={asset(theme.image)} alt=""/>:<span className="theme-entry-ticket"><Ticket size={41} strokeWidth={1.4}/><span>双人票</span></span>}</span>
        <span className="theme-entry-caption"><span><small>{theme.label}</small><strong>{theme.title}</strong></span><ArrowUpRight size={19} aria-hidden="true"/></span>
      </button>)}
    </div>
    {active?.id==='travel'?<TravelApplicationPreview close={()=>setActive(undefined)}/>:active&&<ReviewCard key={active.id} theme={active} close={()=>setActive(undefined)}>
      {active.id==='purchase'?<>
        <div className="gallery-product"><img src={asset('plan-covers/coffee.webp')} alt="家用咖啡机示例"/><div><span className="gallery-kicker"><Coffee size={16}/>商品详情</span><p>周末可以在家做两杯拿铁。</p><dl><dt>规格</dt><dd>半自动 · 1.8 L 水箱</dd><dt>购买渠道</dt><dd>品牌官方旗舰店</dd><dt>保修</dt><dd>一年</dd></dl></div></div>
        <div className="gallery-alternative"><strong>备选方案</strong><span>紧凑款 · ¥1,899</span><small>少 ¥600，水箱较小。两款均含一年保修。</small></div>
      </>:active.id==='show'?<>
        <div className="gallery-ticket"><div className="gallery-ticket-main"><span className="gallery-kicker"><Ticket size={16}/>双人票</span><h3>12月11日 · 周五 20:00</h3><p><MapPin size={16}/>周末喜剧剧场</p></div><div className="gallery-ticket-stub"><strong>2 张</strong><span>中区 · 06 / 07</span><span>¥180 / 张</span></div></div>
        <div className="gallery-alternative"><strong>购票截止</strong><span>12月10日 22:00</span><small>散场后可以去吃夜宵。</small></div>
      </>:<>
        <div className="gallery-dinner"><img src={asset('approval-themes/anniversary-dinner.webp')} alt="纪念日晚餐示例"/></div>
        <div className="gallery-dinner-info"><span><CalendarDays size={16}/>12月20日 · 19:00</span><span><MapPin size={16}/>窗边双人桌 · 待订位</span></div>
        <div className="gallery-alternative"><strong className="gallery-kicker"><Utensils size={16}/>菜单</strong><span>双人晚餐 ¥460 · 甜品 ¥60</span><small>想留一个晚上，慢慢吃饭，好好聊聊。</small></div>
      </>}
    </ReviewCard>}
  </main>;
}
