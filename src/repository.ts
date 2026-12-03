import {demo,type Workspace} from './domain';
export type Store={active:string;workspaces:Workspace[]};
export const storeKey='jiayouyu.family.v1';
export function loadStore():{store:Store;warning:string}{
  try{
    const raw=localStorage.getItem(storeKey);
    if(raw){
      const parsed=JSON.parse(raw) as Store;
      if(Array.isArray(parsed.workspaces)&&parsed.workspaces.some(w=>w.family.id===parsed.active))return {store:parsed,warning:''};
      throw Error('Invalid workspace');
    }
    return {store:{active:'demo',workspaces:[demo()]},warning:''};
  }catch{
    return {store:{active:'demo',workspaces:[demo()]},warning:'读取本机记录失败，暂时显示独立演示空间。'};
  }
}
export function writeStore(next:Store){
  try{localStorage.setItem(storeKey,JSON.stringify(next));}
  catch{throw Error('当前无法保存到浏览器。可能是存储空间已满，请缩小附件后重试。');}
}
