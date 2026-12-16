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
 }else if(id==='stomach'){
  if(step<3){
   pipe(rose,[[-.43,1.5,0],[-.43,.9,0],[-.18,.48,0]],.18);
   oval(rose,[.24,.15,0],.88,1.23,.67,step?.25:1).rotation.z=-.42;
   pipe(rose,[[.2,-.62,0],[-.41,-.86,0],[-1,-.67,0],[-1.36,-.95,0]],.23);
   if(step){
    for(let i=-3;i<=3;i++)pipe('#ec9b87',seq(19,j=>[.45-j*.037+i*.16+.065*Math.sin(j+i),.87-j*.091+.025*i,-.26]),.062);
    oval(gold,[-1,-.67,.23],.14,.23,.06);
    if(step===2){
     pipe(gold,[[.56,.62,.3],[.34,-.25,.33],[-.73,-.78,.32],[-.15,-.22,.3],[.14,.48,.3]],.098,true);
     const wave=oval(plum,[.3,.5,.4],.65,.07,.08);
     animate.push(t=>{const u=t%2/2;wave.position.set(.4-.9*u,.68-1.43*u,.48);wave.scale.x=.65-.3*u});
    }
   }
  }else for(let i=-1;i<=1;i++){
   const x=i*.94;
   pipe(rose,[[x-.46,1,0],[x-.2,.92,0],[x-.18,.14,0],[x-.31,-.79,0],[x,-1.18,0],[x+.31,-.79,0],[x+.18,.14,0],[x+.2,.92,0],[x+.46,1,0]],.143);
   for(let j=0;j<5;j++)oval(red,[x+(j%2?1:-1)*.22,.4-j*.29,.1],.15,.18,.12);
   oval(mint,[x,.05,0],.065,.87,.06);
  }
 }else if(id==='small-intestine'){
  if(!step)pipe(gold,[[-.92,1.3,-.12],[-.76,.91,-.11],[-.36,.96,0],[0,1.3,0]],.19);
  if(!step)pipe(rose,seq(71,i=>[1.15*Math.sin(i*.26),1.3-i*.038,.22*Math.cos(i*.34)]),.188);
  if(step===1)for(let j=-2;j<=2;j++){
   const fold=seq(17,i=>[(i-8)*.156,-.45+.3*Math.cos(i*.39)+.16*j,j*.42]);
   pipe(rose,fold,.19);
   fold.forEach(([x,y,z],i)=>oval(gold,[x,y+.24,z],.076,.23+.04*Math.sin(i),.077));
  }
  if(step===2){
   oval(rose,[0,0,0],.64,1.42,.54,.28);
   pipe(red,[[-.36,-1.35,0],[-.39,.56,0],[0,1.1,0],[.39,.56,0],[.36,-1.35,0]],.093,true);
   pipe(mint,[[0,.62,.13],[0,0,.13],[0,-1.38,.13]],.121,true);
   for(let i=0;i<15;i++)oval('#ffc6a3',circle(i,28,.65),.076).position.y*=2.1;
  }
  if(step===3)for(let i=-2;i<=2;i++){
   const x=i*.53;
   oval(rose,[x,-.23,0],.29,.87,.4);oval(plum,[x,-.63,.33],.13,.22,.1);
   for(let j=-3;j<=3;j++)oval(gold,[x+j*.072,.78,.03],.037,.32,.09);
  }
 }else if(id==='gallbladder'){
  if(step<3){
   const sac=oval('#94bc54',[-.57,-.13,0],.58,1.07,.58,step?.35:1);sac.rotation.z=-.35;
   const neck:P[]=[[-.46,.41,0],[-.11,.95,0],[.16,.76,0],[.54,.47,0]];
   pipe('#91c568',neck,.123,step===2);
   pipe('#6aab72',[[.23,1.34,0],[.54,1.07,0],[.54,.47,0],[.62,-.58,0],[1.01,-.96,0]],.13,step===2);
   if(step===1)for(let i=-2;i<=2;i++)for(const d of [-1,1])
    pipe('#e0d876',seq(13,j=>[-.56+.15*i+.045*(j-6)+d*.079*Math.sin(j),j*.124-.88,.13]),.028);
   if(step===2){
    pipe(rose,[[1.42,-.24,-.2],[1.32,-1.13,-.23],[.38,-1.28,-.24]],.19);
    animate.push(t=>{sac.scale.x=.5+.13*Math.sin(2*t);sac.position.y=-.14+.1*Math.cos(2*t)});
   }
  }else{
   for(let i=-3;i<=3;i++){
    oval('#b7cf77',[i*.39,0,0],.21,.71,.32);oval(plum,[i*.39,-.33,.28],.11);
    oval(blue,[i*.39,.96,.2],.077);
   }
   pipe(blue,[[-1.33,-.95,0],[0,-.88,0],[1.33,-.95,0]],.16);
   for(const x of [-.78,.78])pipe(mint,[[x,.92,.36],[x,.12,.4],[x,-.88,.34]],.058,true);
  }
 }else if(id==='urinary-tract'){
  if(step<3){
   for(const d of [-1,1])pipe(rose,[[d*1.22,1.38,-.18],[d*.98,.52,-.29],[d*.46,-.24,0]],.1);
   const sac=oval('#dc7680',[0,.13,0],1.12,1,.78,step?.28:1);
   pipe(rose,[[0,-.58,0],[0,-.88,0],[0,-1.48,0]],.14,step===2);
   if(step===1){
    pipe(gold,[[-.46,-.24,0],[.46,-.24,0],[0,-.71,.01],[-.46,-.24,0]],.038);
    for(const x of [-.46,.46,0])oval(plum,[x,x?-.24:-.71,.08],.11,.07,.05);
    for(let i=0;i<5;i++)pipe(rose,seq(21,j=>[(j-10)*.081,.07+.16*i+.065*Math.cos(j),-.16]),.037);
   }
   if(step===2){
    const urine=oval(gold,[0,0,0],.89,.79,.57,.61);
    animate.push(t=>{const r=1-(t%3)*.18;urine.scale.set(.89*r,.79*r,.57*r);urine.position.y=r-.99;sac.scale.x=.42+.7*r});
   }
  }else{
   for(let j=0;j<2;j++)for(let i=-4;i<=4;i++)oval(j?rose:plum,[i*.31,j*.37-.65,0],.17,.22,.26);
   for(let i=-1;i<=1;i++){
    const cap=oval('#ffc0a8',[i*.91,.22,0],.47,.41,.4);
    oval(plum,[i*.91,.14,.34],.13,.08,.06);
    animate.push(t=>cap.scale.y=.33+.12*Math.sin(t));
   }
  }
 }else if(id==='spleen'){
  if(step<2){
   oval(plum,[-.19,.06,0],.9,1.33,.56,step?.52:1).rotation.z=-.41;
   for(const d of [-1,1])pipe(d<0?blue:red,[[1.41,.25*d,0],[.68,.2*d,0],[.16,.51*d,.2],[-.51,.66*d,.16]],.103);
   if(step)for(let i=0;i<11;i++){
    const p:P=[.46*Math.cos(i*2.4)-.45+i*.052,.92-i*.18,.41];
    oval('#ffe4bb',p,.18);oval(red,[p[0]+.04,p[1],.57],.056);
   }
  }else if(step===2){
   for(let i=-3;i<=3;i++)for(const d of [-1,1])oval('#b57593',[i*.416,d*.51,0],.15,.31,.43);
   for(let i=0;i<7;i++){
    const cell=oval(red,[0,0,0],.19,.132,.16);
    animate.push(t=>{const y=(t*.84+i*.47)%2.7-1.35;cell.position.set((i%6-2.5)*.416,y,.1);cell.scale.x=Math.abs(y)<.76?.056:.186});
   }
  }else{
   oval('#bd83bc',[-.35,0,0],.91,1,.6);oval(plum,[-.65,.1,.53],.32,.41,.17);
   for(const d of [-1,1])pipe('#c591ce',[[0,d*.61,0],[.47,d*.66,0],[1,d*.28,.12]],.17);
   const cell=oval(red,[.78,0,0],.33,.23,.3);
   animate.push(t=>cell.position.x=.83-.45*(1-Math.cos(t)));
  }
 }else if(id==='thyroid'){
  if(!step){
   for(let i=-4;i<=4;i++)oval('#d8bca8',[0,i*.31,-.3],.47,.18,.46);
   oval(rose,[0,-.18,.29],.8,.33,.2);
   for(const d of [-1,1])oval(red,[d*.78,.08,.13],.47,1.06,.46).rotation.z=-d*.24;
  }else if(step<3){
   const follicle=(x:number,y:number,r:number)=>{
    oval(gold,[x,y,0],r*.82,r*.82,r*.61,.8);
    for(let i=0;i<18;i++){
     const [u,v]=circle(i,18,r);
     oval(rose,[x+u,y+v,0],r*.19,r*.22,r*.21);
    }
   };
   if(step===1){follicle(0,0,.44);for(let i=0;i<6;i++){const [x,y]=circle(i,6,.99);follicle(x,y,.38)}}
   else{
    follicle(0,.31,.83);
    pipe(red,[[-1.32,-.72,0],[0,-1.03,0],[1.32,-.72,0]],.14);
    for(const x of [-.37,0,.37])pipe(mint,[[x,-.54,.2],[x,-.86,.2],[x+.14,-1,.07]],.057,true);
   }
  }else{
   oval(rose,[0,0,0],.81,1,.69);oval(plum,[.16,-.33,.54],.32,.27,.18);
   oval(gold,[0,1.12,0],1.2,.24,.57,.68);
   for(let i=-2;i<=2;i++)oval(gold,[i*.23,.73-.074*i*i,.55],.089);
   pipe(red,[[-1.21,-1.11,0],[0,-1.23,0],[1.21,-1.11,0]],.14);
  }
 }else if(id==='eyes'){
  if(!step){
   oval('#ede8df',[0,0,0],1.17);oval('#349592',[0,0,1],.62,.62,.19);
   oval('#151a2a',[0,0,1.17],.29,.29,.052);oval('#ffffff',[-.21,.21,1.19],.073);
   pipe(gold,[[0,0,-.92],[.89,-.27,-1.22],[1.41,-.54,-1.24]],.18);
  }else if(step<3){
   oval('#accddd',[.12,0,0],1.19,1.18,1,.19);
   oval(mint,[-.65,0,0],.17,.56,.54,.6);
   oval('#94dbf7',[-.96,0,0],.22,.71,.63,.27);
   pipe(rose,seq(31,i=>[.12+1.12*Math.cos((i-15)*.089),1.12*Math.sin((i-15)*.089),0]),.08);
   for(const d of [-1,1])oval('#347b77',[-.84,.55*d,.12],.05,.21,.27);
   if(step===2)for(let i=-1;i<=1;i++)pipe(gold,[[-1.52,i*.34,.11],[-1.12,i*.34,.11],[-.65,i*.26,.11],[1.22,0,.11]],.043,true);
  }else for(let i=-3;i<=3;i++){
   const x=i*.4;
   if(i%2)oval(mint,[x,.62,0],.116,.64,.13);
   else add(new ConeGeometry(i===0?.19:.17,1.07,14),[red,gold,blue][i/2+1]!,[x,.6,0]);
   oval(rose,[x,-.31,0],.18,.38,.22);
   pipe(gold,[[x,-.57,0],[x,-.89,0],[x+.09,-1.15,0]],.055);
  }
 }else if(id==='brain'){
  if(!step){
   for(const d of [-1,1]){
    oval(rose,[d*.65,.24,0],.69,1.02,.87);
    for(let i=-2;i<=2;i++)pipe('#f5a195',seq(27,j=>[d*(.65+i*.215+.075*Math.sin(.63*j+i)),.24+.82*Math.cos(j*.115),.76*Math.sin(j*.115)-.036*i*i]),.123);
   }
   oval(plum,[0,-.71,-.49],.94,.45,.36);pipe(gold,[[0,-.53,0],[0,-.91,0],[.11,-1.39,0]],.21);
  }else if(step===1){
   oval(rose,[0,.33,0],1.4,.94,.44);
   oval('#ffd8b1',[0,.28,.25],1.17,.74,.19);
   for(const [r,c] of [[.69,'#fff3ce'],[.45,blue]] as const)
    pipe(c,seq(25,i=>[r*Math.cos(i*.157-.24),.11+r*.78*Math.sin(i*.157-.24),.47]),.105);
   pipe(gold,[[.22,-.15,.34],[.41,-.64,.3],[.31,-1.33,.21]],.196);
   for(let i=0;i<5;i++)oval(plum,[.91,-.47-i*.117,0],.46-i*.034,.132,.33);
  }else if(step===2){
   for(const d of [-1,1])oval(rose,[d*.9,0,0],.62,1.12,.64,.37);
   for(let i=-2;i<=2;i++)pipe('#f6dab8',[[-1.16,i*.35,.21],[-.48,.33+i*.26,.3],[0,.43+i*.23,.31],[.48,.33+i*.26,.3],[1.16,i*.35,.21]],.077,true);
  }else{
   oval('#b895d7',[-.68,0,0],.39,.4,.33);oval(plum,[-.73,0,.29],.15);
   for(let i=0;i<7;i++){
    const a=1+i*.7,x=Math.cos(a),y=Math.sin(a);
    for(const d of [-1,1])pipe('#bb91cc',[[-.68,0,0],[-.68+.56*x,.66*y,.09],[-.68+.81*x+.13*d*y,.95*y-.13*d*x,.07]],.047);
   }
   pipe(gold,[[-.4,0,0],[.47,.08,0],[1.12,0,0]],.078,true);
   for(let i=0;i<4;i++)oval(mint,[-.14+.33*i,.048,0],.14,.13,.12,.6);
   for(let i=-1;i<=1;i++)pipe(gold,[[1.08,0,0],[1.23,.14*i,0],[1.4,.41*i,0]],.041);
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
 useEffect(()=>{if(playing)invalidate()},[playing,invalidate]);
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
