import {useEffect,useRef,useState} from 'react';

const theme = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const blend = (name, percent) => `color-mix(in srgb, ${theme(name)} ${percent}%, transparent)`;

/** Paints the design into the real photo. The photo's own brightness (folds, shadows, fabric weave) shades the ink, so it looks printed, not pasted. */
function paintPhoto(canvas,photo,dimg,d){
  const W=photo.naturalWidth,H=photo.naturalHeight;canvas.width=W;canvas.height=H;
  const g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(photo,0,0,W,H);
  if(!dimg||!d)return;
  const dw=Math.max(2,Math.round(W*d.size/400)),dh=Math.max(2,Math.round(dw*dimg.naturalHeight/dimg.naturalWidth));
  const x0=Math.round(W*d.px/100-dw/2),y0=Math.round(H*d.py/100-dh/2);
  const L=document.createElement('canvas');L.width=dw;L.height=dh;const lg=L.getContext('2d',{willReadFrequently:true});lg.drawImage(dimg,0,0,dw,dh);
  const ix=Math.max(0,x0),iy=Math.max(0,y0),ex=Math.min(W,x0+dw),ey=Math.min(H,y0+dh);
  if(ex<=ix||ey<=iy)return;
  let bg;try{bg=g.getImageData(ix,iy,ex-ix,ey-iy)}catch(e){g.drawImage(L,x0,y0);return}   // photo not readable: plain overlay
  const ld=lg.getImageData(0,0,dw,dh),lp=ld.data,bp=bg.data,bw=ex-ix,emb=d.mode==='embroidery';
  let sum=0,cnt=0;for(let i=0;i<bp.length;i+=16){const l=.299*bp[i]+.587*bp[i+1]+.114*bp[i+2];if(l<238){sum+=l;cnt++}}
  const ref=Math.max(20,cnt?sum/cnt:128);
  for(let j=0;j<dh;j++)for(let i=0;i<dw;i++){
    const X=x0+i,Y=y0+j;if(X<ix||X>=ex||Y<iy||Y>=ey)continue;
    const o=(j*dw+i)*4,b=((Y-iy)*bw+(X-ix))*4,l=.299*bp[b]+.587*bp[b+1]+.114*bp[b+2];
    const f=Math.max(.5,Math.min(1.45,1+(l/ref-1)*(emb?.6:1)));
    lp[o]=Math.min(255,lp[o]*f);lp[o+1]=Math.min(255,lp[o+1]*f);lp[o+2]=Math.min(255,lp[o+2]*f);if(!emb)lp[o+3]*=.94;
  }
  lg.putImageData(ld,0,0);
  if(emb){   // raised stitches with a soft shadow underneath
    lg.globalCompositeOperation='source-atop';lg.lineWidth=Math.max(1,dw/150);
    for(let i=-dh;i<dw;i+=Math.max(3,dw/60)){lg.strokeStyle=blend('--accent',45);lg.beginPath();lg.moveTo(i,0);lg.lineTo(i+dh,dh);lg.stroke();lg.strokeStyle=blend('--surface',22);lg.beginPath();lg.moveTo(i+lg.lineWidth*1.6,0);lg.lineTo(i+lg.lineWidth*1.6+dh,dh);lg.stroke()}
    g.save();g.shadowColor=blend('--ink',55);g.shadowBlur=Math.max(2,dw/80);g.shadowOffsetY=Math.max(1,dw/150);g.drawImage(L,x0,y0);g.restore();
  }else g.drawImage(L,x0,y0);
}
const clamp=v=>Math.max(0,Math.min(100,v));
export default function PhotoStage({photo,name,design,onMove}){
  const cv=useRef(null),drag=useRef(false),off=useRef({x:0,y:0});
  const [img,setImg]=useState(null),[dimg,setDimg]=useState(null),[plain,setPlain]=useState(false),src=design&&design.src;
  useEffect(()=>{setPlain(false);setImg(null);const im=new Image();im.crossOrigin='anonymous';im.onload=()=>setImg(im);im.onerror=()=>setPlain(true);im.src=photo},[photo]);
  useEffect(()=>{if(!src){setDimg(null);return}const im=new Image();im.onload=()=>setDimg(im);im.src=src},[src]);
  useEffect(()=>{if(img&&cv.current)paintPhoto(cv.current,img,dimg,design&&{px:design.px,py:design.py,size:design.size,mode:design.mode})},[img,dimg,design&&design.px,design&&design.py,design&&design.size,design&&design.mode]);
  const pos=e=>{const r=cv.current.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*100,y:(e.clientY-r.top)/r.height*100}};
  const down=e=>{if(!onMove||!design||!dimg||!img)return;const p=pos(e),hw=design.size/8,hh=design.size/4*(dimg.naturalHeight/dimg.naturalWidth)*(img.naturalWidth/img.naturalHeight)/2;
    if(Math.abs(p.x-design.px)<=hw+2&&Math.abs(p.y-design.py)<=hh+2){drag.current=true;off.current={x:design.px-p.x,y:design.py-p.y};try{e.currentTarget.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault()}};
  const move=e=>{if(!drag.current)return;const p=pos(e);onMove(clamp(p.x+off.current.x),clamp(p.y+off.current.y))};
  const up=()=>{drag.current=false};
  if(plain)return <div className="photobox"><img className="photo" src={photo} alt={name}/>{design&&src&&<img className="overlay still" src={src} alt="Your design" style={{left:design.px+'%',top:design.py+'%',width:design.size/4+'%'}}/>}</div>;
  return <div className="photobox"><canvas ref={cv} role="img" aria-label={name} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{cursor:onMove?'grab':'default'}}/></div>;
}
