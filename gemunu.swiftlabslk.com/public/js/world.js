// The Ruhuna village world: terrain, grass, trees, huts, tank and sluice.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const {sin,cos,PI,min,max,abs,hypot,floor,sqrt}=Math,V3=T.Vector3;
let seed=7;export const rnd=(a=0,b=1)=>{seed=(seed*16807)%2147483647;return a+(seed-1)/2147483646*(b-a)};
const clamp=(v,a,b)=>min(b,max(a,v)),sm=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)},lerp=(a,b,t)=>a+(b-a)*t;
const hash=(x,y)=>{const s=sin(x*127.1+y*311.7)*43758.5453;return s-floor(s)};
const vn=(x,y)=>{const i=floor(x),j=floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return lerp(lerp(hash(i,j),hash(i+1,j),u),lerp(hash(i,j+1),hash(i+1,j+1),u),v)};
const fbm=(x,y)=>vn(x,y)*.55+vn(x*2.1+7,y*2.1)*.28+vn(x*4.3,y*4.3+3)*.17;
/* ---- layout (metres, north is -z) ---- */
export let LAKE=3.7;export const BUND=-88,SL={x:30,z:-80};
// a later chapter brings its own land: see lands.js
let LV=null;export const setLand=l=>{LV=l;if(!l)return;ROADS=l.roads||[];VC=l.yards||[];PADS=l.pads||[];CLEAR=l.clear||[];SITES=l.sites||[];TOWERS=l.towers||[];LAKE=l.sea??-50};
export const tools={sm:(a,b,x)=>sm(a,b,x),lerp:(a,b,t)=>lerp(a,b,t),fbm:(x,y)=>fbm(x,y),line:(x,z,L)=>line(x,z,L),hash:(x,y)=>hash(x,y)};
export const isWet=(x,z,y)=>LV?y<LAKE-.7:z<BUND&&y<LAKE-.6;
let ROADS=[[[4,125],[2,90],[-4,62],[2,36],[-2,12],[-6,-12],[-3,-40],[2,-62],[10,-76],[14,-87]],[[-2,12],[-22,8],[-42,14],[-64,4],[-84,-14]],[[-6,-12],[14,-14],[34,-8],[58,4],[80,22]],[[-4,-30],[-18,-42],[-34,-52],[-43,-55]]];
const seg=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);return hypot(x-a[0]-dx*t,z-a[1]-dz*t)};
const line=(x,z,L)=>{let d=1e9;for(let i=1;i<L.length;i++)d=min(d,seg(x,z,L[i-1],L[i]));return d};
export const road=(x,z)=>min(...ROADS.map(r=>line(x,z,r)));
const CANAL=[[30,-79],[30,-22]],canal=(x,z)=>LV?99:line(x,z,CANAL);
const inField=(x,z)=>LV?!!LV.field?.(x,z):(x>10&&x<27.2||x>32.8&&x<70)&&z>-66&&z<-26;
const ridge=(x,z)=>{if(!inField(x,z))return 0;if(LV){const fx=abs(x/9-Math.round(x/9))*9,fz=abs(z/10-Math.round(z/10))*10;return 1-sm(.25,.6,min(fx,fz))}const gx=x<30?(x-10)/8.6:(x-32.8)/9.3,gz=(z+66)/10,fx=abs(gx-Math.round(gx))*9,fz=abs(gz-Math.round(gz))*10;return 1-sm(.25,.6,min(fx,fz))};
let PADS=[[6.5,16,3.3],[-11,17.5,3.1],[9.5,4,3],[-15,30,3.6],[-19,46,3],[14,46,3.4],[16,28,3.9],[-32,24,3.3],[-34,3,3.6],[-16,-3,3],[27,14,3.5],[-48,24,3],[36,34,3.2]];
let VC=[[2,20,30],[-26,16,20],[18,30,18]];
export function height(x,z){
  if(LV){let h=(fbm(x/46+3,z/46)-.45)*3.4*(LV.rough??1)+(fbm(x/11,z/11)-.5)*.5;const f=1-sm(1.5,8,road(x,z));h=lerp(h,h*.45,f*.8);
    const e=max(abs(x)-150,abs(z+0)-150,0);h+=sm(0,95,e)*(20+26*fbm(x/70,z/70+9))*(LV.rim??1);return LV.height?LV.height(x,z,h):h}
  let h=(fbm(x/46+3,z/46)-.45)*3.4+(fbm(x/11,z/11)-.5)*.5;
  const flat=max(1-sm(20,52,hypot(x+4,(z-20)*.9)),1-sm(1.5,7,road(x,z)));h=lerp(h,(fbm(x/46+3,z/46)-.45)*1.1,flat*.85);
  const west=1-sm(8,34,hypot(x+88,z+18));h=lerp(h,4.2,west);
  const fx=max(8-x,x-72,0),fz=max(-68-z,z+24,0),fd=hypot(fx,fz);h=lerp(h,.1,1-sm(0,9,fd));h+=ridge(x,z)*.32;
  // lake basin and hills
  const north=sm(BUND,BUND-8,z);h=lerp(h,-.4+max(0,abs(x)-96)*.16+max(0,-150-z)*.2,north);
  const e=max(abs(x)-150,abs(z+10)-150,0);h+=sm(0,95,e)*(20+26*fbm(x/70,z/70+9))+sm(-150,-215,z)*10;
  h+=sm(98,150,abs(x))*sm(-50,-95,z)*9;
  const b=5.1-max(0,abs(z-BUND)-2.3)/2.1;if(abs(x)<135)h=max(h,b+(fbm(x/7,z/7)-.5)*.25);
  const c=canal(x,z);if(z<-20&&z>-83)h-=(1-sm(.9,2.1,c))*.95;
  if(abs(x-SL.x)<2.6&&z>-92&&z<-78.5)h=min(h,z>-85.2?-.6+max(0,(-81-z))*.35:h);
  return h}
// open ground kept free of trees: camp, herd meadow, road block
export const CAMP=[-43,-55];export let CLEAR=[[-43,-55,13],[64,58,20],[1,-69,13],[-62,60,13],[98,14,12],[-68,-34,9],[95,42,9],[-58,95,9],[18,70,7],[-25,-62,7]];
// sorcerers' stone rings and lookout towers
export let SITES=[[-68,-34],[95,42],[-58,95]],TOWERS=[[18,70],[-25,-62]];export const TH=8;
export const boxes=[],circles=[];
export const hill=(x,z)=>hypot(height(x+.6,z)-height(x-.6,z),height(x,z+.6)-height(x,z-.6))/1.2;

/* ---- helpers ---- */
const mt=new T.Matrix4,q=new T.Quaternion,eu=new T.Euler;
const M=(x,y,z,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx)=>new T.Matrix4().compose(new V3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),new V3(sx,sy,sz));
const clean=g=>{g=g.index?g.toNonIndexed():g;for(const k in g.attributes)if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));return g};
// box with uvs in metres
const box=(w,h,d,s=1)=>{const g=new T.BoxGeometry(w,h,d),u=g.attributes.uv,n=g.attributes.normal;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*(abs(n.getX(i))>.5?d:w)*s,u.getY(i)*(abs(n.getY(i))>.5?d:h)*s);return g};
const cyl=(a,b,h,n=8,open=false,s=1)=>{const g=new T.CylinderGeometry(a,b,h,n,1,open),u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*(a+b)*3*s,u.getY(i)*h*s);return g};
class Batch{constructor(S,mats){this.S=S;this.m=mats;this.p={}}add(k,g,m){g=clean(g.clone());if(m)g.applyMatrix4(m);(this.p[k]??=[]).push(g);return this}
  build(par=this.S){for(const k in this.p){const o=new T.Mesh(mergeGeometries(this.p[k]),this.m[k]);o.castShadow=o.receiveShadow=true;par.add(o)}this.p={}}}
export const wind={value:0},wet={value:0},push={value:new V3};
const sway=(m,amt)=>{m.onBeforeCompile=s=>{s.uniforms.wt=wind;s.vertexShader='uniform float wt;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 #ifdef USE_INSTANCING
 vec3 ip=instanceMatrix[3].xyz;
 #else
 vec3 ip=vec3(0.);
 #endif
 float wa=${amt.toFixed(3)}*smoothstep(0.3,6.,position.y);transformed.x+=wa*(sin(wt*1.3+ip.x*.3+position.y*.5)+.5*sin(wt*3.1+position.x*2.+ip.z));transformed.z+=wa*.7*sin(wt*1.7+ip.z*.4+position.x);`);
 s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;').replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 #if NUM_DIR_LIGHTS>0
 reflectedLight.indirectDiffuse+=diffuseColor.rgb*directionalLights[0].color*.075;
 #endif`);
 // leaves keep their coverage as they shrink, so far trees stop sparkling
 if(m.alphaTest>0)s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',`{vec2 tz=vec2(textureSize(map,0)),dx=dFdx(vMapUv)*tz,dy=dFdy(vMapUv)*tz;float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));diffuseColor.a*=1.+lod*.30;float dl=dot(diffuseColor.rgb,vec3(.3,.59,.11));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dl)*vec3(.92,1.12,.62),min(.35,lod*.06));}
 #include <alphatest_fragment>`)};m.customProgramCacheKey=()=>'sway'+amt+(m.alphaTest>0);return m};

export async function build(S,R,A,Q){
  const {tex,nature}=A,W={},rep=(t,x=1,y=x)=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(x,y);t.anisotropy=8;return t};
  for(const k of['grass','dirt','wall','roof','bark','plank'])rep(tex[k]),rep(tex[k+'_n']);
  /* heightmap + splat */
  const N=321,SZ=560,H=new Float32Array(N*N),hd=new Uint16Array(N*N*2),TS=512,sd=new Uint8Array(TS*TS*4),half=T.DataUtils.toHalfFloat;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=(i/(N-1)-.5)*SZ,z=(j/(N-1)-.5)*SZ;H[j*N+i]=height(x,z);hd[(j*N+i)*2]=half(H[j*N+i])}
  // the drawn ground is the sampled grid, so everything stands on this
  W.ground=(x,z)=>{const u=clamp((x/SZ+.5)*(N-1),0,N-1.001),v=clamp((z/SZ+.5)*(N-1),0,N-1.001),i=u|0,j=v|0,f=u-i,g=v-j,a=H[j*N+i],b=H[j*N+i+1],c=H[(j+1)*N+i],d=H[(j+1)*N+i+1];return f+g<1?a+(b-a)*f+(c-a)*g:d+(c-d)*(1-f)+(b-d)*(1-g)};
  for(let j=0;j<TS;j++)for(let i=0;i<TS;i++){const x=((i+.5)/TS-.5)*SZ,z=((j+.5)/TS-.5)*SZ,n=fbm(x/5,z/5),k=(j*TS+i)*4;
    const r=1-sm(1.1,3.2,road(x,z)+(n-.5)*2.6);let v=0;for(const c of VC)v=max(v,1-sm(c[2]*.35,c[2]*.8,hypot(x-c[0],z-c[1])+(n-.5)*26));
    for(const c of PADS)if(hypot(x-c[0],z-c[1])<c[2])v=1.4;const f=inField(x,z)?1:0;sd[k]=255*min(1,max(r,v>1?1:v*.75*sm(.3,.62,n+v*.2)));sd[k+1]=255*f*(1-ridge(x,z));sd[k+2]=255*fbm(x/24+4,z/24);sd[k+3]=255}
  const ht=new T.DataTexture(hd,N,N,T.RGFormat,T.HalfFloatType),st=new T.DataTexture(sd,TS,TS);for(const t of[ht,st]){t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true}
  st.generateMipmaps=true;st.minFilter=T.LinearMipmapLinearFilter;W.splat=sd;W.TS=TS;W.SZ=SZ;
  const gg=new T.PlaneGeometry(SZ,SZ,N-1,N-1);gg.rotateX(-PI/2);{const p=gg.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,H[i]);
    // same diagonal as W.ground
    const ix=[];for(let j=0;j<N-1;j++)for(let i=0;i<N-1;i++){const a=j*N+i;ix.push(a,a+N,a+1,a+1,a+N,a+N+1)}gg.setIndex(ix);gg.computeVertexNormals()}
  const gm=new T.MeshStandardMaterial({roughness:1,metalness:0});
  gm.onBeforeCompile=s=>{Object.assign(s.uniforms,{tG:{value:tex.grass},tD:{value:tex.dirt},nD:{value:tex.dirt_n},nG:{value:tex.grass_n},tS:{value:st},wet});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 wP;').replace('#include <begin_vertex>','#include <begin_vertex>\nwP=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
 varying vec3 wP;uniform sampler2D tG,tD,nD,nG,tS;uniform float wet;float gR;vec3 gN;`).replace('#include <map_fragment>',`
 vec2 U=wP.xz;vec4 sp=texture2D(tS,U/${SZ}.+.5);vec3 fn=normalize(cross(dFdx(wP),dFdy(wP)));float sl=1.-abs(fn.y);
 vec3 g=texture2D(tG,U*.34).rgb;vec3 g2=texture2D(tG,U*.051).rgb;g=mix(g,g2,.45);float gl=dot(g,vec3(.33));g=mix(vec3(gl),g,.6)*mix(vec3(.40,.60,.20),vec3(.74,.80,.32),sp.b)*1.0;g=mix(g,vec3(.05,.085,.03)*(.6+gl*2.2),smoothstep(5.,17.,wP.y));
 vec3 d=texture2D(tD,U*.31).rgb;vec3 d2=texture2D(tD,U*.043).rgb;d=mix(d,d2,.35);float dl=dot(d,vec3(.33));d=mix(vec3(dl),d,.62)*vec3(1.75,1.5,1.3)*1.15;
 float m=clamp(sp.r*1.25+smoothstep(.3,.5,sl)*.55*(1.-smoothstep(5.,14.,wP.y)),0.,1.);m=smoothstep(.28,.72,m+(dl-.16)*.9);
 vec3 fc=mix(d*vec3(1.05,1.02,.92),d*vec3(.42,.38,.34),wet);m=max(m,sp.g);d=mix(d,fc,sp.g);
 diffuseColor.rgb=mix(g,d,m);gR=mix(1.,mix(.96,.5,wet),sp.g);gN=mix(texture2D(nG,U*.34).xyz,texture2D(nD,U*.31).xyz,m)*2.-1.;`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=gR;')
    .replace('#include <normal_fragment_maps>','{vec3 wn=inverseTransformDirection(normal,viewMatrix);wn=normalize(wn+vec3(gN.x,0.,-gN.y)*.9);normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}')};
  const ground=new T.Mesh(gg,gm);ground.receiveShadow=true;S.add(ground);W.mesh=ground;

  /* grass: tufts that follow the camera, placed in the vertex shader */
  const tuft=(blades,w,h,spread)=>{const p=[],t=[],ix=[];for(let i=0;i<blades;i++){const a=rnd(0,2*PI),r=rnd(0,spread),x=cos(a*3.7)*r,z=sin(a*3.7)*r,hh=h*rnd(.55,1.15),l=rnd(.15,.55)*hh,dx=cos(a),dz=sin(a),sx=-dz*w/2,sz=dx*w/2,b=p.length/3;
      for(const[f,k]of[[0,1],[.5,.75]])for(const s of[-1,1]){p.push(x+dx*l*f*f+sx*s*k,hh*f,z+dz*l*f*f+sz*s*k);t.push(rnd(.0,.06)+i/blades,f)}p.push(x+dx*l,hh*.95,z+dz*l);t.push(i/blades,1);ix.push(b,b+1,b+2,b+2,b+1,b+3,b+2,b+3,b+4)}
    const g=new T.InstancedBufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(p.map((v,i)=>i%3==1?1:0),3));g.setAttribute('tu',new T.Float32BufferAttribute(t,2));g.setIndex(ix);return g};
  W.grass=[];const cpos={value:new V3};W.cpos=cpos;
  for(const[n,rad,inner,g]of[[Q.grass[0],34,0,tuft(9,.022,.44,.3)],[Q.grass[1],105,24,tuft(8,.075,.5,.75)]]){
    const a=new Float32Array(n*4);for(let i=0;i<n*4;i++)a[i]=Math.random();g.setAttribute('ip',new T.InstancedBufferAttribute(a,4));g.instanceCount=n;
    const m=new T.MeshLambertMaterial({side:T.DoubleSide});m.onBeforeCompile=s=>{Object.assign(s.uniforms,{tH:{value:ht},tS:{value:st},wt:wind,cp:cpos,pu:push});
      s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
 attribute vec4 ip;attribute vec2 tu;uniform sampler2D tH,tS;uniform float wt;uniform vec3 cp,pu;varying vec3 gC;`).replace('#include <begin_vertex>',`
 float D=${(rad*2).toFixed(1)};vec2 w=cp.xz+(fract(ip.xy-cp.xz/D)-.5)*D;vec4 sp=texture2D(tS,w/${SZ}.+.5);float hh=texture2D(tH,(w/${SZ}.+.5)*${((N-1)/N).toFixed(6)}+${(.5/N).toFixed(6)}).r;
 float ds=distance(w,cp.xz);float k=(1.-smoothstep(${(rad*.72).toFixed(1)},${rad.toFixed(1)},ds))*smoothstep(${(inner*.6).toFixed(1)},${(inner+.01).toFixed(2)},ds+.001);
 float dn=1.-smoothstep(.12,.55,sp.r+(ip.z-.5)*.35);dn*=1.-smoothstep(.2,.4,sp.g);dn*=step(ip.w,.42+sp.b*1.1);
 if(${LV?'':'w.y<-86.5&&'}hh<${(LAKE+.25).toFixed(2)})dn=0.;
 float s_=k*dn*(.55+.85*ip.z)*(.7+.65*sp.b);float an=ip.w*50.;mat2 ro=mat2(cos(an),sin(an),-sin(an),cos(an));vec3 transformed=position;transformed.xz=ro*transformed.xz;transformed*=s_;
 float bend=tu.y*tu.y*s_;vec2 wv=vec2(sin(wt*1.5+w.x*.23+w.y*.11),cos(wt*1.2+w.y*.21))*.10+sin(wt*4.+w.x*1.7+ip.z*9.)*.025;transformed.xz+=wv*bend;
 vec2 pd=w-pu.xz;float pl=length(pd);float pk=1.-smoothstep(.25,.95,pl);transformed.xz+=pd/max(pl,.05)*pk*.32*tu.y;transformed.y*=1.-pk*.55;
 transformed+=vec3(w.x,hh-.03,w.y);if(s_<.06)transformed=vec3(0.,-90.,0.);
 float v=fract(ip.z*7.3+tu.x*3.1);vec3 lo=vec3(.03,.055,.014),hi=mix(vec3(.13,.25,.045),vec3(.33,.36,.10),clamp(sp.b*1.1-.42+v*.4,0.,1.));gC=mix(lo,hi,tu.y*.85+.12)*(.8+.4*v);`);
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 gC;').replace('#include <color_fragment>','diffuseColor.rgb=gC;').replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')};
    m.customProgramCacheKey=()=>'grass'+rad;const o=new T.Mesh(g,m);o.frustumCulled=false;o.receiveShadow=true;S.add(o);W.grass.push(o)}

  /* materials for built things */
  const std=(k,o={},r=1)=>{const a=tex[k].clone(),b=tex[k+'_n'].clone();rep(a,r);rep(b,r);return new T.MeshStandardMaterial({map:a,normalMap:b,roughness:.95,...o})};
  const m={wall:std('wall',{color:'#c98f6a'},.45),plinth:std('wall',{color:'#9a4a33'},.45),roof:std('roof',{color:'#c9b38c',side:T.DoubleSide},.4),wood:std('bark',{color:'#a88a6c'},.8),plank:std('plank',{color:'#b08a66'},.7),dark:new T.MeshStandardMaterial({color:'#1b120c',roughness:1}),
    white:std('wall',{color:'#efe6d4',map:null},.3),gold:new T.MeshStandardMaterial({color:'#d9a441',metalness:.9,roughness:.35}),stone:std('wall',{color:'#8d857a',map:null},.5),cloth:new T.MeshStandardMaterial({color:'#9a3a2a',roughness:1,side:T.DoubleSide}),blue:new T.MeshStandardMaterial({color:'#35477f',roughness:1,side:T.DoubleSide}),canvas:new T.MeshStandardMaterial({color:'#c9b48c',roughness:1,side:T.DoubleSide}),iron:new T.MeshStandardMaterial({color:'#5a5a5e',metalness:.8,roughness:.45}),rice:new T.MeshStandardMaterial({color:'#efe6cf',roughness:1}),turm:new T.MeshStandardMaterial({color:'#d79a26',roughness:1}),chil:new T.MeshStandardMaterial({color:'#9c2f1c',roughness:1}),leaf:new T.MeshStandardMaterial({color:'#5a7d34',roughness:1})};
  W.mats=m;const B=new Batch(S,m),Y=(x,z)=>W.ground(x,z);
  // thatched hip roof with thickness, ridge and eaves
  const roof=(w,d,h,ov)=>{const a=w/2+ov,b=d/2+ov,r=max(.2,w/2-d/2+.3),P=[],U=[],t=.2;const quad=(p)=>{const[a_,b_,c_,d_]=p,l=hypot(a_[0]-b_[0],a_[1]-b_[1],a_[2]-b_[2]),k=hypot(a_[0]-d_[0],a_[1]-d_[1],a_[2]-d_[2]);for(const[v,u]of[[a_,[0,0]],[b_,[l,0]],[c_,[l*.5+.5,k]],[a_,[0,0]],[c_,[l*.5+.5,k]],[d_,[l*.5-.5,k]]]){P.push(...v);U.push(...u)}};
    for(const y of[0,t]){const e=y,g=h+y;quad([[-a,e,b],[a,e,b],[r,g,0],[-r,g,0]]);quad([[a,e,-b],[-a,e,-b],[-r,g,0],[r,g,0]]);quad([[a,e,b],[a,e,-b],[r,g,0],[r,g,0]]);quad([[-a,e,-b],[-a,e,b],[-r,g,0],[-r,g,0]])}
    for(const[x,z,X,Z]of[[-a,b,a,b],[a,b,a,-b],[a,-b,-a,-b],[-a,-b,-a,b]])quad([[x,0,z],[X,0,Z],[X,t,Z],[x,t,z]]);
    const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.computeVertexNormals();return g};
  const at=(x,z,ry)=>M(x,Y(x,z),z,0,ry,0),ad=(k,g,b,m_)=>B.add(k,g,b.clone().multiply(m_));
  function hut(x,z,ry,w,d,ver=1.5,h=2.15){const b=at(x,z,ry);let y=0;for(const[i,j]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const p=new V3(i*w/2,0,j*d/2).applyMatrix4(b);y=max(y,Y(p.x,p.z)-b.elements[13])}b.elements[13]+=y+.28;
    ad('plinth',box(w+.5,1.3,d+ver+.5),b,M(0,-.65,ver/2));ad('wall',box(w,h,d),b,M(0,h/2,0));ad('dark',box(.92,1.75,.06),b,M(-.4,.88,d/2+.005));ad('plank',box(.95,1.75,.05),b,M(.42,.88,d/2+.36,0,1.15));
    for(const f of[-.52,.52])ad('wood',cyl(.05,.05,1.85,6),b,M(-.4+f*.98,.92,d/2+.03));ad('wood',cyl(.055,.055,1.2,6),b,M(-.4,1.82,d/2+.03,0,0,PI/2));
    ad('dark',box(.55,.5,.05),b,M(w*.33,1.35,d/2+.005));for(let i=-2;i<3;i++)ad('wood',cyl(.018,.018,.52,5),b,M(w*.33+i*.1,1.35,d/2+.03));
    const n=max(2,Math.round(w/1.7));if(ver)for(let i=0;i<=n;i++)ad('wood',cyl(.055,.07,h,7),b,M(-w/2+.1+i*(w-.2)/n,h/2,d/2+ver-.05));
    const rf=roof(w,d+ver,d*.42+.75,.65);ad('roof',rf,b,M(0,h-.1,ver/2));for(let i=-1;i<2;i++)ad('wood',cyl(.03,.03,1,5),b,M(i*(w/2-d/2+.2)*.8,h+d*.42+.86,ver/2,0,0,.7)).add,ad('wood',cyl(.03,.03,1,5),b,M(i*(w/2-d/2+.2)*.8,h+d*.42+.86,ver/2,0,0,-.7));
    boxes.push({x,z,ry,w:w/2+.1,d:d/2+.1,h:h+1.6,y:b.elements[13]});return b}
  const props=[];const pr=(n,b,x,y,z,s=1,ry=0)=>{const v=new V3(x,y,z).applyMatrix4(b);props.push([n,v.x,v.y,v.z,s,ry])};const bo=[-22,-22];W.fires=[];const FP=[],SM=[];
  const P=LV?[]:[[-15,30,.9,5.6,3.6],[-19,46,1.7,4.4,3.2],[14,46,-1.8,5.2,3.4],[16,28,-1.35,6.2,3.8],[-32,24,1.2,5,3.4],[-34,3,.35,5.4,3.5],[-16,-3,.4,4.6,3.2],[27,14,-2.6,5.2,3.5],[-48,24,2,4.6,3.2],[36,34,-1.9,4.8,3.3]];
  W.huts=P.map(p=>hut(...p));
  // elder's hall: open sided
  function shed(x,z,ry,w,d,h){const b=at(x,z,ry);b.elements[13]+=.22;ad('plinth',box(w,.9,d),b,M(0,-.4,0));for(const i of[-1,0,1])for(const j of[-1,1]){ad('wood',cyl(.09,.11,h,8),b,M(i*(w/2-.25),h/2,j*(d/2-.25)));const p=new V3(i*(w/2-.25),0,j*(d/2-.25)).applyMatrix4(b);circles.push({x:p.x,z:p.z,r:.16})}ad('roof',roof(w-.6,d-.6,d*.45+.5,.9),b,M(0,h-.05,0));return b}
  if(!LV){shed(6.5,16,-1.35,5.4,4,2.5);{const b=at(6.5,16,-1.35);ad('plank',box(1.7,.09,.6),b,M(0,.62,-1.1));for(const i of[-.7,.7])ad('plank',box(.1,.4,.5),b,M(i,.42,-1.1))}
  // smithy
  const sb=shed(-11,17.5,1.35,4.8,3.8,2.4);W.forge=new V3(-1.2,.75,-.9).applyMatrix4(sb);ad('stone',box(1.4,.8,1.1),sb,M(-1.2,.4,-.9));ad('dark',box(.9,.06,.7),sb,M(-1.2,.82,-.9));ad('wood',cyl(.26,.3,.6,10),sb,M(.5,.3,-.2));ad('iron',box(.62,.16,.22),sb,M(.5,.68,-.2));ad('iron',cyl(.02,.11,.3,8),sb,M(.92,.7,-.2,0,0,-PI/2));
  for(let i=0;i<4;i++)ad('iron',box(.05,.75,.015),sb,M(1.6+i*.13,.95,-1.45,.12));ad('plank',box(.9,.08,.35),sb,M(1.8,.6,-1.5));
  // market stall
  const kb=shed(9.5,4,-1.2,4.6,2.6,2.2);ad('plank',box(4,.08,1.1),kb,M(0,.62,.7));for(const i of[-1.8,1.8])ad('plank',box(.12,.6,.9),kb,M(i,.3,.7));
  ['rice','turm','chil','rice','leaf'].forEach((k,i)=>{pr('basket',kb,-1.55+i*.78,.67,.7,1.15,i);ad(k,new T.SphereGeometry(.2,12,8),kb,M(-1.55+i*.78,.85,.7,0,0,0,1.1,.75,1.1))});pr('bananas',kb,1.8,.1,-.4,1.6);pr('pot',kb,-1.6,0,-.5,1.5);pr('pot',kb,-1.1,0,-.8,1.2);
  }
  // cart
  const cart=(x,z,ry)=>{const b=at(x,z,ry);ad('plank',box(2.5,.1,1.35),b,M(0,.95,0));for(const s of[-1,1]){ad('plank',box(2.5,.4,.06),b,M(0,1.18,s*.66));for(let i=0;i<8;i++)ad('wood',cyl(.028,.028,1.1,5),b,M(0,.72,s*.82,0,0,i*PI/8));const w=new T.TorusGeometry(.62,.055,6,22);ad('wood',w,b,M(0,.72,s*.82));ad('wood',cyl(.1,.1,.2,8),b,M(0,.72,s*.82,PI/2))}ad('wood',cyl(.05,.06,2.6,6),b,M(2.2,.78,.0,0,0,PI/2-.14));ad('wood',cyl(.05,.05,1.5,6),b,M(3.4,.62,0,PI/2));
    const c=new T.CylinderGeometry(.78,.78,2.4,14,1,true,0,PI);ad('roof',c,b,M(0,1.3,0,0,0,PI/2));boxes.push({x,z,ry,w:1.35,d:.9,h:1.6,y:b.elements[13]})};
  const well=(x,z)=>{const b=at(x,z,0);ad('stone',cyl(.95,1,.85,18,true),b,M(0,.35,0));ad('stone',new T.TorusGeometry(.95,.12,6,20),b,M(0,.78,0,PI/2));ad('dark',new T.CircleGeometry(.9,18),b,M(0,.45,0,-PI/2));for(const s of[-1,1])ad('wood',cyl(.06,.07,2,6),b,M(s*1.02,1,0));ad('wood',cyl(.05,.05,2.3,6),b,M(0,1.95,0,0,0,PI/2));circles.push({x,z,r:1.15})};
  if(!LV){cart(12,-2,.5);cart(-8,52,1.9);
  // well
  {const x=-3.5,z=27,b=at(x,z,0);ad('stone',cyl(.95,1,.85,18,true),b,M(0,.35,0));ad('stone',new T.TorusGeometry(.95,.12,6,20),b,M(0,.78,0,PI/2));ad('dark',new T.CircleGeometry(.9,18),b,M(0,.45,0,-PI/2));for(const s of[-1,1])ad('wood',cyl(.06,.07,2,6),b,M(s*1.02,1,0));ad('wood',cyl(.05,.05,2.3,6),b,M(0,1.95,0,0,0,PI/2));pr('bucket',b,.6,.86,.6,1.3);pr('pot',b,1.6,0,.7,1.7);pr('brass',b,1.95,0,.1,1.4);circles.push({x,z,r:1.15})}
  for(const[n,x,z,s]of[['pot',-12.4,32.4,2],['pot',-12.1,33.1,1.5],['basket',-13,27.6,1.4],['pot',13.2,29.2,1.8],['pot',12.9,24.6,1.9],['bucket',-31,1.2,1.4],['basket',-32.6,5.7,1.4],['pot',-14,.2,1.8],['bananas',14.2,43.4,1.7],['basket',26.8,17.3,1.4],['pot',-9.3,20.3,1.7],['bucket',-9.1,15.2,1.3]])props.push([n,x,Y(x,z),z,s,rnd(0,6)]);
  }
  // fences
  const fence=L=>{for(let i=1;i<L.length;i++){const[a,b]=[L[i-1],L[i]],l=hypot(b[0]-a[0],b[1]-a[1]),n=Math.round(l/.42),ry=-Math.atan2(b[1]-a[1],b[0]-a[0]);for(let k=0;k<=n;k++){const x=lerp(a[0],b[0],k/n),z=lerp(a[1],b[1],k/n);B.add('wood',cyl(.03,.035,rnd(.95,1.25),5),M(x,Y(x,z)+.5,z,rnd(-.07,.07),0,rnd(-.07,.07)))}
      for(const y of[.38,.82]){const mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,s=Math.atan2(Y(...b)-Y(...a),l);B.add('wood',cyl(.024,.024,l,5),M(mx,(Y(...a)+Y(...b))/2+y,mz,0,ry,PI/2+s))}const c=max(1,Math.round(l/.8));for(let k=0;k<=c;k++)circles.push({x:lerp(a[0],b[0],k/c),z:lerp(a[1],b[1],k/c),r:.3})}};
  if(!LV){fence([[-9,38],[-13,38.5],[-17,37.5]]);fence([[20,22],[23,20],[23,15]]);fence([[8,-22],[8,-32],[8,-44],[8,-56],[8,-66]]);fence([[-24,30],[-26,33.5],[-30,34]]);
  // scarecrow, haystacks
  for(const[x,z,s]of[[-26,38,1.2],[22,40,1],[-40,-6,1.3]]){B.add('roof',new T.SphereGeometry(1.4*s,14,10,0,2*PI,0,PI/2),M(x,Y(x,z)-.1,z,0,0,0,1,1.35,1));circles.push({x,z,r:1.4*s})}
  }
  const stupa=(x,z,k=1)=>{const b=M(x,Y(x,z)-.4*k,z,0,0,0,k);const pt=[[0,0],[8.4,0],[8.4,.7],[7.7,.75],[7.7,1.4],[7.1,1.45],[7.1,2.1],[6.6,2.15],[6.72,3.2],[6.62,4.6],[6.2,6],[5.4,7.3],[4.2,8.4],[2.7,9.15],[1.3,9.5],[0,9.55]].map(p=>new T.Vector2(...p));ad('white',new T.LatheGeometry(pt,40),b,M(0,0,0));
    // a bubble dome with a railed square and a pole of parasols: spires came centuries later
    ad('white',box(2.5,.5,2.5),b,M(0,9.6,0));for(let i=-2;i<3;i++)for(const s of[-1,1]){ad('white',box(.16,1.1,.16),b,M(i*.58,10.3,s*1.17));ad('white',box(.16,1.1,.16),b,M(s*1.17,10.3,i*.58))}for(const y of[10.15,10.5,10.85])for(const s of[-1,1]){ad('white',box(2.5,.13,.1),b,M(0,y,s*1.17));ad('white',box(.1,.13,2.5),b,M(s*1.17,y,0))}ad('stone',cyl(.11,.13,3.4,8),b,M(0,11.4,0));for(const[y,w]of[[11.5,1.35],[12.2,1.05],[12.9,.75]])ad('stone',cyl(w*.25,w,.17,20),b,M(0,y,0));ad('gold',new T.SphereGeometry(.13,10,8),b,M(0,13.2,0));
    ad('stone',new T.CylinderGeometry(12,12.6,1.4,36),b,M(0,-.55,0));for(let i=0;i<5;i++)ad('stone',box(2.4,.3,.5),b,M(12.3+i*.45,.0-i*.22,3,0,PI/2));circles.push({x,z,r:8.6*k});for(let i=0;i<14;i++){const a=i/14*2*PI;ad('stone',cyl(.16,.19,2.4,8),b,M(cos(a)*10.8,1.2,sin(a)*10.8))}};if(!LV)stupa(-88,-18);
  // bo tree terrace
  if(!LV){const b=at(...bo,0);ad('stone',new T.CylinderGeometry(4.2,4.4,1.5,24),b,M(0,-.05,0));circles.push({x:bo[0],z:bo[1],r:4.5});for(let i=0;i<6;i++){const a=i*PI/3+.3;pr('pot',b,cos(a)*3.8,.7,sin(a)*3.8,1.1)}}
  /* outpost on the bund, sluice */
  const tent=(x,z,ry,s)=>{const b=at(x,z,ry),g=new T.BufferGeometry,a=1.5*s,h=2*s,l=1.7*s;const p=[[-a,0,l],[-a,0,-l],[0,h,-l],[-a,0,l],[0,h,-l],[0,h,l],[a,0,-l],[a,0,l],[0,h,l],[a,0,-l],[0,h,l],[0,h,-l],[-a,0,-l],[a,0,-l],[0,h,-l]];g.setAttribute('position',new T.Float32BufferAttribute(p.flat(),3));g.computeVertexNormals();ad('canvas',g,b,M(0,-.05,0));for(const i of[-1,1])ad('wood',cyl(.05,.05,h*1.1,6),b,M(0,h*.53,i*l*.98));boxes.push({x,z,ry,w:a*.9,d:l,h,y:b.elements[13]})};
  if(!LV){tent(50,-88,1.5,1.1);tent(56.5,-88.3,1.65,1);tent(44,-70,.4,1.1);tent(-6,-88,1.4,1);}
  const ban=(x,z,k)=>{const b=at(x,z,0);ad('wood',cyl(.05,.07,5.2,7),b,M(0,2.5,0));ad(k,new T.PlaneGeometry(1,2.6,1,6),b,M(.55,3.5,0));ad('gold',new T.SphereGeometry(.1,8,6),b,M(0,5.15,0));ad('wood',cyl(.025,.025,1.1,5),b,M(.5,4.8,0,0,0,PI/2))};
  const camp=(x,z)=>{const p=new V3(x,Y(x,z),z);for(let i=0;i<7;i++)B.add('stone',new T.IcosahedronGeometry(.16,0),M(x+cos(i)*.55,p.y+.05,z+sin(i)*.55));for(let i=0;i<5;i++)B.add('wood',cyl(.05,.05,.9,6),M(x,p.y+.18,z,.9,i*1.3,0));circles.push({x,z,r:.7});FP.push(p);SM.push([x,z,.8]);return p};
  W.logs=[];W.waters=[];W.shFires=[];
  if(!LV){ban(24,-86,'blue');ban(36,-86,'blue');ban(41,-73,'blue');ban(12,-84,'blue');ban(-3,30,'cloth');ban(3,58,'cloth');
  for(let i=0;i<9;i++){const x=39+i*.62,z=-65.5+sin(i)*.1;B.add('wood',cyl(.07,.09,1.9,6),M(x,Y(x,z)+.75,z,.12,0,rnd(-.06,.06)));circles.push({x,z,r:.35})}
  W.fire=new V3(38.5,Y(38.5,-72),-72);for(let i=0;i<7;i++)B.add('stone',new T.IcosahedronGeometry(.16,0),M(W.fire.x+cos(i)*.55,W.fire.y+.05,W.fire.z+sin(i)*.55));for(let i=0;i<5;i++)B.add('wood',cyl(.05,.05,.9,6),M(W.fire.x,W.fire.y+.18,W.fire.z,.9,i*1.3,0));circles.push({x:W.fire.x,z:W.fire.z,r:.7});
  const sy=LAKE;{const x=SL.x;for(const s of[-1,1]){B.add('stone',box(.9,6.2,10),M(x+s*2.4,2.6,-84.5));boxes.push({x:x+s*2.4,z:-84.5,ry:0,w:.5,d:5,h:6,y:-.4})}B.add('stone',box(5.7,1,3.2),M(x,5.15,-86));B.add('stone',box(5.7,6,1),M(x,2.3,-88.6));
    for(const s of[-1,1])B.add('stone',box(.5,3.6,.6),M(x+s*1.7,1.4,-80.2));B.add('stone',box(4.3,.5,.8),M(x,3.3,-80.2));for(const s of[-1,1])B.add('wood',cyl(.13,.15,3.4,8),M(x+s*1.5,5.0,-80.1));B.add('wood',cyl(.14,.14,3.6,8),M(x,6.5,-80.1,0,0,PI/2))}
  // the camp where Kandula is held
  {const[x,z]=CAMP;const b=at(x,z,0);ad('wood',cyl(.24,.3,3.2,9),b,M(0,1.3,0));ad('iron',new T.TorusGeometry(.3,.05,6,16),b,M(0,.9,0,PI/2));circles.push({x,z,r:.5});tent(x-8,z+1,.5,1.15);tent(x-6.5,z-6.5,1.1,1);ban(x+5,z-6,'blue');ban(x+6.5,z+5,'blue');
    for(const[a,s]of[[.3,1],[2.1,.8]])ad('roof',new T.SphereGeometry(1.1*s,12,8,0,2*PI,0,PI/2),b,M(cos(a)*7,-.1,sin(a)*7,0,0,0,1,1.1,1)),circles.push({x:x+cos(a)*7,z:z+sin(a)*7,r:1*s});W.campfire=new V3(x+4.5,Y(x+4.5,z+1),z+1);for(let i=0;i<7;i++)ad('stone',new T.IcosahedronGeometry(.16,0),b,M(4.5+cos(i)*.55,W.campfire.y-Y(x,z)+.05,1+sin(i)*.55));for(let i=0;i<5;i++)ad('wood',cyl(.05,.05,.9,6),b,M(4.5,W.campfire.y-Y(x,z)+.18,1,.9,i*1.3,0));circles.push({x:x+4.5,z:z+1,r:.7})}
  }
  // sorcerers' rings: standing stones, a rock shelter, lamps
  SITES.forEach(([x,z],n)=>{const b=at(x,z,0);for(let i=0;i<9;i++){const a=.55+i*.65,r=5.2,px=x+sin(a)*r,pz=z+cos(a)*r,h=rnd(1.1,2);B.add('stone',box(.55,h*1.5,.4),M(px,Y(px,pz)+h*.45,pz,rnd(-.1,.1),a,rnd(-.12,.12)));circles.push({x:px,z:pz,r:.45});if(i%2)B.add('gold',cyl(.09,.05,.07,10),M(px,Y(px,pz)+h*1.2+.04,pz))}
    for(const[dx,dz,s,k]of[[-2.3,-3.6,1.5,1.5],[2.4,-3.7,1.6,1.4],[0,-5.1,1.9,1.5]]){const g=new T.IcosahedronGeometry(1,2),p=g.attributes.position;for(let i=0;i<p.count;i++){const v=new V3().fromBufferAttribute(p,i),q_=1+.35*(fbm(v.x*1.3+n*5+dx,v.y*1.4+v.z*1.7)-.5);p.setXYZ(i,v.x*q_,v.y*q_,v.z*q_)}g.computeVertexNormals();ad('stone',g,b,M(dx,.6,dz,0,dx,0,s,s*k,s));circles.push({x:x+dx,z:z+dz,r:s*.95})}
    {const g=new T.IcosahedronGeometry(1,2);ad('stone',g,b,M(0,3.05,-3.7,.12,.2,.06,3.6,.5,2.3))}ad('stone',box(1.5,.45,.8,1),b,M(0,.1,.9));ad('cloth',new T.PlaneGeometry(.7,1.5),b,M(-1.5,1.9,-1.9));ad('cloth',new T.PlaneGeometry(.7,1.5),b,M(1.6,1.85,-2));
    W.shFires.push(new V3(x+1.9,Y(x+1.9,z+.2)+.1,z+.2));for(let i=0;i<6;i++)B.add('stone',new T.IcosahedronGeometry(.14,0),M(x+1.9+cos(i*1.05)*.42,Y(x+1.9,z+.2)+.04,z+.2+sin(i*1.05)*.42));circles.push({x:x+1.9,z:z+.2,r:.5})});
  // lookout towers with a ladder on the south side and hay to the east
  W.tow=TOWERS.map(([x,z])=>{const b=at(x,z,0),y=Y(x,z);for(const i of[-1,1])for(const j of[-1,1]){ad('wood',cyl(.1,.15,TH+.6,8),b,M(i*1.45,TH/2,j*1.45,-j*.045,0,i*.045));circles.push({x:x+i*1.5,z:z+j*1.5,r:.2})}
    for(const h of[2.2,4.6,7])for(const s of[-1,1]){ad('wood',cyl(.05,.05,3.3,6),b,M(0,h,s*1.45,0,0,PI/2+.18*s));ad('wood',cyl(.05,.05,3.3,6),b,M(s*1.45,h,0,PI/2+.18*s))}
    for(let i=0;i<9;i++)ad('plank',box(.36,.08,3.3),b,M(-1.5+i*.375,TH-.04,0));for(const i of[-1,1])for(const j of[-1,1])ad('wood',cyl(.06,.07,2.4,7),b,M(i*1.4,TH+1.1,j*1.4));for(const s of[-1,1])ad('wood',cyl(.04,.04,2.9,6),b,M(s*(s<0?1.45:0),TH+.85,s<0?0:-1.45,s<0?PI/2:0,0,s<0?0:PI/2));ad('roof',roof(2.7,2.7,1.1,.55),b,M(0,TH+2.2,0));
    for(const s of[-1,1])ad('wood',cyl(.045,.05,TH+.9,6),b,M(s*.33,TH/2,1.78));for(let h=.3;h<TH+.5;h+=.38)ad('wood',cyl(.028,.028,.72,5),b,M(0,h,1.78,0,0,PI/2));
    const hx=x+4.6;ad('roof',new T.SphereGeometry(1.7,16,10,0,2*PI,0,PI/2),b,M(4.6,Y(hx,z)-y-.15,0,0,0,0,1,.75,1));ad('blue',new T.PlaneGeometry(.6,1.7),b,M(-1.75,TH+1.2,1.5));return{x,z,y,h:TH,hx,hz:z}});
  if(LV)LV.build({W,B,M,T,V3,Batch,m,S,box,cyl,at,ad,Y,hut,shed,roof,cart,well,fence,stupa,tent,ban,camp,pr,props,boxes,circles,rnd,Q,smoke:(...a)=>SM.push(a),fire:p=>FP.push(p),cos,sin,PI,hypot,min,max,abs,lerp});
  if(!LV){
  // the officer's chest with the letter
  {const x=CAMP[0]-4.4,z=CAMP[1]-3.2,b=at(x,z,.5);ad('plank',box(.95,.42,.5),b,M(0,.2,0));ad('iron',box(.97,.05,.52),b,M(0,.3,0));ad('rice',box(.42,.03,.09),b,M(.05,.44,.05,0,.3,0));ad('gold',cyl(.05,.05,.02,12),b,M(.2,.465,.02));circles.push({x,z,r:.5});W.chest={x,z}}
  // sharpened stakes either side of the road block
  for(const[a,b]of[[-13,-4.2],[6.2,8.2]])for(let x=a;x<=b;x+=.55){const z=-67+sin(x*2)*.12;B.add('wood',cyl(.05,.13,2.7,6),M(x,Y(x,z)+1.05,z,.1,0,rnd(-.05,.05)));circles.push({x,z,r:.34})}
  }
  B.build();
  if(!LV){W.block=new T.Group;W.logs=[];{const b=new Batch(W.block,m);for(let x=-3.7;x<=5.8;x+=.56){const g=new T.Group,q=new Batch(g,m);q.add('wood',cyl(.05,.14,2.9,6),M(0,.1,0));q.build();g.position.set(x,Y(x,-67)+1.05,-67);g.rotation.set(rnd(-.05,.15),0,rnd(-.07,.07));S.add(g);const c={x,z:-67,r:.4,gate:1};circles.push(c);W.logs.push({g,c,v:null})}for(const y of[.8,1.7]){const g=new T.Group,q=new Batch(g,m);q.add('wood',cyl(.09,.09,10,7),M(0,0,0,0,0,PI/2));q.build();g.position.set(1.05,Y(1,-67)+y,-66.8);S.add(g);W.logs.push({g,c:null,v:null})}}
  // Soma's cage beside the tents
  W.cage=new T.Group;{const b=new Batch(W.cage,m);for(let i=0;i<8;i++)for(const s of[-1,1]){b.add('wood',cyl(.035,.04,1.7,6),M(-.8+i*.23,.85,s*.8));if(s>0||i<2||i>5)b.add('wood',cyl(.035,.04,1.7,6),M(s*.8,.85,-.8+i*.23))}for(const y of[.1,1.65])for(const s of[-1,1]){b.add('wood',cyl(.045,.045,1.75,6),M(0,y,s*.8,0,0,PI/2));b.add('wood',cyl(.045,.045,1.75,6),M(s*.8,y,0,PI/2))}for(let i=0;i<5;i++)b.add('wood',cyl(.03,.03,1.7,6),M(-.7+i*.35,1.67,0,PI/2));b.build(W.cage)}
  W.cagePos=[46.5,-77];W.cage.position.set(46.5,Y(46.5,-77)-.05,-77);S.add(W.cage);W.cageDoor=new T.Group;{const b=new Batch(W.cageDoor,m);for(let i=0;i<4;i++)b.add('wood',cyl(.035,.04,1.6,6),M(0,.85,.05+i*.23));for(const y of[.3,1.4])b.add('wood',cyl(.03,.03,.85,6),M(0,y,.4,PI/2));b.build(W.cageDoor)}W.cageDoor.position.set(-.8,0,-.4);W.cage.add(W.cageDoor);circles.push({x:46.5,z:-77,r:1.05});
  W.breakBlock=(dx,dz)=>{for(const l of W.logs){if(l.c){const i=circles.indexOf(l.c);if(i>=0)circles.splice(i,1)}l.v=new V3(dx*rnd(3,7)+rnd(-2,2),rnd(3,7),dz*rnd(3,7)+rnd(-2,2));l.w=new V3(rnd(-6,6),rnd(-4,4),rnd(-6,6));l.t=0}W.broken=true};
  // the gate and its wheel
  W.gate=new T.Group;{const b=new Batch(W.gate,m);for(let i=-3;i<4;i++)b.add('plank',box(.43,3,.14),M(i*.44,0,0));for(const y of[-1,0,1])b.add('iron',box(3.1,.14,.2),M(0,y,0));b.add('wood',cyl(.06,.06,3.6,6),M(0,3.1,0));b.build(W.gate)}W.gate.position.set(SL.x,1.35,-80.15);S.add(W.gate);
  W.wheel=new T.Group;{const b=new Batch(W.wheel,m);b.add('wood',new T.TorusGeometry(.62,.06,8,24));for(let i=0;i<4;i++)b.add('wood',cyl(.035,.035,1.55,6),M(0,0,0,0,0,i*PI/4));b.add('iron',cyl(.09,.09,.4,8),M(0,0,0,PI/2));b.build(W.wheel)}const wx=SL.x+3.6,wz=-78.6;W.wheel.position.set(wx,Y(wx,wz)+1.15,wz);{const b=new Batch(S,m);b.add('wood',cyl(.08,.1,1.5,7),M(wx,Y(wx,wz)+.5,wz-.18));b.build()}S.add(W.wheel);circles.push({x:wx,z:wz,r:.45});
  }
  /* water */
  const wn=(()=>{const n=128,a=new Uint8Array(n*n*4),f=(x,y)=>{let s=0;for(let k=1;k<6;k++)s+=sin(2*PI*(x*k*[1,2,-1,3,2][k-1]+y*k*[2,-1,3,1,-3][k-1])/n+k*1.7)/k**.8;return s};for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=(j*n+i)*4;a[k]=128+(f(i+1,j)-f(i-1,j))*70;a[k+1]=128+(f(i,j+1)-f(i,j-1))*70;a[k+2]=255;a[k+3]=255}const t=new T.DataTexture(a,n,n);t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true;return t})();
  const wmat=(rx,c='#33544f',o=.93)=>{const n=wn.clone();n.repeat.set(rx,rx);n.needsUpdate=true;return new T.MeshStandardMaterial({color:c,roughness:.07,metalness:.15,normalMap:n,normalScale:new T.Vector2(.14,.14),transparent:true,opacity:o,envMapIntensity:1.5})};
  const pl=(w,d)=>{const g=new T.PlaneGeometry(w,d);g.rotateX(-PI/2);return g};
  const lake=new T.Mesh(LV?pl(556,556):pl(330,150),wmat(LV?60:26));lake.position.set(0,LAKE,LV?0:-163);lake.receiveShadow=true;S.add(lake);if(LV){lake.visible=LV.sea!=null;W.waters=[lake]}else{
  W.flow=new T.Mesh(pl(3.2,59),wmat(3,'#4d5f4a',.9));W.flow.position.set(30,-1.2,-50);W.flow.visible=false;S.add(W.flow);
  W.pad=[];for(const[a,b]of[[10,27.2],[32.8,70]]){const o=new T.Mesh(pl(b-a,40),wmat(7,'#4c6058',.82));o.position.set((a+b)/2,-.3,-46);o.visible=false;S.add(o);W.pad.push(o)}
  {const g=new T.PlaneGeometry(3.1,3.4,1,1),f=new T.Mesh(g,new T.MeshStandardMaterial({color:'#dfe9e6',transparent:true,opacity:.75,roughness:.3,normalMap:wn}));f.position.set(30,.95,-79.6);f.rotation.x=-.28;f.visible=false;S.add(f);W.fall=f}
  W.waters=[lake,W.flow,...W.pad,W.fall];}
  // rice shoots: grow when the water comes
  {const g=mergeGeometries([0,1,2,3,4,5,6,7].map(i=>{const p=new T.PlaneGeometry(.022,.5,1,2);p.translate(0,.25,0);const a=p.attributes.position;for(let k=0;k<a.count;k++)a.setZ(k,a.getY(k)**2*.5);p.rotateY(i*.79);p.translate(cos(i)*.045,0,sin(i)*.045);return p}));
   const mm=sway(new T.MeshLambertMaterial({color:LV?.rice||'#9a8a4a',side:T.DoubleSide}),.0),L=[];const[fa,fb,fc_,fd]=LV?LV.fbox||[0,0,0,0]:[10.8,70,-65.4,-26.5];for(let x=fa;x<fb;x+=.5)for(let z=fc_;z<fd;z+=.5)if(inField(x,z)&&ridge(x,z)<.1&&hash(x,z)<Q.rice)L.push([x+rnd(-.1,.1),z+rnd(-.1,.1)]);const im=new T.InstancedMesh(g,mm,L.length);L.forEach(([x,z],i)=>im.setMatrixAt(i,M(x,Y(x,z)-.04,z,0,rnd(0,6),0,rnd(.7,1.2))));im.receiveShadow=true;im.computeBoundingSphere();S.add(im);W.rice=im}

  W.rice??=null;
  /* plants */
  const lm=(t,a=.05,o={})=>sway(new T.MeshLambertMaterial({map:t,alphaTest:.4,side:T.DoubleSide,...o}),a);
  const bark=std('bark',{color:'#b5a593'},1),mats={bark,leafA:lm(tex.leafA,.05,{color:new T.Color(1.12,1.3,.74)}),leafB:lm(tex.leafB,.05,{color:new T.Color(1.08,1.5,.8)}),frond:lm(tex.frond,.10,{color:new T.Color(1.15,1.3,.8)}),banana:lm(tex.banana,.05,{color:'#a9b67a'}),fern:lm(tex.frond,.0,{color:'#b8d088'}),trunk:std('bark',{color:'#b8a890'},1),stem:new T.MeshLambertMaterial({color:'#8a9a55'})};
  mats.basketX=m.roof;for(const k of['rock','basket','bucket','pot','jug','bananas','brass'])mats[k]=new T.MeshStandardMaterial({map:tex[k],roughness:k=='brass'?.4:.85,metalness:k=='brass'?.7:0});
  // drooping strip for fronds and leaves
  const strip=(len,wid,seg,rise,drop,fold)=>{const P=[],U=[],Nn=[],I=[];let x=0,y=0,a=rise;const pts=[[0,0]];for(let i=0;i<seg;i++){x+=cos(a)*len/seg;y+=sin(a)*len/seg;a-=drop/seg*(1+i/seg);pts.push([x,y])}
    pts.forEach(([x,y],i)=>{for(const s of[-1,0,1]){P.push(x,y-abs(s)*fold*wid,s*wid*.5);U.push(.5+s*.5,i/seg);const n=new V3(-.15,1,s*.35).normalize();Nn.push(n.x,n.y,n.z)}});for(let i=0;i<seg;i++)for(const k of[0,1]){const b=i*3+k;I.push(b,b+3,b+1,b+1,b+3,b+4)}
    const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(Nn,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);return g};
  const palm=(H_,lean,nf,seg)=>{const tr=[],n=seg*2;let x=0,y=0;const c=[];for(let i=0;i<=n;i++){const f=i/n;c.push([lean*f*f,H_*f,.2-.09*f+(i==0?.1:0)])}for(let i=0;i<n;i++){const[a,b]=[c[i],c[i+1]],g=cyl(b[2],a[2],hypot(b[0]-a[0],b[1]-a[1])*1.03,seg>3?8:5,true,1);tr.push(clean(g.applyMatrix4(M((a[0]+b[0])/2,(a[1]+b[1])/2,0,0,0,-Math.atan2(b[0]-a[0],b[1]-a[1])))))}
    const fr=[];for(let i=0;i<nf;i++){const e=i/nf,g=strip(rnd(4.6,5.5),1.75,seg,1.2-e*1.5,1.6+e*.3,.2);g.applyMatrix4(M(lean,H_-.05,0,0,i*2.4,0));fr.push(clean(g))}
    const nuts=[];if(seg>3)for(let i=0;i<7;i++)nuts.push(clean(new T.SphereGeometry(.15,8,6).applyMatrix4(M(lean+cos(i*.9)*.26,H_-.32-rnd(0,.15),sin(i*.9)*.26))));
    return[['trunk',mergeGeometries(tr)],['frond',mergeGeometries(fr)],...(nuts.length?[['stem',mergeGeometries(nuts)]]:[])]};
  const banana=()=>{const s=[clean(cyl(.09,.15,2.1,8).applyMatrix4(M(0,1.05,0)))],l=[];for(let i=0;i<9;i++){const g=strip(rnd(1.9,2.7),.62,6,1.35-i*.1,1.5+i*.08,.12);g.applyMatrix4(M(0,1.9,0,0,i*2.4,0));l.push(clean(g))}return[['stem',mergeGeometries(s)],['banana',mergeGeometries(l)]]};
  const fern=()=>{const l=[];for(let i=0;i<8;i++){const g=strip(rnd(.55,.85),.24,4,1.1,1.5,.1);g.applyMatrix4(M(0,0,0,0,i*.8,0));l.push(clean(g))}return[['fern',mergeGeometries(l)]]};
  const nat=n=>{const r=[];nature.getObjectByName(n).traverse(o=>{if(o.isMesh)r.push([o.material.name,o.geometry])});return r};
  const placed=[];W.lod=[];
  // near / far instanced pair, re-sorted as the player moves
  function plants(near,far,list,cut,shadow=true){if(!list.length)return;const mk=(parts,sh)=>parts.map(([k,g])=>{const o=new T.InstancedMesh(g,mats[k],list.length);o.castShadow=sh;o.receiveShadow=true;o.frustumCulled=false;o.count=0;S.add(o);return o});
    W.lod.push({n:mk(near,shadow),f:far?mk(far,false):null,cut,max:far?1e9:cut,L:list.map(([x,z,s,ry,y])=>({x,z,m:M(x,(y??Y(x,z))-.08,z,0,ry??rnd(0,6.28),0,s)}))})}
  const free=(x,z,r)=>!CLEAR.some(c=>hypot(c[0]-x,c[1]-z)<c[2]+r)&&road(x,z)>r+1.4&&!inField(x,z)&&canal(x,z)>r+2&&!boxes.some(b=>hypot(b.x-x,b.z-z)<max(b.w,b.d)+r+1.2)&&!circles.some(c=>hypot(c.x-x,c.z-z)<c.r+r)&&!placed.some(c=>hypot(c[0]-x,c[1]-z)<c[2]+r)&&(LV?W.ground(x,z)>LAKE+.7&&!LV.bare?.(x,z):!(abs(z-BUND)<13&&abs(x)<135)&&!(z<BUND&&W.ground(x,z)<LAKE+.6)&&!(x>7&&x<74&&z>-90&&z<-22));
  const scatter=(n,r,R0,R1,s0,s1,col=0,cx=0,cz=5)=>{const o=[];for(let t=0;t<n*30&&o.length<n;t++){const a=rnd(0,2*PI),d=lerp(R0,R1,sqrt(rnd())),x=cx+cos(a)*d,z=cz+sin(a)*d;if(abs(x)>268||abs(z)>268||!free(x,z,r))continue;const s=rnd(s0,s1);o.push([x,z,s]);placed.push([x,z,r]);if(col&&hypot(x,z)<170)circles.push({x,z,r:col*s})}return o};
  const wood=LV?.wood??1,near=LV?LV.palms||[]:[[-10,41,1.05],[-22,27,1],[9,34,1.1],[20,36,.95],[-27,9,1.05],[-6,-8,1],[23,6,1.1],[31,24,1],[-40,18,1],[12,56,1.05],[-14,60,1],[-3,72,1.1],[8,78,1],[-24,52,1.1],[-41,34,.95]];for(const[x,z]of near){placed.push([x,z,1.5]);circles.push({x,z,r:.32})}
  const p1=palm(9.5,1.5,21,7),p2=palm(12,-1.2,22,7),pf=palm(10.5,1,11,3),sp=[...near.map(([x,z,s])=>[x,z,s]),...scatter(150*(LV?.palm??1)*min(1,wood*1.2),2.2,LV?8:24,150,.85,1.25,.3)];
  plants(p1,pf,sp.filter((_,i)=>i%2),46);plants(p2,pf,sp.filter((_,i)=>i%2==0),46);
  const boT=nat('treeB');plants(nat('treeB'),nat('treeB_far'),[...(LV?(LV.big||[]).map(([x,z,s])=>{circles.push({x,z,r:.6*s});return[x,z,s]}):[[bo[0],bo[1],1.35,0,Y(...bo)+.6],[4.5,66,.85],[-12,82,.95],[24,58,.9]]),...scatter(55*wood,4,LV?14:40,165,.7,1.1,.35)],48);
  plants(nat('treeA'),nat('treeA_far'),[...(LV?[]:[[-21,38,.55],[33,8,.6],[-52,12,.7]]),...scatter(95*wood,3.4,LV?12:36,170,.6,1,.22)],44);
  plants(palm(10,1,9,3),null,scatter(230,2.5,150,265,1,1.5),1e9,false);plants(nat('treeB_far'),null,scatter(230,4,140,268,.9,1.5),1e9,false);plants(nat('treeA_far'),null,scatter(150,4,140,268,.8,1.3),1e9,false);
  plants(banana(),null,LV?[...(LV.bananas||[]),...scatter(34*min(1,wood),1.2,10,90,.75,1.1,.16)]:[[-11.5,34.5,1],[-12.8,35.6,.85],[12,31.5,1],[-29,20.5,1.05],[-30.2,21.6,.8],[23.5,17.5,1],[-37,7,1],[-38,6,.8],[10,43,1],[4.5,40,.9],...scatter(34,1.2,14,60,.75,1.1,.16)],85);
  plants(nat('bushA'),null,scatter(Q.bush,1.3,18,130,.7,1.5),95);plants(nat('bushB'),null,scatter(Q.bush,1.3,16,130,.7,1.5),95);plants(fern(),null,scatter(Q.bush*1.6,.6,10,75,.8,1.6),40,false);
  const rk=[...(LV?.rocks||[]).map(([x,z,s])=>{circles.push({x,z,r:.7*s});return[x,z,s]}),...scatter(34*(LV?.stones??1),1.2,LV?10:22,130,.5,1.6,.55)];if(!LV)for(let i=0;i<26;i++)rk.push([rnd(-110,110),BUND-6.5+rnd(-1,1),rnd(.3,.8)]);
  {const g=nat('rock')[0][1];g.computeBoundingBox();const b=g.boundingBox,k=1.7/(b.max.x-b.min.x);g.translate(-(b.max.x+b.min.x)/2,-b.min.y*.75,-(b.max.z+b.min.z)/2);g.scale(k,k,k);plants([['rock',g]],null,rk,150)}
  for(const n of['basket','bucket','pot','bananas','brass']){let[k,g]=nat(n)[0];if(n=='basket')g=new T.LatheGeometry([[.001,.02],[.17,.02],[.235,.13],[.27,.235],[.285,.25],[.275,.262],[.25,.24],[.21,.13],[.15,.05],[.001,.05]].map(v=>new T.Vector2(...v)),20);g.computeBoundingBox();const c=g.boundingBox,L=props.filter(p=>p[0]==n);if(!L.length)continue;g.translate(-(c.max.x+c.min.x)/2,-c.min.y,-(c.max.z+c.min.z)/2);const h=({basket:.24,bucket:.32,pot:.32,jug:.26,bananas:.22,brass:.2})[n]/(c.max.y-c.min.y);const o=new T.InstancedMesh(g,n=='basket'?mats.basketX:mats[k],L.length);L.forEach((p,i)=>o.setMatrixAt(i,M(p[1],p[2],p[3],0,p[5],0,p[4]*h)));o.castShadow=o.receiveShadow=true;o.computeBoundingSphere();S.add(o)}

  /* sky, haze, mountains */
  const SK=LV?.sky||{},FOG=new T.Color(SK.fog||'#b4c6cc'),TI=new T.Color(SK.tint||'#ffffff');S.fog=new T.FogExp2(FOG,SK.dens||.0052);W.sun=new V3(...(SK.sun||[-.56,.60,-.57])).normalize();W.night=!!SK.night;
  tex.sky.wrapS=T.RepeatWrapping;const skm=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{t:{value:tex.sky},f:{value:FOG},s:{value:W.sun},r:{value:0},ti:{value:TI},gl:{value:SK.night?.25:1}},vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D t;uniform vec3 f,s,ti;uniform float r,gl;varying vec3 d;void main(){vec3 n=normalize(d);float u=atan(n.z,-n.x)/6.2831853+r,v=acos(clamp(n.y,-1.,1.))/3.14159265;vec3 c=texture2D(t,vec2(u,1.-min(v,.56)/.625)).rgb*1.12*ti;float k=smoothstep(.34,.0,n.y);c=mix(c,f*1.05,k*k*.96);float g=max(dot(n,s),0.);c+=vec3(1.,.86,.62)*(pow(g,9.)*.28+pow(g,900.)*6.)*gl;gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});skm.uniforms.r.value=.5947-Math.atan2(W.sun.z,-W.sun.x)/(2*PI);
  const sky=new T.Mesh(new T.SphereGeometry(1400,40,24),skm);sky.frustumCulled=false;sky.renderOrder=-10;S.add(sky);W.sky=sky;
  for(const[r,h,c,o]of[[1050,150,'#9db4c2',5],[760,92,'#879fa6',1.3],[520,48,'#74897f',8]]){const n=200,p=[],ix=[];for(let i=0;i<=n;i++){const a=i/n*2*PI,k=h*(.25+1.05*fbm(cos(a)*5+o,sin(a)*5+o)**1.6*1.6+.12*vn(cos(a)*40+o,sin(a)*40));p.push(cos(a)*r,-30,sin(a)*r,cos(a)*r,k,sin(a)*r);if(i<n){const b=i*2;ix.push(b,b+1,b+2,b+2,b+1,b+3)}}
    const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);const mm=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{c:{value:new T.Color(c).multiply(TI)},f:{value:FOG},h:{value:h}},vertexShader:'varying float y;void main(){y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 c,f;uniform float h;varying float y;void main(){gl_FragColor=vec4(mix(f,c,smoothstep(-8.,h*.9,y)*.85),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});const o_=new T.Mesh(g,mm);o_.frustumCulled=false;S.add(o_)}
  {const es=new T.Scene,sk=new T.Mesh(sky.geometry,skm.clone());sk.material.uniforms.t.value=tex.sky;sk.material.toneMapped=false;es.add(sk);const gd=new T.Mesh(new T.CircleGeometry(1300,24).rotateX(-PI/2),new T.MeshBasicMaterial({color:'#5d6a3c'}));gd.position.y=-12;es.add(gd);const pm=new T.PMREMGenerator(R);S.environment=pm.fromScene(es,.02,.1,3000).texture;S.environmentIntensity=SK.env??.72;pm.dispose()}
  const sun=new T.DirectionalLight(SK.light||'#ffe3b4',SK.power??4.1);sun.castShadow=true;sun.shadow.mapSize.set(Q.shadow,Q.shadow);const sr=Q.sr;Object.assign(sun.shadow.camera,{left:-sr,right:sr,top:sr,bottom:-sr,near:1,far:190});sun.shadow.bias=-.0004;sun.shadow.normalBias=.05;S.add(sun,sun.target);W.light=sun;
  S.add(new T.HemisphereLight(SK.hemi||'#cfe0f2','#6d6a44',SK.fill??.55));
  // chimney smoke
  W.smoke=[];const smt=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,2,32,32,32);g.addColorStop(0,'#ffffffaa');g.addColorStop(1,'#ffffff00');x.fillStyle=g;x.fillRect(0,0,64,64);return new T.CanvasTexture(c)})();
  for(const[x,z,y]of LV?SM.slice(0,7):[[-15,30,4.3],[16,28,4.4],[-11,17.5,4],[38.5,-72,.8],[-38.5,-54,.8]])for(let i=0;i<7;i++){const s=new T.Sprite(new T.SpriteMaterial({map:smt,color:'#cfd3d0',transparent:true,opacity:.2,depthWrite:false}));S.add(s);W.smoke.push({s,x,z,y:Y(x,z)+y,t:i/7})}
  W.smokeTex=smt;
  // fires: soft additive sprites
  W.fires=(LV?[...FP,...W.shFires]:[W.fire,W.forge,W.campfire,...W.shFires]).map((p,i)=>{const g=new T.Group;g.position.copy(p);const f=[];for(let k=0;k<12;k++){const o=new T.Sprite(new T.SpriteMaterial({map:smt,color:'#ff7a20',transparent:true,blending:T.AdditiveBlending,depthWrite:false}));o.userData={t:k/12,x:rnd(-.16,.16),z:rnd(-.16,.16)};g.add(o);f.push(o)}const l=new T.PointLight('#ff8a30',i==1&&!LV?5:16,LV?13:8,1.8);l.position.y=.9;if(i<(LV?.lights??3))g.add(l);else if(!LV)g.scale.setScalar(.9);if(i==1&&!LV)g.scale.setScalar(.75);S.add(g);return{f,l}});

  let lt=0,lx=1e9,lz=0;
  W.update=(dt,cam,pl_)=>{wind.value+=dt;cpos.value.copy(cam.position);push.value.copy(pl_);sky.position.set(cam.position.x,0,cam.position.z);
    const t=wind.value;W.waters.forEach((w,i)=>{if(w.visible){const o=w.material.normalMap.offset;i==0?o.set(t*.006,t*.004):i==1||i==4?o.set(0,t*(i==4?.9:.25)):o.set(t*.01,0)}});
    // snap the shadow box to texels so edges do not crawl
    const s=2*sr/Q.shadow,f=new V3(0,0,-1).applyQuaternion(cam.quaternion),lr=new V3(0,1,0).cross(W.sun).normalize(),lu=new V3().crossVectors(W.sun,lr),pc=new V3(pl_.x+f.x*sr*.45,0,pl_.z+f.z*sr*.45);pc.y=W.gy=(W.gy??0)+(Math.round(Y(pl_.x,pl_.z)/4)*4-(W.gy??0));const la=pc.dot(lr),lb=pc.dot(lu);pc.addScaledVector(lr,Math.round(la/s)*s-la).addScaledVector(lu,Math.round(lb/s)*s-lb);const cx=pc.x,cy=pc.y,cz=pc.z;sun.target.position.set(cx,cy,cz);sun.position.set(cx+W.sun.x*90,cy+W.sun.y*90,cz+W.sun.z*90);
    lt-=dt;if(lt<0||hypot(pl_.x-lx,pl_.z-lz)>4){lt=2;lx=pl_.x;lz=pl_.z;for(const L of W.lod){let a=0,b=0;for(const e of L.L){const d=hypot(e.x-lx,e.z-lz);if(d<L.cut){for(const o of L.n)o.setMatrixAt(a,e.m);a++}else if(L.f){for(const o of L.f)o.setMatrixAt(b,e.m);b++}}for(const o of L.n){o.count=a;o.instanceMatrix.needsUpdate=true}if(L.f)for(const o of L.f){o.count=b;o.instanceMatrix.needsUpdate=true}}}
    for(const F of W.fires){for(const o of F.f){const u=o.userData;u.t+=dt*1.25;if(u.t>1){u.t-=1;u.x=rnd(-.17,.17);u.z=rnd(-.17,.17)}const k=u.t;o.position.set(u.x*(1-k*.7)+sin(t*6+u.z*30)*.03*k,.1+k*.75,u.z*(1-k*.7));o.scale.setScalar(.5*(1-k*.75));o.material.color.setRGB(1,.62-.42*k,.22*(1-k));o.material.opacity=min(1,k*6)*(1-k)*1.5};F.l.intensity=(F==W.fires[1]&&!LV?5:LV?26:15)*(1+sin(t*19)*.2+sin(t*31)*.13)}
    for(const p of W.smoke){p.t=(p.t+dt*.11)%1;const k=p.t;p.s.position.set(p.x+k*k*3.5+sin(t+k*9)*.15,p.y+k*6,p.z+k*1.2);p.s.scale.setScalar(.5+k*3);p.s.material.opacity=.2*sin(k*PI)}
    for(const l of W.logs)if(l.v&&l.t<6){l.t+=dt;l.v.y-=9.8*dt;l.g.position.addScaledVector(l.v,dt);const y=Y(l.g.position.x,l.g.position.z)+.15;if(l.g.position.y<y){l.g.position.y=y;l.v.multiplyScalar(.45);l.v.y=Math.abs(l.v.y)*.3;l.w.multiplyScalar(.5);l.g.rotation.z+=(PI/2-l.g.rotation.z)*.3}l.g.rotation.x+=l.w.x*dt;l.g.rotation.y+=l.w.y*dt;if(l.g.position.y>y+.05)l.g.rotation.z+=l.w.z*dt}
    if(W.open>0&&W.open<1||W.opening){W.open=min(1,(W.open||0)+dt/9);const k=W.open;W.gate.position.y=1.35+sm(0,.35,k)*2.1;W.wheel.rotation.z=-sm(0,.35,k)*9;W.fall.visible=W.flow.visible=k>.06;W.fall.scale.y=sm(.05,.2,k);W.flow.position.y=lerp(-1.2,-.12,sm(.1,.4,k));const p=sm(.35,1,k);for(const o of W.pad){o.visible=p>0;o.position.y=lerp(-.2,.19,p)}wet.value=p;W.rice.material.color.set('#9a8a4a').lerp(new T.Color('#6fae3a'),p);if(k>=1)W.opening=false}};
  W.openNow=()=>{W.open=.999;W.opening=true};W.openGate=()=>{W.open=.001;W.opening=true};
  return W}
