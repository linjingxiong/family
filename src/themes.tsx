import {useLayoutEffect,useState} from 'react';
import {Check} from 'lucide-react';

const themeStorage='jiayouyu.theme.v1';

const themes=[
  {id:'violet',name:'经典紫',canvas:'#F7F6F9',surface:'#FFFFFF',ink:'#1B1825',accent:'#7135ED',tint:'#F0E9FE'},
  {id:'plum',name:'烟梅紫',canvas:'#F7F3EF',surface:'#FFFDF9',ink:'#302532',accent:'#654360',tint:'#F0E6EF'},
  {id:'forest',name:'深松绿',canvas:'#F5F3EC',surface:'#FFFDF7',ink:'#222A24',accent:'#355D4C',tint:'#E7EEE6'},
  {id:'clay',name:'陶土红',canvas:'#F7F2EA',surface:'#FFFDF9',ink:'#332923',accent:'#8A493B',tint:'#F3E3DA'},
  {id:'slate',name:'墨蓝灰',canvas:'#F2F4F5',surface:'#FBFCFD',ink:'#263140',accent:'#435B78',tint:'#E5ECF3'},
  {id:'bronze',name:'古铜棕',canvas:'#F7F2E9',surface:'#FFFDF8',ink:'#30271E',accent:'#795637',tint:'#F1E6D7'},
  {id:'teal',name:'雾青',canvas:'#F0F5F3',surface:'#FAFDFC',ink:'#253735',accent:'#326465',tint:'#E1EFEC'},
] as const;

type ThemeId=typeof themes[number]['id'];
const isTheme=(id:unknown):id is ThemeId=>themes.some(item=>item.id===id);

function storedTheme():ThemeId{
  try{
    const saved=localStorage.getItem(themeStorage);
    if(isTheme(saved))return saved;
  }catch{/* Privacy settings can disable storage. */}
  return 'violet';
}

export function useTheme(){
  const [theme,setTheme]=useState<ThemeId>(storedTheme);
  useLayoutEffect(()=>{
    const root=document.documentElement;
    const palette=themes.find(item=>item.id===theme)??themes[0];
    const tokens={canvas:palette.canvas,surface:palette.surface,ink:palette.ink,accent:palette.accent,tint:palette.tint};
    if(theme==='violet')delete root.dataset.palette;
    else{
      root.dataset.palette=theme;
      for(const [key,value] of Object.entries(tokens))root.style.setProperty('--theme-'+key,value);
    }
    try{localStorage.setItem(themeStorage,theme);}catch{/* Theme still applies for this session. */}
    return ()=>{
      delete root.dataset.palette;
      for(const key of Object.keys(tokens))root.style.removeProperty('--theme-'+key);
    };
  },[theme]);
  return {theme,setTheme};
}

export function ThemeOptions({theme,onChange}:{theme:ThemeId;onChange:(id:ThemeId)=>void}){
  return <fieldset className="theme-options">
    <legend>主题配色</legend>
    <div className="theme-grid">
      {themes.map(palette=><button type="button" className="theme-option" key={palette.id} aria-pressed={palette.id===theme} onClick={()=>onChange(palette.id)}>
        <span className="theme-swatches" aria-hidden="true">{[palette.accent,palette.tint,palette.canvas].map((color,index)=><i key={index} style={{backgroundColor:color}}/>)}</span>
        <span>{palette.name}</span>{palette.id===theme&&<Check size={14} aria-hidden="true"/>}
      </button>)}
    </div>
  </fieldset>;
}
