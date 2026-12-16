import { useEffect,useMemo,useRef } from 'react';
import { Canvas,useFrame,useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { CatmullRomCurve3,Color,ConeGeometry,CylinderGeometry,Group,Mesh,MeshStandardMaterial,SphereGeometry,TubeGeometry,Vector3,type BufferGeometry } from 'three';
import type { Tour } from './organTours';

type P=[number,number,number];
const tau=Math.PI*2;
const red='#e45462',blue='#549ad9',rose='#da8185',gold='#ffcf83',mint='#79e6d1',plum='#924764';
function circle(i:number,n:number,r:number,z=0):P {return [Math.cos(i*tau/n)*r,Math.sin(i*tau/n)*r,z]}
const seq=(n:number,f:(i:number)=>P)=>Array.from({length:n},(_,i)=>f(i));
export function buildTour(id:Tour,step:number) {
 const group=new Group(), animate:((t:number)=>void)[]=[];
 const ball=new SphereGeometry(1,24,16);
 const materials=new Map<string,MeshStandardMaterial>();
 function add(g:BufferGeometry,c:string,p:P,opacity=1){
  const key=c+opacity;
  if(!materials.has(key))materials.set(key,new MeshStandardMaterial({color:new Color(c),roughness:0.46,opacity,transparent:opacity<1,depthWrite:opacity===1}));
  const m=new Mesh(g,materials.get(key)!);m.position.set(...p);group.add(m);return m;
 }
 function oval(c:string,p:P,x:number,y=x,z=x,a=1){const m=add(ball,c,p,a);m.scale.set(x,y,z);return m}
 function pipe(c:string,p:P[],r:number,moving=false){
  const curve=new CatmullRomCurve3(p.map(v=>new Vector3(...v)));
  add(new TubeGeometry(curve,Math.max(16,p.length*2),r,9,false),c,[0,0,0],moving?0.48:1);
  if(moving)for(let i=0;i<4;i++){const bead=oval(gold,p[0]!,r*.84);animate.push(t=>curve.getPointAt((t*.34+i/4)%1,bead.position))}
 }
 function ring(n:number,r:number,size:number,c:string,z=0){
  for(let i=0;i<n;i++)oval(c,circle(i,n,r,z),size,size,.75*size)
 }
 const beat=(t:number)=>Math.max(0,Math.sin(t*5));
 if(id==='heart'){
  if(step===0){
   oval('#bb475e',[0,-.1,0],.99,1.16,.72).rotation.z=.37;
   pipe(red,[[.1,.6,0],[0,1.3,0],[.62,1.32,0],[.8,.45,-.25]],.19);
   pipe(blue,[[-.69,1.29,0],[-.64,.51,0],[-.91,-.48,0]],.15);
   pipe('#91304b',[[-.65,.54,.4],[0,.34,.72],[.25,-.35,.68],[.36,-.98,.4]],.05);
  }else if(step<3){
   for(const d of [-1,1]){
    const c=d<0?blue:red,x=d*.54;
    oval(c,[x,.65,0],.48,.44,.4,.72);
    const lower=oval(c,[x,-.53,0],.48,.65,.47,.7);
    animate.push(t=>lower.scale.y=.65-.09*beat(t));
    for(const sign of [-1,1]){
     const valve=oval('#ffe0c3',[x+sign*.16,.14,.37],.19,.055,.12);
     animate.push(t=>valve.rotation.z=sign*(1-beat(t))*.86);
    }
    if(step===2)pipe(c,[[x*1.9,1.34,0],[x,.7,0],[x,-.62,0],[x*.28,-.37,.28],[x*.28,1.23,.28],[x*1.45,1.49,.28]],.085,true);
   }
  }else{
   for(const d of [-1,1]){
    pipe(rose,[[-1.35,0,0],[-.35,0,0],[.49,d*.45,0],[1.29,d*.59,0]],.22);
    oval(plum,[.56,d*.45,.19],.18,.08,.07);
    for(let j=0;j<6;j++)oval(gold,[.74+j*.095,d*(.49+j*.017),0],.016,.23,.23);
   }
   for(let j=0;j<9;j++)oval(j===4?plum:gold,[-1.25+j*.11,0,0],.02,.23,.23);
   animate.push(t=>group.scale.x=1-.14*beat(t));
  }
 }else if(id==='lungs'){
  if(step<2){
   pipe('#e9c6b9',[[0,1.42,0],[0,.4,0]],.136);
   for(const d of [-1,1]){
    if(!step)oval(rose,[d*.73,-.18,0],.59,1.15,.6,.72).rotation.z=d*.19;
    pipe(gold,[[0,.42,0],[d*.49,.12,0],[d*.73,-.63,0]],.1,step===1);
    if(step)for(let j=0;j<4;j++){
     const y=.17-j*.29,x=d*(.44+j*.09);
     pipe(rose,[[x,y,0],[d*.97,y+.16,0],[d*1.29,y+.3,0]],.058);
     for(const k of [-1,1])pipe(rose,[[d*.97,y+.16,0],[d*1.18,y+k*.15,.14],[d*1.36,y+k*.17,.22]],.033);
    }
   }
  }else if(step===2){
   pipe(gold,[[0,1.4,0],[0,.3,0]],.14);
   for(let i=0;i<9;i++){
    const sac=oval(rose,circle(i,9,.76,-.12),.42,.45,.4,.82);
    animate.push(t=>sac.scale.setScalar(.42+.046*Math.sin(t*2)));
   }
   oval('#f6aaaa',[0,0,.26],.47);
   pipe(red,seq(40,i=>circle(i,39,1.05,.33+.18*Math.cos(i*.81))),.07,true);
  }else{
   for(let i=-3;i<=3;i++){oval(rose,[i*.39,.13,0],.25,.095,.39);oval(plum,[i*.39,.19,.12],.07)}
   pipe(red,[[-1.32,-.35,0],[0,-.32,0],[1.32,-.35,0]],.21,true);
   for(let i=-2;i<=2;i++){const o=oval(mint,[i*.48,1,.35],.066);animate.push(t=>o.position.y=1.18-((t*.48+i+4+i*.13)%1)*1.55)}
  }
 }else if(id==='kidneys'){
  if(step<2){
   oval(plum,[-.29,0,0],.92,1.34,.68);
   for(const d of [-1,1])oval(rose,[.13,d*.72,0],.69,.59,.59);
   pipe(gold,[[.1,.02,.43],[.84,-.17,.22],[.88,-1.39,.05]],.11);
   if(!step)for(const d of [-1,1])pipe(d===1?red:blue,[[.36,.16*d,.1],[1.36,.26*d,0]],.102);
   if(step)for(let j=-2;j<=2;j++){
    const a=j*.65;
    add(new ConeGeometry(.25,.67,14),'#ffc39c',[-.61*Math.cos(a),.81*Math.sin(a),.65]).rotation.z=-Math.PI/2-a;
    pipe(gold,[[0,0,.73],[-.31*Math.cos(a),.57*Math.sin(a),.73]],.064);
   }
  }else{
   const x=step===2?-.83:0,y=step===2?.76:0,r=step===2?.32:.94;
   oval('#ffcfab',[x,y,0],r*1.25,r*1.25,r,.16);
   pipe(red,seq(100,i=>[x+r*.79*Math.sin(i*.32),y+r*.8*Math.cos(i*.21),r*.57*Math.sin(i*.41)]),r*.091,true);
   if(step===2)pipe(gold,[[-.61,.63,.05],[-.19,.88,0],[.05,.46,0],[-.49,.16,0],[-.4,-1.12,0],[.02,-1.26,0],[.24,.31,0],[.68,.72,0],[1.03,.38,0],[1.07,-1.2,0]],.084,true);
   else for(let i=0;i<7;i++){
    const p=circle(i,7,.92,.56);
    oval(mint,p,.18,.16,.12);
    for(const k of [-.16,0,.16])pipe(mint,[p,circle(i+k,7,.65,.69),circle(i+k+.12,7,.52,.72)],.035);
   }
  }
 }else if(id==='liver'){
  if(!step){
   oval('#ae5355',[-.42,0,0],.98,.93,.72);
   oval('#c36b63',[.44,.18,0],1,.57,.48).rotation.z=.21;
   pipe(blue,[[.24,-1.2,0],[0,-.24,.56],[-.76,.39,.59]],.105);
  }else if(step===1){
   for(const p of [[0,0,0] as P,...seq(6,i=>circle(i,6,.94))]){
    add(new CylinderGeometry(.52,.52,.43,6),rose,p).rotation.x=Math.PI/2;
    oval(plum,[p[0],p[1],.22],.095);
   }
  }else if(step===2){
   add(new CylinderGeometry(1.33,1.33,.33,6),plum,[0,0,0]).rotation.x=Math.PI/2;
   for(let i=0;i<6;i++){
    const p=circle(i+.5,6,1.23,.25);
    oval(blue,p,.16);
    pipe(red,[p,circle(i+.68,6,.72,.28),[0,0,.3]],.087,true);
   }
   oval('#7fbdea',[0,0,.29],.21);
  }else{
   for(const d of [-1,1])for(let j=-2;j<=2;j++){
    oval(rose,[j*.54,d*.35,0],.3,.3,.26);oval(plum,[j*.54,d*.35,.24],.093);
   }
   pipe('#79ce90',[[-1.35,0,0],[0,0,0],[1.35,0,0]],.066,true);
  }
 }else if(id==='ovaries'){
  if(step<=1){
   oval('#d77589',[0,0,0],1.39,.91,.64,step?.43:1);
   for(let i=0;i<8;i++){const [x,y]=circle(i,8,1);oval(step?gold:rose,[x,y*.61,step?.46:.35],.1+.027*i)}
  }else if(step===2){
   ring(24,1.09,.17,rose);oval('#77cce1',[0,0,0],1,1,.58,.43);
   const cell=oval(gold,[-.62,0,.25],.26);
   animate.push(t=>{group.scale.setScalar(.72+.25*Math.sin(t*.85));cell.position.x=-.6-.085*Math.sin(t*.85)});
  }else{
   ring(26,1.14,.13,mint);ring(20,.92,.155,rose);oval(gold,[0,0,0],.8);oval(plum,[.1,.1,.74],.24);
  }
 }else{
  if(!step){
   pipe(rose,[[.6,-.42,0],[.76,.63,0],[0,1.28,0],[-.83,.85,0],[-.73,-.46,0],[-.2,-1.19,0],[.29,-.97,0],[.11,-.43,0]],.22);
   pipe('#eeae91',[[.19,.69,0],[-.41,.57,0],[-.29,-.2,0],[.19,-.47,0]],.136);
  }else if(step===1){
   const membrane=oval(mint,[-1,0,0],.105,.81,.68,.72);
   animate.push(t=>membrane.position.x=-1+.05*Math.sin(t*13));
   pipe(gold,[[-.91,-.36,0],[-.64,.59,0],[-.22,.48,0],[.26,.04,0]],.095);
   for(const d of [-1,1])pipe(gold,[[.24,.04,0],[.81,.33*d,0],[.91,0,0]],.06);
   oval(rose,[1.02,0,0],.09,.48,.39);
  }else if(step===2){
   pipe('#eba896',seq(100,i=>circle(i,39,1.3-i*.012,.005*i)),.175,true);
  }else for(let i=-2;i<=2;i++){
   oval('#69bfb9',[i*.52,-.29,0],.25,.55,.25);oval(plum,[i*.52,-.44,.21],.098);
   for(let k=-1;k<=1;k++){
    const hair=oval(gold,[i*.52+k*.12,.47+k*.05,0],.036,.29+k*.06,.045);
    animate.push(t=>hair.rotation.z=.24*Math.sin(t*4+i*.35));
   }
  }
 }
 return {group,animate,dispose(){ball.dispose();group.children.forEach(m=>(m as Mesh).geometry.dispose());materials.forEach(m=>m.dispose())}};
}
function Model({id,step,playing}:{id:Tour;step:number;playing:boolean}){
 const scene=useMemo(()=>buildTour(id,step),[id,step]);
 const t=useRef(0);
 const invalidate=useThree(s=>s.invalidate);
 useEffect(()=>{invalidate();return ()=>scene.dispose()},[scene,invalidate]);
 useFrame((state,dt)=>{
  if(playing){t.current+=Math.min(dt,.06);if(scene.animate.length)invalidate()}
  for(const f of scene.animate)f(t.current);
  const first=scene.group.children[0] as Mesh;
  first.onAfterRender=()=>{state.gl.domElement.dataset.drawn=id+'-'+step};
 });
 return <primitive object={scene.group}/>;
}
export function TourScene(props:{id:Tour;step:number;playing:boolean}){
 return <Canvas key={props.id} camera={{position:[0,0,5.6],fov:36}} dpr={[1,1.4]} frameloop="demand">
  <hemisphereLight intensity={1.75} color="#fff5ed" groundColor="#6674a4"/>
  <directionalLight position={[3,4,5]} intensity={2.25}/>
  <directionalLight position={[-4,2,-2]} intensity={1.8} color="#9ce6ff"/>
  <Model {...props}/><OrbitControls makeDefault enablePan={false} minDistance={3.4} maxDistance={8}/>
 </Canvas>
}
