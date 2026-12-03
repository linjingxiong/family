import {useState} from 'react';
import {newFamily,savePlan,setBudget,settleBudget,vote,yuan,type Family} from './domain';
import {Plans} from './pages';
import {SharedPlanPanel,type SharedPlanAction} from './panels';
import {Sidebar} from './navigation';

const id='huizhou-weekend';
const reviewer='reviewer';
const photo=(file:string)=>import.meta.env.BASE_URL+'images/plan-covers/'+file;

export function previewFamily(){
  const {family,member}=newFamily('小熊家','小熊爸爸');
  family.members[0].photo='/images/avatars/bear.webp';
  family.members.push({id:reviewer,name:'小兔妈妈',photo:'/images/avatars/rabbit.webp',active:true,role:'管理员'});
  family.budgetDate='2026-12-03';
  setBudget(family,'2026-11',{travel:yuan(1800)},true);
  settleBudget(family,'2026-11',member);
  savePlan(family,{id,author:member,name:'周六去惠州泡温泉',category:'travel',date:'2026-12-05',endDate:'2026-12-05',
    reason:'周末去龙门泡温泉。',description:'',amount:yuan(1000),
    costs:[{name:'住宿',amount:yuan(680)},{name:'交通',amount:yuan(140)},{name:'晚餐',amount:yuan(180)}],
    trip:{destination:'惠州 · 龙门温泉',activity:'温泉',cover:'atmosphere',highlights:[
      {title:'砂锅粥',detail:'晚餐 ¥180 · 已计入预算',photo:photo('trip-preview-congee.webp')},
      {title:'山景汤池',detail:'含在住宿费用内',photo:photo('hot-spring.webp')},
      {title:'睡到自然醒',detail:'午饭后再出发',photo:photo('trip-preview-linen.webp')},
    ]}},true);
  return family;
}

export function TripPreview(){
  const [family,setFamily]=useState(previewFamily);
  const [open,setOpen]=useState(true);
  async function save(action:SharedPlanAction):Promise<Family>{
    const next=structuredClone(family);
    const trip=next.plans[0].trip!;
    if(action.operation==='vote')vote(next,id,reviewer,action.yes);
    if(action.operation==='trip-reaction'){
      const item=trip.highlights![action.index];
      item.hearts=action.liked?[reviewer]:[];
    }
    setFamily(next);
    return next;
  }
  const show=()=>setOpen(true);
  return <div className="shell trip-preview-shell">
    <Sidebar route="plans" go={show} members={family.members} expanded={false} close={()=>{}} shared sharedFamily/>
    <main className="main page-plans">
      <div className="utility"><button type="button" className="button outline" onClick={()=>{setFamily(previewFamily());show();}}>重置审批预览</button></div>
      <Plans f={family} m="2026-12" open={show} go={show} approval={false} member={reviewer} shared/>
    </main>
    {open&&<SharedPlanPanel f={family} member={reviewer} type="plan-detail" id={id} example save={save} onView={show} onEdit={show} onClose={()=>setOpen(false)}/>}
  </div>;
}
