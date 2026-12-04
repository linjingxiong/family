import type {CSSProperties} from 'react';

export type SizeMode='fixed'|'fill'|'hug'|'ratio';
export type LayoutProps={
  direction?:'column'|'row'|'grid'|'collapse';
  widthMode?:SizeMode;heightMode?:SizeMode;width?:number;height?:number;
  minWidth?:number;maxWidth?:number;minHeight?:number;maxHeight?:number;
  aspectWidth?:number;aspectHeight?:number;weight?:number;columns?:number;
  gap?:number;paddingTop?:number;paddingRight?:number;paddingBottom?:number;paddingLeft?:number;
  alignItems?:'start'|'center'|'end'|'stretch';justifyItems?:'start'|'center'|'end'|'between';
  stack?:boolean;
  cornerRadius?:number;cornerTopLeft?:number;cornerTopRight?:number;cornerBottomRight?:number;cornerBottomLeft?:number;
  backgroundColor?:string;backgroundOpacity?:number;borderWidth?:number;borderColor?:string;
  shadow?:boolean;shadowX?:number;shadowY?:number;shadowBlur?:number;shadowSpread?:number;shadowColor?:string;
};
export const canvasWidth=640;
const aspect=(layout:LayoutProps)=> (layout.aspectWidth??16)+' / '+(layout.aspectHeight??9);
export function geometry(layout?:LayoutProps):CSSProperties|undefined{
  if(!layout)return;
  const width=layout.widthMode;
  const height=layout.heightMode;
  const corners=[layout.cornerTopLeft,layout.cornerTopRight,layout.cornerBottomRight,layout.cornerBottomLeft];
  const opacity=layout.backgroundOpacity??(layout.backgroundColor?100:0);
  return {
    borderRadius:corners.some(value=>value!==undefined)?corners.map(value=>(value??layout.cornerRadius??0)+'px').join(' '):layout.cornerRadius,
    border:layout.borderWidth?layout.borderWidth+'px solid '+(layout.borderColor??'#e5e7eb'):undefined,
    backgroundColor:opacity>0?'color-mix(in srgb, '+(layout.backgroundColor??'#ffffff')+' '+opacity+'%, transparent)':undefined,
    boxShadow:layout.shadow?[layout.shadowX??0,layout.shadowY??3,layout.shadowBlur??10,layout.shadowSpread??0].map(value=>value+'px').join(' ')+' '+(layout.shadowColor??'#dcd9e8'):undefined,
    width:width==='fixed'?(layout.width??240):width==='hug'?'fit-content':width==='ratio'&&height==='fixed'?
      Math.round((layout.height??160)*(layout.aspectWidth??16)/(layout.aspectHeight??9)):undefined,
    height:height==='fixed'?(layout.height??160):height==='hug'?'fit-content':undefined,
    minWidth:layout.minWidth,maxWidth:layout.maxWidth!==undefined?'min(100%, '+layout.maxWidth+'px)':undefined,
    minHeight:layout.minHeight,maxHeight:layout.maxHeight,
    overflowY:layout.maxHeight!==undefined?'auto':undefined,
    aspectRatio:width==='ratio'||height==='ratio'?aspect(layout):undefined,
    flexGrow:width==='fill'?layout.weight??1:undefined,
    flexBasis:width==='fill'?0:undefined,
    alignSelf:height==='fill'?'stretch':undefined,
  };
}
export function flow(layout:LayoutProps|undefined,columns:number,ratio?:number[]):CSSProperties{
  return {
    '--tpl-track':ratio?.length===columns?ratio.map(n=>'minmax(0,'+n+'fr)').join(' '):'repeat('+columns+',minmax(0,1fr))',
    '--tpl-flow-gap':(layout?.gap??8)+'px',alignItems:layout?.alignItems??'start',
    justifyContent:layout?.justifyItems==='between'?'space-between':layout?.justifyItems,
    paddingBlockStart:layout?.paddingTop,paddingInlineEnd:layout?.paddingRight,
    paddingBlockEnd:layout?.paddingBottom,paddingInlineStart:layout?.paddingLeft,
  } as CSSProperties;
}
