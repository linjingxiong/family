import {Plus} from 'lucide-react';
import {type Member} from './domain';
import {type Route} from './pages';
import {Avatar,InterfaceMark} from './ui';

const links=[['home','home','首页'],['book','book','日常账本'],['budget','budget','月度预算'],['pool','pool','家庭预备池'],['plans','plan','家庭计划'],['approval','approval','审批中心'],['analysis','analysis','财务分析']] as const;

const sidebarGlyphs = {
  home: 'M3.5 10.5 12 4l8.5 6.5v8a1.5 1.5 0 0 1-1.5 1.5h-4.5v-5.5h-5V20H5a1.5 1.5 0 0 1-1.5-1.5z',
  book: 'M7 4.5h11a1.5 1.5 0 0 1 1.5 1.5v13.5H7a2.5 2.5 0 0 1 0-5h12.5M7 4.5A2.5 2.5 0 0 0 4.5 7v10m4-8.5H16m-7.5 3H14',
  budget: 'M6 4.5h12A1.5 1.5 0 0 1 19.5 6v12A1.5 1.5 0 0 1 18 19.5H6A1.5 1.5 0 0 1 4.5 18V6A1.5 1.5 0 0 1 6 4.5ZM5 9h14m-7 0v10m-4-6h1m6 0h1m-1 3h1',
  pool: 'M4 12.5 6.8 6h10.4l2.8 6.5v5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM4.5 12.5h4l1.5 2h4l1.5-2h4m-10-3h5',
  plan: 'M7 20V4.5m0 1c4-3 6 3 10 0v8c-4 3-6-3-10 0M4.5 20h5',
  approval: 'M8 5h9a2 2 0 0 1 2 2v12H5V7a2 2 0 0 1 2-2h1m2 0V3h4v2m-5 7 2 2 4-4',
  calendar: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm-1 5h16M8 3v4m8-4v4m-8 8h3m3 0h2',
  analysis: 'M4.5 4.5v13A2 2 0 0 0 6.5 19.5h13m-12-4H11v-5H7.5zm7 0H18V6h-3.5z',
  settings: 'M5 7h4m4 0h6M5 12h9m4 0h1M5 17h1m4 0h9M9 5v4m5 1v4m-8 1v4',
};

function SidebarGlyph({name}:{name:keyof typeof sidebarGlyphs}){
  return <svg className="sidebar-glyph" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={sidebarGlyphs[name]}/>
  </svg>;
}

export function Sidebar({route,go,members,expanded,close,onMember,onInvite,shared=false,sharedFamily=true,templateAdmin=false}:{
  route:Route;go:(route:Route)=>void;members:Member[];expanded:boolean;close:()=>void;
  onMember?:(id:string)=>void;onInvite?:()=>void;shared?:boolean;sharedFamily?:boolean;templateAdmin?:boolean
}){
  function link(page:Route,icon:keyof typeof sidebarGlyphs,label:string){
    const current=route===page;
    return <a href={'#'+page} className={page==='settings'?'settings-nav':undefined} key={page} onClick={event=>{event.preventDefault();go(page);}} aria-current={current?'page':undefined}><SidebarGlyph name={icon}/>{label}</a>;
  }
  return <>
    {expanded&&<button className="mobile-scrim" aria-label="收起导航" onClick={close}/>}
    <aside className={'sidebar '+(expanded?'expanded':'')} aria-label="主导航">
      <a className="brand" href="#home" onClick={event=>{event.preventDefault();go('home');}}><InterfaceMark name="brand"/><span><strong>家有余</strong><small>让家庭财务更有计划</small></span></a>
      <nav>{links.filter(([page])=>!shared||page==='home'||page==='book'||sharedFamily&&(page==='budget'||page==='pool'||page==='plans'||page==='approval'||page==='analysis')).map(([page,icon,label])=>
        page==='plans'&&shared&&sharedFamily?<div className="calendar-nav-group" key={page}>{link(page,icon,label)}{link('calendar','calendar','生活日历')}{link('templates','plan','审批模板')}</div>:link(page,icon,label))}
        {templateAdmin&&link('template-admin','settings','模板管理')}</nav>
      <div className="sidebar-bottom"><div className="sidebar-family"><span>家庭成员</span><div className="avatar-strip">
        {members.filter(member=>member.active).slice(0,4).map(member=>onMember?
          <button key={member.id} aria-label={'切换为'+member.name} onClick={()=>onMember(member.id)}><Avatar member={member} size={34}/></button>:
          <Avatar key={member.id} member={member} size={34}/>)}
        {onInvite&&<button className="add-member" aria-label="邀请成员" onClick={onInvite}><Plus size={17}/></button>}
      </div></div>{link('settings','settings',shared?'家庭管理':'设置')}</div>
    </aside>
  </>;
}
