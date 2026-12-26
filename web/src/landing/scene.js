// The landing page: the 3D table and everything on it that reacts.
// mount(root, data) starts it and returns a function that takes it all away again.
import * as T from 'three';
import ART from '../ui/art.json';
import { LOOKS, SHEETS, flat } from '../ui/flat';
import { HEAD, cardsHtml, hitsHtml, search, stand as picture } from './cards';
T.ColorManagement.enabled=false;

const $=i=>document.getElementById(i), V=(x,y,z)=>new T.Vector3(x,y,z);
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t;
const ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
const WORK='<i class="spin" aria-hidden="true"></i>Working on it';

export function mount(root,data){
const stop=[];let dead=false;
const on=(t,e,f,o)=>{t.addEventListener(e,f,o);stop.push(()=>t.removeEventListener(e,f,o))};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const FONT=getComputedStyle(document.documentElement).getPropertyValue('--gabarito').split(',')[0]+', sans-serif';
let LIST=data.lists, person=data.person, currency=data.currency;
let tab='open',tabT=1,group='all',look=0,name='',hop=9,night=document.documentElement.dataset.mode==='dark'?1:0;
const canvas=document.createElement('canvas');canvas.id='gl';canvas.setAttribute('aria-hidden','true');$('stage').append(canvas);

/* ---------- which scroll position shows which beat ---------- */
let anchors=[];
function measure(){
  const V0=innerHeight;anchors=[{y:0,s:0}];
  document.querySelectorAll('.step').forEach(e=>{const c=e.querySelector('[data-s]');if(!c)return;const a=+c.dataset.s,b=+(c.dataset.e||a),t=e.getBoundingClientRect().top+scrollY;anchors.push({y:t,s:a},{y:t+e.offsetHeight-V0,s:b})});
}
const where=y=>{let i=0;while(i<anchors.length-2&&y>=anchors[i+1].y)i++;const A=anchors[i],B=anchors[i+1];return A.s+(B.s-A.s)*clamp((y-A.y)/Math.max(1,B.y-A.y))};
const go=(id,jump)=>{const e=$(id);if(e)scrollTo({top:e.getBoundingClientRect().top+scrollY+(e.classList.contains('step')?(id==='top'?0:innerHeight*.12):-64),behavior:calm||jump?'instant':'smooth'})};
on(window,'click',e=>{const a=e.target.closest('a[href^="#"],a[href^="/#"]');if(a){e.preventDefault();go(a.getAttribute('href').replace(/^\/?#/,''))}});

/* ---------- the table ---------- */
function table(){
const gl=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
gl.outputColorSpace=T.LinearSRGBColorSpace; // every colour below is already screen colour
stop.push(()=>{gl.dispose();gl.forceContextLoss()});
gl.setClearColor('#CFE7FF');
const scene=new T.Scene(), cam=new T.PerspectiveCamera(28,1,1,160);

/* ---------- light shared by every material ---------- */
const U={uL:{value:new T.Vector2(.3,.72)},uTime:{value:0},uSky:{value:new T.Color('#B4D5F7')},uFar:{value:1},uDark:{value:0},uLit:{value:new T.Color()},uShade:{value:new T.Color()}};
const GOBO=`
uniform vec2 uL; uniform vec3 uSky; uniform float uFar; uniform float uDark; uniform vec3 uLit; uniform vec3 uShade;
// night: one warm pool of light in the middle of every scene, which stand 70 apart
float spot(vec2 p){p.x-=floor(p.x/70.+.5)*70.;p=(p-vec2(0.,1.2))/vec2(9.,6.5);return exp(-dot(p,p));}
float grain(){return (fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;} // keeps slow dark fades from showing steps
vec3 navy(vec3 c){return dot(c,vec3(.3,.59,.11))*vec3(.6,.72,1.);}
float pane(vec2 p){ // sunlight through a window, thrown across the table
  if(uDark>.5)return mix(.7,1.,spot(p));
  p-=uL*9.; p.x-=p.y*.22; vec2 c=vec2(mod(p.x+12.,24.)-12., mod(p.y+13.,30.)-15.);
  vec2 q=vec2(abs(abs(c.x)-5.3),abs(abs(c.y)-6.6)); vec2 h=vec2(5.05,6.35);
  vec2 e=smoothstep(h+.2,h-.2,q); float d=distance(vec3(p.x,0.,p.y),cameraPosition); return mix(e.x*e.y,.75,smoothstep(26.,48.,d/uFar)); }
float fogAt(vec3 w){return smoothstep(34.,82.,length(w-cameraPosition)/uFar);}`;
const mat=(vertexShader,fragmentShader,uniforms={},o={})=>new T.ShaderMaterial({vertexShader,fragmentShader:GOBO+fragmentShader,uniforms:{...U,...uniforms},...o});
const glass={transparent:true,premultipliedAlpha:true,depthWrite:false};

/* ---------- table ---------- */
const table=new T.Mesh(new T.PlaneGeometry(640,200).rotateX(-Math.PI/2),mat(
`varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
`varying vec3 w;void main(){float g=pane(w.xz);vec3 c=mix(uShade,uLit,g);if(uDark>.5)c+=vec3(.21,.19,.14)*spot(w.xz)+grain();gl_FragColor=vec4(mix(c,uSky,fogAt(w)),1.);}`));
table.position.x=40; scene.add(table);
/* night only: the hall behind, from the horizon up to a deeper navy. uHor is the height of the horizon on the screen */
const hall=new T.Mesh(new T.PlaneGeometry(2,2),mat(`varying float y;void main(){y=position.y;gl_Position=vec4(position.xy,1.,1.);}`,
`uniform float uHor;varying float y;void main(){gl_FragColor=vec4(mix(uSky,vec3(.0235,.051,.141),smoothstep(0.,1.,(y-uHor)/max(1.-uHor,.25)))+grain(),1.);}`,{uHor:{value:0}},{depthTest:false,depthWrite:false}));
hall.renderOrder=-10;hall.frustumCulled=false;hall.visible=false;scene.add(hall);

/* ---------- textures ---------- */
const load=u=>{const t=new T.TextureLoader().load(u,()=>{dirty=true});t.premultiplyAlpha=true;t.anisotropy=4;return t};
let dirty=true;
const art=load('/'+SHEETS.art), shTex=load('/'+SHEETS.shadow);
const label=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),t=new T.CanvasTexture(c);
  const d=()=>{if(dead)return;x.clearRect(0,0,128,128);x.fillStyle='#6B4300';x.font=`800 56px ${FONT}`;x.textAlign='center';x.fillText('$20',64,84);t.needsUpdate=true;dirty=true};
  d();document.fonts?.load(`800 56px ${FONT}`).then(d,()=>{});return t})();

/* ---------- one acrylic stand ---------- */
const printMat=mat(
`varying vec2 u;varying vec3 w;void main(){u=uv;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
`uniform sampler2D map;varying vec2 u;varying vec3 w;void main(){vec4 c=texture2D(map,u);if(c.a<.01)discard;c.rgb*=mix(.93,1.03,smoothstep(0.,4.,w.y));c.rgb=mix(c.rgb,uSky*c.a,fogAt(w)*.85);gl_FragColor=c;}`,
{map:{value:art}},{...glass,side:T.DoubleSide});
const bodyMat=mat(
`varying vec3 n;varying vec3 w;varying vec3 o;varying vec3 l;void main(){l=position;n=normalize(mat3(modelMatrix)*normal);o=normal;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
`varying vec3 n;varying vec3 w;varying vec3 o;varying vec3 l;void main(){
 vec3 v=normalize(cameraPosition-w);float face=smoothstep(.86,.99,abs(o.z));
 float f=pow(1.-abs(dot(normalize(n),v)),2.);
 // moving reflection of the window on the front face
 float s=l.x*.75+l.y*.42-uL.x*5.+w.x*.13+cameraPosition.x*.05;float b=mod(s,3.4);
 float glare=(smoothstep(.0,.05,b)*smoothstep(.62,.57,b)*.30+smoothstep(.74,.79,b)*smoothstep(.98,.93,b)*.20)*step(0.,o.z);
 float up=clamp(o.y*.5+.5,0.,1.);
 vec3 edge=mix(vec3(.36,.66,.90),vec3(1.),smoothstep(.35,.95,up+f*.25));
 edge=mix(edge,mix(vec3(.42,.52,.78),vec3(.77,.83,.97),up),uDark);
 float a=mix(.9,mix(.09,.05,uDark)+glare*mix(1.,.62,uDark)+f*.25,face);vec3 c=mix(edge,vec3(1.),face);
 a*=1.-fogAt(w)*.6;gl_FragColor=vec4(c*a,a);}`,{},{...glass});
const shadowMat=mat(
`varying vec2 u;varying vec3 w;varying float h;uniform vec2 uL;void main(){u=uv;vec3 p=(modelMatrix*vec4(position,1.)).xyz;h=p.y;w=vec3(p.x+p.y*uL.x,.012+p.y*.0004,p.z+p.y*uL.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`
,`uniform sampler2D map;varying vec2 u;varying vec3 w;varying float h;void main(){vec4 c=texture2D(map,u,clamp(h*.35-.2,0.,3.));c*=mix(mix(.5,.74,pane(w.xz)),mix(.42,.62,pane(w.xz)),uDark)*(1.-fogAt(w));gl_FragColor=c;}`
,{map:{value:shTex}},{...glass,side:T.DoubleSide});
const W=ART.cols, H=ART.rows, geos={};
function geo(id){
  if(geos[id])return geos[id];
  const {c,p}=ART.s[id], X=x=>(x-160)/100, Y=y=>(444-y)/100;
  const shape=new T.Shape(p.map(([x,y])=>new T.Vector2(X(x),Y(y))));
  const body=new T.ExtrudeGeometry(shape,{depth:.13,bevelEnabled:true,bevelThickness:.03,bevelSize:.035,bevelSegments:2,curveSegments:1}).translate(0,0,-.065);
  const pl=new T.PlaneGeometry(3.2,4.8).translate(0,2.04,0), u=pl.attributes.uv;
  for(let i=0;i<u.count;i++)u.setXY(i,(c[0]+u.getX(i))/W,1-(c[1]+1-u.getY(i))/H);
  return geos[id]={body,pl};
}
const stands=[];
function stand(id,x,z,o={}){
  const g=new T.Group(), a=geo(id), s=o.s||1;
  const pr=new T.Mesh(a.pl,printMat), bo=new T.Mesh(a.body,bodyMat), sh=new T.Mesh(a.pl,shadowMat);
  bo.position.z=.02; sh.renderOrder=-2; sh.frustumCulled=false; g.add(pr,bo,sh); g.scale.setScalar(s); scene.add(g);
  const st={id,g,pr,bo,sh,x,z,s,y:o.y??.17,rx:0,ry:o.ry||0,wob:0,lift:0,show:1,base:o.base!==false,tint:0,flip:o.flip,...o}; stands.push(st); return st;
}

/* ---------- bases, deposit blocks and their shadows (instanced) ---------- */
const blockVS=`attribute vec4 tint;varying vec4 t;varying vec3 n;varying vec3 w;varying vec2 u;void main(){t=tint;u=uv;n=normalize(mat3(instanceMatrix)*normal);w=(instanceMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const blockFS=`uniform sampler2D map;uniform float uBox;varying vec4 t;varying vec3 n;varying vec3 w;varying vec2 u;void main(){
 vec3 v=normalize(cameraPosition-w);float up=smoothstep(.4,.9,n.y);
 vec2 e=min(u,1.-u);float rim=uBox*(1.-smoothstep(.0,.07,min(e.x,e.y)));
 vec3 c=mix(t.rgb*vec3(1.,.93,.82),mix(t.rgb,vec3(1.),.34),up);c=mix(c,vec3(1.),max(rim*.75,(1.-uBox)*pow(1.-abs(dot(n,v)),3.)*.7));
 if(uBox>.5&&n.z>.5&&t.a>.95){vec4 l=texture2D(map,u);c=mix(c,l.rgb/max(l.a,.01),l.a);}
 float a=mix(t.a,t.a*.8,up);c=mix(c,navy(c)*.85,uDark*(1.-smoothstep(.1,.4,t.r-t.b)));c=mix(c,uSky,fogAt(w)*.8);gl_FragColor=vec4(c*a,a);}`;
const softVS=`attribute vec4 tint;attribute vec4 box;varying vec4 t;varying vec2 q;varying vec3 b;varying vec3 w;uniform vec2 uL;void main(){t=tint;
 vec3 p=vec3(instanceMatrix[3]);float grow=.12+p.y*.12;q=position.xz*2.*(box.xy*.5+grow);b=vec3(box.xy*.5,grow);
 vec2 g=p.xz+uL*(p.y+box.z*.5)+q+vec2(0.);w=vec3(g.x,.008,g.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const softFS=`varying vec4 t;varying vec2 q;varying vec3 b;varying vec3 w;void main(){vec2 d=abs(q)-b.xy+.12;float s=length(max(d,0.))+min(max(d.x,d.y),0.)-.12;
 float a=(1.-smoothstep(-b.z,b.z,s))*mix(.3,.62,pane(w.xz))*box_a;vec3 k=mix(t.rgb,navy(t.rgb)*.3,uDark*(1.-smoothstep(.1,.4,t.r-t.b)));gl_FragColor=vec4(k*a*mix(1.,.55,uDark),a*mix(1.,.35,uDark));}`.replace('box_a','step(.01,t.a)*(1.-fogAt(w))');
function batch(geom,n,box,soft){
  geom=geom.clone(); const tint=new T.InstancedBufferAttribute(new Float32Array(n*4),4); geom.setAttribute('tint',tint);
  const m=new T.InstancedMesh(geom,mat(blockVS,blockFS,{map:{value:label},uBox:{value:box}},{transparent:true,premultipliedAlpha:true}),n);
  const sg=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2); sg.setAttribute('tint',tint);
  const bx=new T.InstancedBufferAttribute(new Float32Array(n*4),4); sg.setAttribute('box',bx);
  const s=new T.InstancedMesh(sg,mat(softVS,softFS,{},glass),n); s.instanceMatrix=m.instanceMatrix;
  m.renderOrder=-1; s.renderOrder=-3; m.frustumCulled=s.frustumCulled=false; scene.add(s,m);
  const M=new T.Matrix4(),q=new T.Quaternion(),E=new T.Euler();
  return {set(i,x,y,z,sx,sy,sz,c,a,ry=0){M.compose(V(x,y,z),q.setFromEuler(E.set(0,ry,0)),V(sx,sy,sz));m.setMatrixAt(i,M);tint.setXYZW(i,c.r,c.g,c.b,a);bx.setXYZW(i,sx*soft[0],sz*soft[1],sy*soft[2],0)},
    done(){m.instanceMatrix.needsUpdate=tint.needsUpdate=bx.needsUpdate=true}};
}
const rr=(w,h,r)=>{const s=new T.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.absarc(x+w-r,y+r,r,-Math.PI/2,0);s.lineTo(x+w,y+h-r);s.absarc(x+w-r,y+h-r,r,0,Math.PI/2);s.lineTo(x+r,y+h);s.absarc(x+r,y+h-r,r,Math.PI/2,Math.PI);s.lineTo(x,y+r);s.absarc(x+r,y+r,r,Math.PI,Math.PI*1.5);return s};
const slab=new T.ExtrudeGeometry(rr(1.74,.94,.42),{depth:.12,bevelEnabled:true,bevelThickness:.02,bevelSize:.03,bevelSegments:2,curveSegments:10}).rotateX(-Math.PI/2).translate(0,.02,0);
const CLEAR=new T.Color('#D8F0FF'), GOLD=new T.Color('#FFD24A'), tmp=new T.Color();

/* ---------- the story, one number per beat ----------
   0 full crowd  1 you alone  2 Mina arrives  3 the fans join  4 the deposit is locked
   5 the big box lands  6 everyone has an album  7 Mina disappears  8 the deposit pays back  9 what organisers put down  10 orders to join  11 your own stand */
const HERO=0,ALONE=1,MINA=2,CROWD=3,LOCK=4,BOX=5,HAPPY=6,LEAVE=7,PAY=8,ORGS=9,ORDERS=10,CTA=11,X={orgs:70,orders:140,cta:210};

/* ---------- cast ---------- */
const MX=0,MZ=1.5, BW=.5,BD=.56,BH=.6,TOP=.74; // TOP: height of the clear box she stands on
const mina=stand('mina',MX,MZ,{s:1.18,y:.17}), you=stand('you',3.7,MZ+.1,{s:1.06});
const fans=[...Array(39)].map((_,i)=>stand('f'+i,0,0,{ry:((i*37)%11-5)*.018}));
const parcels=[...Array(40)].map(()=>stand('parcel',0,0,{s:.46,y:.1,ps:1}));
const album=stand('album',0,0,{s:.62,y:.1,ps:1}), postage=stand('parcel',0,0,{s:1.12}), bigBox=stand('parcel',0,0,{s:1.5});
const trio=[['mina',10],['org2',8.5],['org3',7]].map(([id,n],i)=>stand(id,X.orgs,0,{s:1.1,y:n*.2,base:false,n,i}));
const goods=['album','cards','light'].map((id,i)=>stand(id,X.orders,0,{s:1.1,i}));
const eager=[[3,11],[8,2],[5,20]].flatMap(([a,b],i)=>[stand('f'+a,0,-2.6,{s:.86,i,d:-1.55}),stand('f'+b,0,-2.9,{s:.86,i,d:1.55})]); // fans waiting around an empty stand
const held=[['cards',2],['light',5],['cards',14],['light',12]].map(([id,f])=>stand(id,0,0,{s:.36,y:1.02,base:false,f}));
const me=stand('you',X.cta,0,{s:1.5,y:.86,base:false}), guests=[0,1,5,3,8,2,4,6].map((f,i)=>stand('f'+f,X.cta+(i-3.5)*3.1+(i%2)*.5,-4.6-(i%3)*1.5,{ry:.02*(i%3-1)})), bird=stand('bird',X.cta+3.7,1,{s:.72});
const bases=batch(slab,stands.length+1,0,[1.74,.94,.16]), box=new T.BoxGeometry(1,1,1).translate(0,.5,0);
const blocks=batch(box,40,1,[1,1,1]), slabs=batch(box,26,1,[1,1,1]);
/* the clear box that locks the deposit in, and its padlock */
const vault=new T.Mesh(box,mat(`varying vec2 u;varying vec3 n;varying vec3 w;void main(){u=uv;n=normal;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
`uniform float uA;varying vec2 u;varying vec3 n;varying vec3 w;void main(){vec2 s=abs(n.y)>.5?vec2(5.3,2.56):abs(n.x)>.5?vec2(2.56,.74):vec2(5.3,.74);vec2 e=min(u,1.-u)*s;float r=1.-smoothstep(.0,.07,min(e.x,e.y));
 float g=mod(u.x*s.x+u.y*s.y*.6+cameraPosition.x*.05,2.2);float a=(.10+r*.8+(smoothstep(0.,.05,g)*smoothstep(.45,.4,g))*.14)*uA;gl_FragColor=vec4(mix(mix(vec3(.75,.9,1.),vec3(1.),r),vec3(.77,.83,.97),uDark)*a,a);}`,{uA:{value:1}},{...glass,side:T.DoubleSide}));
vault.scale.set(5.3,TOP,2.56);vault.position.set(MX,0,MZ);vault.renderOrder=1;scene.add(vault);
const padlock=stand('lock',MX,MZ+1.42,{s:.27,y:.02,base:false});
const RED=new T.Color('#D9302A'), plinth=batch(slab,1,0,[1.74,.94,.16]);

/* night only: a faint glow around the head of every light stick, in the colour of the stick. The fans all hold theirs in the same place */
const STICK={light:'#FF7FA6',f0:'#FF7FA6',f23:'#FF7FA6',f30:'#FF7FA6',f38:'#FF7FA6',f3:'#4D82FF',f33:'#4D82FF',f5:'#B6A0F5',f8:'#FFD65A',f24:'#FFD65A',f11:'#7FD3BE',f35:'#7FD3BE',f18:'#FF8A3C',f20:'#F0524B'};
const near=new T.PlaneGeometry(2.6,2.6).translate(1.14,3.14,0),wide=new T.PlaneGeometry(5.4,5.4).translate(0,2.94,0),glows={};
near.boundingSphere=wide.boundingSphere=new T.Sphere(V(0,2.04,0),5); // the middle of the picture, so the glow is drawn just before it
const glow=(o,id)=>{if(o.halo){o.g.remove(o.halo);o.halo=null}const c=STICK[id];if(!c)return;
  glows[c]??=mat(`varying vec2 u;varying vec3 w;void main(){u=uv*2.-1.;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
`uniform vec3 hue;varying vec2 u;varying vec3 w;void main(){float d=clamp(1.-length(u),0.,1.);gl_FragColor=vec4(hue*d*d*.6*(1.-fogAt(w)),0.);}`,{hue:{value:new T.Color(c)}},glass);
  o.halo=new T.Mesh(id==='light'?wide:near,glows[c]);o.halo.position.z=-.12;o.halo.visible=!!night;o.g.add(o.halo)};

let plateInk='#fff';
/* your name on the base */
const plate=(()=>{const c=document.createElement('canvas');c.width=768;c.height=128;const x=c.getContext('2d'),t=new T.CanvasTexture(c);t.anisotropy=4;
  const m=new T.Mesh(new T.PlaneGeometry(3.6,.6),new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false}));m.position.set(X.cta,.45,1.13);m.renderOrder=3;scene.add(m);
  return n=>{x.clearRect(0,0,768,128);x.fillStyle=plateInk;let z=92;do{x.font=`800 ${z}px ${FONT}`;z-=4}while(x.measureText(n).width>700);x.textAlign='center';x.textBaseline='middle';x.fillText(n,384,70);t.needsUpdate=true}})();

/* confetti */
const C={uT:{value:9},uO:{value:V(0,0,0)}};
const paper=(()=>{const n=170,g=new T.PlaneGeometry(.17,.26),d=new Float32Array(n*4),c=new Float32Array(n*3),k=['#D9302A','#2F6BFF','#FFD65A','#FF7FA6','#7FD3BE','#ffffff'].map(h=>new T.Color(h));
  for(let i=0;i<n;i++){d.set([Math.random()*6.28,1.5+Math.random()*5,7+Math.random()*6,Math.random()*6.28],i*4);const q=k[i%6];c.set([q.r,q.g,q.b],i*3)}
  g.setAttribute('d',new T.InstancedBufferAttribute(d,4));g.setAttribute('col',new T.InstancedBufferAttribute(c,3));
  const m=new T.InstancedMesh(g,new T.ShaderMaterial({side:T.DoubleSide,transparent:true,uniforms:C,vertexShader:`attribute vec4 d;attribute vec3 col;varying vec3 c;varying float a;uniform float uT;uniform vec3 uO;void main(){c=col;float t=uT;a=1.-smoothstep(2.6,3.4,t);float v=1.-exp(-t*1.6);
   vec3 p=uO+vec3(cos(d.x)*d.y*v*1.6,d.z*v*.85-t*t*.75,sin(d.x)*d.y*v*.7);float r=d.w+t*5.;vec3 q=position;q=vec3(q.x*cos(r)-q.y*sin(r)*.4,q.x*sin(r)+q.y*cos(r),q.y*sin(r*1.3));p.y=max(p.y,.03);gl_Position=projectionMatrix*viewMatrix*vec4(p+q,1.);}`,fragmentShader:`varying vec3 c;varying float a;void main(){gl_FragColor=vec4(c,a);}`}),n);
  m.frustumCulled=false;m.renderOrder=5;scene.add(m);return m})();
const burst=(x,y,z)=>{C.uO.value.set(x,y,z);C.uT.value=calm?9:0};

/* ---------- layout and camera for the current shape of screen ---------- */
let w=0,h=0,tall=false,phone=false,keys=[],pr=Math.min(devicePixelRatio||1,1.75),out={x:6.4,z:3.8};
const cardH=n=>document.querySelector(`[data-s="${n}"],[data-k="${n}"]`).offsetHeight;
/* phones open on a small group that fits the screen, with two rows further back that run off its edges */
const FRONT={1:[-3.6,1.2],3:[-2.15,-1.7],8:[2.15,-1.7],2:[-4.3,-3.4],4:[4.25,-3.4]}, YOU={x:3.8,z:1.3};let youLook='you';
const rest=[...Array(39).keys()].filter(i=>!FRONT[i]&&!held.some(o=>o.f===i)), GROUP={...FRONT};
[[9,-14,2.25],[10,-21,2.35]].forEach(([n,z,gap],r)=>{for(let k=0;k<n;k++)GROUP[rest[r*9+k]]=[(k-(n-1)/2)*gap+((k*7)%3-1)*.12,z+((k*5)%3-1)*.35]});
/* on phones two more rows stand on steps behind those, up to just below the Browse orders button. They only appear on the first screen */
const copies=[5,12,14,16,11,9,6,0].map((f,i)=>stand('f'+f,0,0,{ry:((i*37)%11-5)*.018,show:0,base:false}));
stands.forEach(o=>glow(o,o.id));
const back=[...rest.slice(19,31).map(i=>fans[i]),...copies], ROWS=[[0,15,1,2,13,3,4,14,5,12],[16,6,7,19,8,9,18,10,17,11]].map(r=>r.map(i=>back[i]));
const tallest=ids=>.17+Math.max(...ids.flatMap(id=>ART.s[id].p.map(p=>(444-p[1])/100)));
/** `line` turns a height and a depth into a place on the screen. The last row ends 20px below the button. */
function seatBack(line,end,wide){
  back.forEach(o=>{o.seat=null});
  const ids=(a,b)=>tallest(rest.slice(a,b).map(i=>'f'+i)), front=line(ids(0,9),-14), start=line(ids(9,19),-21);
  const step=(row,z,y)=>{const H=tallest(row.map(o=>o.id));let lo=-9,hi=20;for(let i=0;i<24;i++){const m=(lo+hi)/2;if(line(H+m,z)>y)lo=m;else hi=m}return lo};
  const put=(row,z,up,half)=>{const gap=Math.max(2.3,wide(z)/9.4);row.forEach((o,k)=>{o.seat=[(k-4.5)*gap+half*gap+((k*7)%3-1)*.1,z,up]})};
  // the row at -21 and the ones behind it share the height above the row at -14 evenly, so every row shows the same part of its faces
  const near=rest.slice(9,19), lift=up=>near.forEach(i=>{GROUP[i].length=2;if(up>0)GROUP[i].push(up)});
  for(const n of[2,1,0]){
    const first=Math.min(start,front+(end-front)/(n+1)), ups=ROWS.slice(0,n).map((r,k)=>step(r,-28-7*k,first+(end-first)*(k+1)/n));
    if(ups.some(up=>up<0))continue;
    lift(first<start?step(near.map(i=>({id:'f'+i})),-21,first):0);ups.forEach((up,k)=>put(ROWS[k],-28-7*k,up,k%2?-.25:.25));
    break;
  }
}
/** Backs the camera away until the group and the whole box fit between the Browse orders button and the scroll button. */
function groupKey(K){
  const pts=[];for(const x of[-2.75,2.75])for(const z of[MZ-1.3,MZ+1.45])pts.push(V(x,0,z),V(x,TOP,z));
  const add=(id,x,y,z,k)=>{for(const[px,py]of ART.s[id].p)pts.push(V(x+(px-160)/100*k,y+(444-py)/100*k,z))};
  add('mina',MX,TOP+.02,MZ,1.18);for(const i in FRONT)add('f'+i,FRONT[i][0],.17,FRONT[i][1],1);
  add(youLook,YOU.x,.17,YOU.z,1.06);
  const hint=$('hint'),floor=document.querySelector('.hero .hold').offsetHeight-(hint.offsetHeight?hint.offsetHeight+14:0);
  // the words and the button stand higher than the group was fitted to, by this much. The group keeps its size and place
  const pad=getComputedStyle(document.querySelector('.hero .hold')), raised=parseFloat(pad.scrollMarginTop)-parseFloat(pad.paddingTop);
  const top=Math.min($('browse').getBoundingClientRect().bottom+scrollY+raised+10,floor-120);
  const t=V(0,2.4,.5),u=V(0,.22,1).normalize(),eye=new T.PerspectiveCamera(28,w/h,1,160),q=V(0,0,0);let l,r,a,b,D=12;
  for(;D<120;D*=1.015){
    eye.position.copy(t).addScaledVector(u,D);eye.lookAt(t);eye.updateMatrixWorld();l=a=1e9;r=b=-1e9;
    for(const v of pts){q.copy(v).project(eye);const x=(q.x+1)/2*w,y=(1-q.y)/2*h;l=Math.min(l,x);r=Math.max(r,x);a=Math.min(a,y);b=Math.max(b,y)}
    if(r-l<=w*.955&&b-a<=floor-12-top)break;
  }
  // 32px above the scroll button, less when a short screen would hide the heads of the back row. The page's own spacing shares what is left
  const heads=(1-q.set(0,4.9,-21).project(eye).y)/2*h, mid=floor-clamp(floor-top-(b-heads),12,32)-(b-a)/2;
  const shift=(a+b)/2-mid;
  seatBack((y,z)=>(1-q.set(0,y,z).project(eye).y)/2*h-shift,$('browse').getBoundingClientRect().bottom+scrollY+20,z=>2*Math.tan(14*Math.PI/180)*w/h*(D-z));
  return K(eye.position.toArray(),t.toArray(),.5-(l+r)/2/w,shift/h);
}
function layout(){
  w=innerWidth;h=canvas.clientHeight||innerHeight;tall=w/h<1.15;phone=tall&&w<768;const a=w/h;U.uFar.value=tall?1.7:1;
  gl.setPixelRatio(pr);gl.setSize(w,h,false);cam.aspect=a;
  const rows=tall?[5,5,5,5,5,5,5,4]:[8,9,10,12];let i=0;
  rows.forEach((n,r)=>{for(let k=0;k<n;k++){const f=fans[i++];f.x=(k-(n-1)/2)*(tall?2.35:2.62*clamp(a/1.85,1,1.32))+(tall?(r%2?.55:-.55):0)+((i*13)%7-3)*.05;f.z=-1.9-r*(tall?2.9:2.7)+((i*29)%7-3)*.06;f.at=[f.x,f.z]}});
  you.sx=tall?3.5:3.7;you.sz=MZ+.1;out=tall?{x:-3.1,z:4.4}:{x:6.8,z:3.9};
  album.x=out.x-(tall?2.3:2.7);album.z=out.z+.2;postage.x=out.x+(tall?2.5:3.2);postage.z=out.z-.5;
  bigBox.x=tall?-3.3:-4.7;bigBox.z=MZ+.4;
  parcels.forEach((p,j)=>{const f=fans[j]||{x:you.sx-.05,z:you.sz};p.x=f.x+.12;p.z=f.z+1});
  trio.forEach(t=>t.x=X.orgs+(t.i-1)*(tall?3.7:4.5));
  held.forEach(o=>{o.x=fans[o.f].x+.1;o.z=fans[o.f].z+.22});
  const K=(p,t,sx,sy)=>({p:V(...p),t:V(...t),sx,sy}), f=clamp(1.7/a,.95,1.55), side=(clamp(w*.05,18,72)+Math.min(document.querySelector('[data-s="1"]').offsetWidth,w))/w/2;
  if(!tall){
    const col=document.querySelector('.olist').offsetWidth/w*2*Math.tan(14*Math.PI/180)*27*a/3*1.012;goods.forEach(g=>g.x=X.orders+(g.i-1)*col);eager.forEach(g=>g.x=X.orders+(g.i-1)*col+g.d);const ht=(document.querySelector('#hits').getBoundingClientRect().bottom+scrollY)/h;
    keys=[K([0,6.4,Math.max(23*f,13.5/(1-ht))],[0,2.1,-1],0,-(ht*.5+.015)),K([out.x+1,4.9,out.z+18*f],[out.x+.7,2,out.z],side,0),K([4,6,24*f],[3.9,2,1.8],side,0),K([2,12.5,30*f],[1.5,.6,-3.2],side*.85,0),K([-2,5.6,19*f],[.3,2.55,.7],side,0),
      K([-3,5.8,19*f],[-1.5,2.4,.6],side,0),K([0,10.5,26*f],[0,1.3,-2.6],side*.85,0),K([-2.5,6.6,18*f],[.3,2.1,-1],side,0),K([0,16.5,29*f],[0,0,-4],side*.85,-.02),K([X.orgs+1.5,5.6,25*f],[X.orgs,2.8,0],side*.86,0),K([X.orders,4.2,27],[X.orders,2.2,0],0,.045),K([X.cta-2.6,5,19.5*f],[X.cta+.2,3.75,0],side,0)];
  }else{
    goods.forEach(g=>g.x=X.orders+(g.i-1)*3.5);eager.forEach(g=>g.x=X.orders+(g.i-1)*3.5+g.d*.62);
    const top=(document.querySelector('#hits').getBoundingClientRect().bottom+scrollY)/h;
    // put the scene in the space that the card leaves free: ty = tallness it needs, wx = width it needs
    const F=(n,d,t,ty,wx,more=0)=>{const bar=68/h,free=clamp(1-(cardH(n)+more+30)/h-bar,.22,1),D=Math.max(ty/(2*Math.tan(14*Math.PI/180)*free*.86),wx/(2*Math.tan(14*Math.PI/180)*a)),u=V(...d).normalize().multiplyScalar(D);return K([t[0]+u.x,t[1]+u.y,t[2]+u.z],t,0,.5-bar-free/2)};
    keys=[K([-1,7.6,Math.min(46,15.6/(1-top))],[.2,1.8,-2],0,-top/2),F(1,[.03,.2,1],[out.x,2.1,out.z],5.4,8.4),F(2,[.03,.2,1],[-1.4,2.4,2],6,8.4),F(2,[0,.55,1],[0,0,-8],14.5,12.5),F(4,[-.08,.2,1],[.3,2.6,.6],7,8.2),
      F(5,[-.08,.2,1],[-1.4,3,.6],8,9.4),F(5,[0,.42,1],[0,.4,-6],12,12),F(7,[.02,.2,1],[.7,2.6,0],7,9.4),F(7,[0,.55,1],[0,0,-7.5],14.5,12.5,$('pay').classList.contains('on')?0:100),F(9,[0,.12,1],[X.orgs,3,0],8,11.6),F(10,[0,.1,1],[X.orders,2.3,0],6,10.8),F(11,[-.1,.12,1],[X.cta,3.7,0],8.6,6)];
  }
  if(phone)keys[0]=groupKey(K);
  dirty=true;
}

/* ---------- labels that follow a stand ---------- */
const tag=html=>{const e=document.createElement('div');e.className='tag';e.innerHTML=html;$('tags').append(e);return e};
const span=(a,b,s)=>ss(a-.35,a-.12,s)*(1-ss(b+.12,b+.35,s));
const tags=[
 {e:tag('The album'),at:()=>V(album.x,-.1,album.z+1),on:s=>span(ALONE,ALONE,s)},
 {e:tag('The postage'),at:()=>V(postage.x,3.1,postage.z),on:s=>span(ALONE,ALONE,s)},
 {e:tag('Mina, organiser'),at:()=>V(MX,mina.y+5.4,MZ),on:s=>span(MINA,MINA,s)},
 {e:tag('You'),you:1,at:()=>V(you.x,5.3+you.lift,you.z),on:s=>span(CROWD,CROWD+.1,s)},
 {e:tag('$800 locked'),at:()=>V(MX,-.35,MZ+1.9),on:s=>span(LOCK,LOCK,s)},
 {e:tag('40 albums, one box'),at:()=>V(bigBox.x,4.5,bigBox.z),on:s=>span(BOX,BOX+.1,s)},
 {e:tag('$800 back, $80 earned'),at:()=>V(MX,-.35,MZ+1.9),on:s=>span(HAPPY,HAPPY,s)},
 {e:tag('8 of 40 have their album'),at:()=>V(MX,-.35,MZ+1.9),on:s=>span(LEAVE-.1,LEAVE,s)},
 {e:tag('$20 each'),at:()=>V(you.sx,-.35,you.sz+1.6),on:s=>span(PAY-.05,PAY,s)},
 ...trio.map((t,i)=>({e:tag(['<b>100%</b>first 10 orders','<b>85%</b>after 10 orders','<b>70%</b>after 20 orders'][i]),at:()=>V(t.x,-.25,1.5),on:s=>span(ORGS,ORGS,s)}))];
let joinT=1;stop.push(()=>tags.forEach(g=>g.e.remove()));


/* ---------- your stand, and the colours of day and night ---------- */
const setLook=id=>{youLook=id;const g=geo(id);for(const o of[me,you]){o.pr.geometry=o.sh.geometry=g.pl;o.bo.geometry=g.body;glow(o,id)}me.wob=.7};
const goal={};
const dress=()=>{const c=getComputedStyle(document.documentElement);for(const k of['haze','lit','shade','accent'])goal[k]=new T.Color(c.getPropertyValue('--'+k).trim());plateInk=c.getPropertyValue('--onaccent').trim();plate(name||'Your name');
  U.uSky.value.copy(goal.haze);U.uLit.value.copy(goal.lit);U.uShade.value.copy(goal.shade);RED.copy(goal.accent);U.uDark.value=night;hall.visible=!!night;stands.forEach(o=>{if(o.halo)o.halo.visible=!!night})};
const dressGoods=()=>goods.forEach((o,i)=>{const it=LIST[tab][i];if(!it)return;const g=geo(it.art);o.pr.geometry=o.sh.geometry=g.pl;o.bo.geometry=g.body;o.pr.visible=o.sh.visible=tab!=='want';glow(o,tab==='want'?'':it.art)});
dress();
document.fonts?.load(`800 90px ${FONT}`).then(()=>{if(!dead)plate(name||'Your name')},()=>{});

/* ---------- looking around: move to lean, press and drag to go further ---------- */
let mx=0,my=0,yaw=0,pit=0,dragY=0,dragP=0,drag=null;
const lean=e=>{mx=e.clientX/w*2-1;my=e.clientY/h*2-1};
on(window,'pointermove',e=>{if(drag&&drag.id===e.pointerId){dragY=clamp(drag.y-(e.clientX-drag.px)*(tall?.008:.0045),-.96,.96);if(e.pointerType==='mouse')dragP=clamp(drag.p+(e.clientY-drag.py)*.003,-.16,.6);drag.far=Math.max(drag.far,Math.hypot(e.clientX-drag.px,e.clientY-drag.py))}else if(e.pointerType==='mouse')lean(e)},{passive:true});
on(canvas,'pointerdown',e=>{if(e.button)return;drag={id:e.pointerId,px:e.clientX,py:e.clientY,y:dragY,p:dragP,far:0};try{canvas.setPointerCapture(e.pointerId)}catch{}document.body.classList.add('drag')});
const drop=e=>{if(!drag)return;if(drag.far>30&&cur>.7)$('hint').dragged=true;if(drag.far<6&&e.type==='pointerup'){let best,bd=w*.05+40;for(const s of stands){if(!s.g.visible)continue;const p=V(s.x,s.y+2.2*s.s,s.z).project(cam),d=Math.hypot((p.x+1)/2*w-e.clientX,(1-p.y)/2*h-e.clientY)-s.z*2;if(p.z<1&&d<bd){bd=d;best=s}}if(best)best.wob=1}drag=null;document.body.classList.remove('drag')};
on(window,'pointerup',drop);on(window,'pointercancel',drop);
on(window,'deviceorientation',e=>{if(e.gamma!=null){mx=clamp(e.gamma/28,-1,1);my=clamp((e.beta-45)/30,-1,1)}});

/* ---------- a frame ---------- */
const P=V(0,0,0),Q=V(0,0,0),D=V(0,0,0),bounce=t=>t>=1?0:Math.abs(Math.cos(t*Math.PI*2.5))*Math.pow(1-t,2.2);
let cur=-1,cheer=false;
function frame(s,t,dt){
  const i=clamp(Math.floor(s),0,keys.length-2), f=ss(0,1,s-i), A=keys[i],B=keys[i+1];
  P.lerpVectors(A.p,B.p,f);Q.lerpVectors(A.t,B.t,f);
  if(B.t.x-A.t.x>20){P.y+=Math.sin(f*Math.PI)*3}
  D.subVectors(P,Q);const R=D.length(),py=clamp(Math.asin(D.y/R)+pit,.05,1.15),ya=Math.atan2(D.x,D.z)+yaw;
  cam.position.set(Q.x+R*Math.cos(py)*Math.sin(ya),Q.y+R*Math.sin(py),Q.z+R*Math.cos(py)*Math.cos(ya));cam.lookAt(Q);
  const sx=lerp(A.sx,B.sx,f),sy=lerp(A.sy,B.sy,f);cam.setViewOffset(w,h,-sx*w,sy*h,w,h);cam.updateMatrixWorld();
  gl.setClearColor(U.uSky.value);
  if(night){D.set(Q.x-cam.position.x,0,Q.z-cam.position.z).setLength(1e4).add(cam.position);hall.material.uniforms.uHor.value=D.project(cam).y}
  U.uL.value.set(.17-yaw*.35+(calm?0:Math.sin(t*.23)*.03),.4+pit*.12);
  C.uT.value+=dt;hop+=dt;paper.visible=C.uT.value<3.4&&Math.abs(C.uO.value.x-Q.x)<20&&(Q.x>20||s>5.5&&s<6.4);

  // the table is cleared, then filled again one person at a time
  const clear=ss(.12,.62,s);
  fans.forEach((o,k)=>{const d=((k*17)%39)/39,a=1-ss(.1+d*.28,.42+d*.28,s),b=ss(2.25+d*.45,2.5+d*.45,s),spot=phone&&s<1.2&&(GROUP[k]||o.seat),v=s<1.2?phone&&!spot?0:a:b;[o.x,o.z]=spot||o.at;o.lift=(1-v)*(1-v)*13+(spot&&spot[2]||0);o.show=v>.01?1:0;o.base=o.sh.visible=!(spot&&spot[2]!==undefined)});
  copies.forEach((o,k)=>{const d=k/8,v=phone&&s<1.2&&o.seat?1-ss(.1+d*.28,.42+d*.28,s):0;if(o.seat)[o.x,o.z]=o.seat;o.lift=(1-v)*(1-v)*13+(o.seat?o.seat[2]:0);o.show=v>.01?1:0;o.sh.visible=false});
  const want=s>3.03||s<.3?1:0;joinT=calm?want:clamp(joinT+(want?dt/.8:-dt/.8));
  {const k=ss(0,1,joinT);const first=phone&&s<1.5;you.x=lerp(out.x,first?YOU.x:you.sx,k);you.z=lerp(out.z,first?YOU.z:you.sz,k);you.lift=Math.sin(joinT*Math.PI)*2.4}
  for(const o of[album,postage]){const v=ss(.55,.85,s)*(1-ss(1.3,1.6,s));o.lift=(1-v)*9;o.show=v>.01?1:0}

  // Mina arrives, then the deposit slides in under her and the clear box locks over it
  const dep=s<1?1-ss(.2,.5,s):ss(3.4,3.72,s), her=s<1?1-ss(.2,.55,s):ss(1.4,1.8,s), m=ss(6.95,7.3,s);
  mina.y=lerp(.17,TOP+.02,s<1?1:ss(3.38,3.55,s));mina.base=s>1&&s<3.45;
  const cheerK=span(HAPPY,HAPPY,s);
  mina.lift=(1-her)*(1-her)*12+m*m*13+(calm?0:Math.abs(Math.sin(t*3.2))*.22*cheerK);mina.rz=m*.5;mina.dx=m*m*3;mina.show=her>.01&&m<.995?1:0;
  const shut=(s<1?1-ss(.2,.5,s):ss(3.68,3.86,s))*(1-ss(7.36,7.52,s));vault.visible=shut>.01;vault.material.uniforms.uA.value=shut;vault.position.y=(1-shut)*2.6;
  const lk=(s<1?1-ss(.15,.35,s):ss(3.84,3.95,s))*(1-ss(5.72,5.86,s)*(1-ss(6.2,6.4,s)))*(1-ss(7.28,7.4,s));padlock.show=lk>.01?1:0;padlock.lift=(1-lk)*(1-lk)*3;padlock.rz=(1-lk)*1.2;
  // the big box lands, then opens into forty parcels
  const land=ss(4.45,4.8,s), pop=ss(5.3,5.46,s);bigBox.lift=(1-land)*(1-land)*10;bigBox.show=land>.01&&pop<.99&&s<6?1:0;bigBox.g.scale.setScalar(1.5*(1+Math.sin(pop*Math.PI)*.18)*(1-pop*pop)+.001);
  parcels.forEach((p,j)=>{const a=ss(5.36+j*.006,5.62+j*.006,s),back=j<8?0:ss(6.2+j*.004,6.42+j*.004,s);p.dx=(bigBox.x-p.x)*(1-a);p.dz=(bigBox.z-p.z)*(1-a);p.lift=Math.sin(a*Math.PI)*4.5+(1-a)*.6+back*back*9;p.show=a>.01&&back<.99?1:0});
  // the deposit
  const wait=[...fans.slice(8),you];
  // forty blocks of $20: 32 go to the fans still waiting, the 8 for albums that arrived stay
  for(let b=0;b<40;b++){const c=b%10,r=b/10|0,x0=MX+(c-4.5)*BW,z0=MZ+(r-1.5)*BD,to=wait[b]||{x:x0,z:z0-.86},d=.25*(b*7%32)/32,k=wait[b]?ss(7.46+d,7.8+d*.8,s):0;
    const a0=((b*11)%40)/40, up=s<4?Math.pow(1-ss(a0*.45,.55+a0*.45,dep),2)*9:0, on=dep>a0*.45+.001?1:0;
    blocks.set(b,lerp(x0,to.x,k),.03+Math.sin(k*Math.PI)*(2.2+b%5*.35)+up,lerp(z0,to.z+.86,k),(BW-.02)*on||.0001,BH*on||.0001,(BD-.02)*on||.0001,GOLD,on?.96:0,k*Math.PI*2*(b%2?1:-1));if(wait[b])to.tint=ss(.92,1,k)}
  blocks.done();
  if(s>5.72&&s<6.2){if(!cheer){cheer=true;burst(MX,3,MZ+1)}}else if(s<5.5||s>6.4)cheer=false;
  $('pay').classList.toggle('on',s>7.5);

  let j=0;trio.forEach(o=>{for(let k=0;k<o.n;k++){const part=Math.min(1,o.n-k);slabs.set(j++,o.x,k*.2,0,tall?2.9:3.1,.2*part-.015,1.5,GOLD,.9)}});slabs.done();

  // the orders stop: open = on its base, coming up = hovering over it, wanted = clear and empty with fans waiting
  tabT=calm?1:clamp(tabT+dt/.55);goods.forEach(o=>{const v=clamp(tabT*1.5-o.i*.25),soon=tab==='soon'?1:0;o.y=.1+soon*(.5+(calm?0:Math.sin(t*1.6+o.i*1.3)*.1));o.lift=0;o.dy=Math.pow(1-v,2)*7;o.show=LIST[tab][o.i]?1:0});
  eager.forEach((o,k)=>{const v=clamp(tabT*1.7-(k%2)*.3-o.i*.15);o.show=tab==='want'&&LIST.want[o.i]&&v>.01?1:0;o.lift=Math.pow(1-v,2)*7});
  held.forEach(o=>{const f=fans[o.f];o.show=s<1.2?f.show:0;o.lift=f.lift;o.x=f.x+.1;o.z=f.z+.22});

  // your stand
  me.lift=hop<.9?Math.sin(clamp(hop/.9)*Math.PI)*2.6:0;me.spin=hop<.9?ss(0,.9,hop)*Math.PI*2:0;
  plinth.set(0,X.cta,0,0,2.5,5.2,2.1,RED,.95);plinth.done();
  stands.forEach((o,n)=>{o.wob*=Math.exp(-dt*2.6);const wb=o.wob>.01?Math.sin(t*17)*o.wob*.1:0;
    o.g.position.set(o.x+(o.dx||0),o.y+o.lift+(o.dy||0),o.z+(o.dz||0));o.g.rotation.set(0,o.ry+wb*1.5+(o.spin||0),(o.rz||0)+wb*.4);o.g.visible=!!o.show&&Math.abs(o.x-Q.x)<(tall?22:27);
    const has=o.base&&o.show?1:0,ps=o.ps?o.s*1.25:Math.max(1,o.s*.95);tmp.copy(CLEAR).lerp(GOLD,o.tint||0);
    bases.set(n,o.x+(o.ps?o.dx||0:0),o.lift,o.z+(o.ps?o.dz||0:0),has*ps||.0001,has*(o.ps?.6:1)||.0001,has*ps||.0001,tmp,has?.72:0,o.ry)});
  const ghost=s>1.6&&s<3.6&&joinT<.98?.4:0;{const q=ghost?1:.0001;bases.set(stands.length,you.sx,0,you.sz,q,q,q,CLEAR,ghost,0)}
  bases.done();
  gl.render(scene,cam);
  for(const g of tags){const a=clamp(g.on(s));if(a>.01){const p=g.at().project(cam);g.e.style.transform=`translate(${(p.x+1)/2*w}px,${(1-p.y)/2*h}px) translate(-50%,-50%)`}g.e.style.opacity=a;if(g.you){const x=joinT>.5?(name||'You'):'Your place';if(g.e.textContent!==x)g.e.textContent=x}}
}
layout();measure();
const end=document.querySelector('.end');
let raf,last=0,slow=0,n=0;
function loop(ms){
  if(!canvas.isConnected)return; // the page has gone, and the clean-up follows
  raf=requestAnimationFrame(loop);const t=ms/1000,dt=Math.min(.05,t-last||.016),real=t-last;last=t;
  const g=where(scrollY);if(cur<0){cur=g;joinT=g>3.1||g<.3?1:0}cur=calm?g:lerp(cur,g,1-Math.exp(-dt*7));
  const e=k=>1-Math.exp(-dt*k);
  if(!drag){dragY=lerp(dragY,0,e(1.1));dragP=lerp(dragP,0,e(1.1))}
  yaw=lerp(yaw,clamp((calm?0:mx*.26)+dragY,-.96,.96),e(drag?14:4));pit=lerp(pit,(calm?0:my*.09)+dragP,e(drag?14:4));
  $('hint').classList.toggle('gone',$('hint').dragged||cur>.45&&cur<1||cur>3.2);{const l=cur>.7;if(l!==$('hint').classList.contains('late')){$('hint').classList.toggle('late',l);$('hint').textContent=l?'Drag to look around':"Scroll to follow Mina's order"}}const foot=end.getBoundingClientRect().top;document.body.classList.toggle('plain',foot<70);canvas.style.transform=$('tags').style.transform=foot<innerHeight?`translateY(${foot-innerHeight}px)`:'';if(night)$('tags').style.setProperty('--fade',clamp((innerHeight*1.4-foot)/(innerHeight*.4)).toFixed(2));if(foot<=0)return; // the table leaves with the last section
  frame(cur,t,dt);
  if(pr>1&&real<.2){slow+=real;if(++n===50){if(slow/n>.026){pr=Math.max(1,pr-.35);gl.setPixelRatio(pr);gl.setSize(w,h,false)}n=slow=0}}
}
const re=()=>{if(innerWidth!==w||Math.abs((canvas.clientHeight||innerHeight)-h)>1)layout();measure()};
on(window,'resize',re);on(window,'load',re);document.fonts?.ready.then(()=>{if(!dead){layout();measure()}});
raf=requestAnimationFrame(loop);
stop.push(()=>cancelAnimationFrame(raf));
return {layout,setLook,dress,dressGoods,setName:()=>plate(name||'Your name'),wobble:i=>{goods[i].wob=1},cheer:()=>burst(X.cta,2.5,1)};
}

/* ---------- no 3D on this device: the same stands as pictures ---------- */
function pictures(){
  const SHOW={0:['f3','mina','f8'],1:['album','parcel'],2:['mina','f24','f1'],4:['mina','lock'],5:['parcel','album'],6.75:['f5','f27','f9'],9:['mina','org2','org3'],11:['you']};
  document.body.classList.add('still');
  document.querySelectorAll('.hold').forEach(e=>{const ids=SHOW[e.querySelector('[data-s]').dataset.s];if(!ids)return;const d=document.createElement('div');d.className='stills';d.innerHTML=ids.map(i=>flat(i)).join('');e.append(d);stop.push(()=>d.remove())});
  const end=document.querySelector('.end');
  const bar=()=>document.body.classList.toggle('plain',end.getBoundingClientRect().top<70);on(window,'scroll',bar,{passive:true});bar();
  $('hint').classList.add('gone');stop.push(()=>document.body.classList.remove('still'));
  const mine=()=>document.querySelector('.step#start .stills');
  return {layout(){},dress(){},setName(){},cheer(){},wobble(){},setLook:id=>{mine().innerHTML=flat(id)},
    dressGoods:()=>document.querySelectorAll('.o').forEach((e,i)=>e.insertAdjacentHTML('afterbegin',picture(LIST[tab][i])))};
}

/* ---------- orders: open now, coming up, wanted ---------- */
const view={};
const cards=()=>{document.querySelector('.olist').innerHTML=cardsHtml(LIST[tab],tab,currency);
  $('oh').textContent=HEAD[tab];$('cur').parentNode.style.visibility=tab==='open'?'':'hidden';if(document.body.classList.contains('still'))view.dressGoods()};
const refit=()=>{view.layout();measure()};
const setTab=v=>{tab=v;tabT=0;document.querySelector(`[name=tab][value=${v}]`).checked=true;cards();view.dressGoods();refit()};
const say=x=>{const n=$('note');n.textContent=x;n.classList.add('on');clearTimeout(n.t);n.t=setTimeout(()=>n.classList.remove('on'),3200)};
let after=null; // what to finish once this visitor has a stand
const needStand=f=>{if(person)return f();after=f;go('start')};
const tapWant=async(kind,id)=>{
  const o=LIST[kind].find(x=>x.id===id);if(!o)return;const want=!o.mine;
  const set=v=>{o.wants+=v===o.mine?0:v?1:-1;o.mine=v;if(tab===kind)cards()};
  set(want);const i=LIST[kind].indexOf(o);view.wobble(i);document.querySelector(`.o[data-i="${i}"] [data-do=want]`)?.focus({preventScroll:true});
  if(await data.want(kind,id,want)){if(want)say(kind==='soon'?"We'll tell you when it opens.":"We'll tell you when someone runs it.")}else set(!want)};
document.querySelectorAll('[name=tab]').forEach(b=>on(b,'change',()=>setTab(b.value)));
on(document.querySelector('.olist'),'click',e=>{const b=e.target.closest('[data-do]');if(!b)return;const o=LIST[tab][+b.closest('.o').dataset.i],d=b.dataset.do;
  if(d==='want'){const k=tab;needStand(()=>tapWant(k,o.id))}
  else if(!e.metaKey&&!e.ctrlKey){e.preventDefault();data.open(b.getAttribute('href'))}});

/* the search on the first screen */
const found=()=>search(data.all,$('q').value).slice(0,3);
const hits=()=>{$('hits').innerHTML=hitsHtml(found(),currency)};
const find=t=>{setTab(t);go('orders')};
const ask=()=>{const n=$('q').value.trim().slice(0,60);if(n)needStand(()=>data.ask(n[0].toUpperCase()+n.slice(1)))};
on($('q'),'input',hits);
on($('hits'),'click',e=>{const b=e.target.closest('.hit');if(!b)return;const {t,id}=b.dataset;if(!t)return ask();if(t==='open')return data.open('/orders/'+id);
  const i=LIST[t].findIndex(o=>o.id===id);if(i<0)data.open(`/orders?tab=${t}&q=${encodeURIComponent($('q').value)}`);else find(t)});
on($('find'),'submit',e=>{e.preventDefault();$('q').blur();$('hits').firstElementChild.click()});

/* ---------- make your stand ---------- */
const setLook=i=>{const L=LOOKS[group];look=(i+L.length)%L.length;view.setLook(L[look]);$('count').textContent=`Look ${look+1} of ${L.length}`};
const setName=n=>{name=n.trim();view.setName()};
const made=yes=>{$('make').hidden=yes;$('made').hidden=!yes;$('hi').textContent=name?`You're in, ${name}`:"You're in"};
const wear=p=>{group='all';look=Math.max(0,LOOKS.all.indexOf(p.look));document.querySelector('[name=group][value=all]').checked=true;$('name').value=p.name;setLook(look);setName(p.name)};
const face={sign:$('sign').innerHTML,google:$('google').innerHTML};
const label=()=>{const b=$('sign'),g=$('google'),a=$('already');a.textContent='Already signed up? Log in';a.disabled=b.disabled=g.disabled=false;b.className=person?'btn red':'btn line';if(person)b.textContent='Save my stand';else b.innerHTML=face.sign;g.innerHTML=face.google;b.hidden=!person&&!data.passkeys;g.hidden=a.hidden=!!person};
const done=()=>{hop=0;made(true);label();$('toOrders').focus({preventScroll:true});view.cheer();refit();const f=after;after=null;f?.()};
const busy=async(b,f)=>{b.disabled=true;b.innerHTML=WORK;let p=null;try{p=await f()}catch(e){say(e.message)}if(dead)return;label();if(p){person=p;wear(p);done()}};
document.querySelectorAll('[name=group]').forEach(b=>on(b,'change',()=>{group=b.value;setLook(0)}));
on($('prev'),'click',()=>setLook(look-1));on($('next'),'click',()=>setLook(look+1));
on($('name'),'input',e=>setName(e.target.value));
on($('make'),'submit',e=>{e.preventDefault();if(!name){$('name').focus();return}const me={look:LOOKS[group][look],name};if(e.submitter===$('google')){$('google').disabled=true;$('google').innerHTML=WORK;data.google(me);return}busy($('sign'),()=>person?data.save(me):data.signUp(me))});
on($('already'),'click',()=>busy($('already'),data.signIn));
on(window,'pageshow',e=>{if(e.persisted)label()});
on($('again'),'click',()=>{made(false);label();refit()});

/* ---------- ask Mina: the answer sits beside her, or under the question on a phone ---------- */
const asks=[...document.querySelectorAll('.ask')],ans=$('ans'),talk=document.querySelector('.talk'),small=matchMedia('(max-width:900px)');
const seat=()=>{const a=asks.find(b=>b.getAttribute('aria-pressed')==='true');if(small.matches)a.after(ans);else if(ans.parentNode!==talk)talk.prepend(ans)};
asks.forEach(b=>on(b,'click',()=>{const y=b.getBoundingClientRect().top;asks.forEach(x=>x.setAttribute('aria-pressed',x===b));ans.firstElementChild.textContent=b.dataset.a;seat();scrollBy({top:b.getBoundingClientRect().top-y,behavior:'instant'})}));
on(small,'change',seat);seat();stop.push(()=>talk.prepend(ans));

/* ---------- start ---------- */
$('hint').dragged=false;
try{Object.assign(view,table())}catch(e){console.warn('No 3D on this device',e);canvas.remove();Object.assign(view,pictures())}
on(window,'kachee-mode',()=>{night=document.documentElement.dataset.mode==='dark'?1:0;view.dress()});
hits();
if(person){wear(person);made(true)}else{setLook(0);setName($('name').value);made(false)}
label();setTab('open');tabT=1;
if(location.hash)go(location.hash.slice(1),true);

// React has already taken the page away when this runs, so nothing here may look an element up again.
const end=()=>{dead=true;stop.reverse().forEach(f=>{try{f()}catch(e){console.warn('Clean-up step failed',e)}});canvas.remove();document.body.classList.remove('drag','plain')};
/** New facts from outside: the account was restored, the currency changed, or taps were loaded. */
end.update=next=>{
  if('person'in next&&next.person?.address!==person?.address){person=next.person;if(person){wear(person);made(true)}else made(false);label();refit()}
  if(next.currency&&next.currency!==currency)currency=next.currency;
  if(next.mine)for(const k of['soon','want'])LIST[k].forEach(o=>{o.mine=next.mine.has(k+o.id)});
  cards();hits()};
return end;
}
