import {CatmullRomCurve3,Group,Mesh,MeshStandardMaterial,SphereGeometry,TubeGeometry,Vector3,type BufferGeometry} from 'three';
import type {Micro} from '../microRoutes';

type Point=[number,number,number];
const pink='#ed9a91',red='#bd475f',violet='#794878',cyan='#6fdac7',yellow='#ffdb83',ivory='#ffe6c1';
export function microModel(kind:Micro){
 const group=new Group(),sphere=new SphereGeometry(1,16,12);
 const materials=new Map<string,MeshStandardMaterial>();
 const updates:((t:number)=>void)[]=[];
 function part(geo:BufferGeometry,c:string,p:Point){
  if(!materials.has(c)) materials.set(c,new MeshStandardMaterial({color:c,roughness:.46}));
  const m=new Mesh(geo,materials.get(c)!);m.position.set(...p);group.add(m);return m;
 }
 function egg(p:Point,c:string,x:number,y=x,z=x){const m=part(sphere,c,p);m.scale.set(x,y,z);return m}
 function line(c:string,r:number,...points:Point[]){
  const curve=new CatmullRomCurve3(points.map(p=>new Vector3(...p)));
  return part(new TubeGeometry(curve,Math.max(12,points.length*3),r,7,false),c,[0,0,0]);
 }
 function ring(n:number,r:number,c:string,size:number){
  for(let i=0;i<n;i++){
   const a=2*Math.PI*i/n,x=r*Math.cos(a),y=r*Math.sin(a);
   egg([x,y,0],c,size);egg([x,y,.89*size],violet,size*.31);
  }
 }
 switch(kind){
  case 'odontoblast':
   for(let i=-3;i<=3;i++){
    const x=i*.38;
    egg([x,-.5,0],pink,.18,.52,.19);egg([x,-.73,.14],violet,.087,.145,.06);
    line(ivory,.118,[x,0,0],[x+.06,.45,0],[x+.21,1.24,0]);
    line(yellow,.041,[x,-.18,.13],[x+.06,.45,.13],[x+.21,1.24,.13]);
   }
   break;
  case 'leukocyte':{
   for(let i=-2;i<=2;i++)if(i)egg([i*.58,0,0],pink,.35,.11,.36);
   const wbc=new Group();group.add(wbc);
   wbc.add(egg([0,0,0],'#dad3ff',.31));
   for(let i=-1;i<=1;i++)wbc.add(egg([i*.122,i===0?.06:-.04,.26],violet,.09));
   updates.push(t=>{wbc.position.y=.89-1.78*((t*.21)%1);wbc.scale.x=.65+.35*Math.abs(wbc.position.y)});
   break;
  }
  case 'nasal':case 'ependymal':case 'crista':case 'hair':{
   const vestibular=kind==='crista'||kind==='hair',n=kind==='hair'?1:5;
   for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*.48,y=kind==='crista'?.32-.26*x*x:0;
    const h=kind==='nasal'?.65:kind==='hair'?.84:.39;
    egg([x,y-h/2,0],vestibular?cyan:pink,n===1?.52:.25,h,.27);
    egg([x,y-.76*h,.23],violet,.12,.155,.07);
    for(let k=-2;k<=2;k++){
     const length=vestibular?.31+k*.065:.245;
     const hair=egg([x+k*(n===1?.17:.081),y+h/2+length,0],ivory,.03,length+.025,.029);
     updates.push(t=>{hair.rotation.z=.3*Math.sin(3*t+i*.81);hair.position.x=x+k*(n===1?.17:.081)-length*Math.sin(hair.rotation.z)});
    }
   }
   if(kind==='ependymal')for(let i=0;i<6;i++){
    const drop=egg([0,.95,0],cyan,.052);
    updates.push(t=>drop.position.x=(t*.41+i*.5)%3-1.5);
   }
   if(kind==='nasal')line(cyan,.08,[-1.29,.98,0],[0,1.02,0],[1.29,.97,0]);
   break;
  }
  case 'dura':case 'arachnoid':case 'pia':{
   const wave=(x:number)=>.25*Math.cos(x*5)-.55;
   const points=Array.from({length:27},(_,i)=>{const x=(i-13)/10;return [x,wave(x),0] as Point});
   line(pink,.26,...points);
   line(kind==='pia'?yellow:ivory,.045,...points.map(([x,y]):Point=>[x,y+.18,.19]));
   for(let i=-5;i<=5;i++){
    const x=i*.22;
    line(kind==='arachnoid'?yellow:cyan,.019,[x,.48,.05],[x+.15,.03,.05],[x,wave(x)+.22,.08]);
   }
   line(cyan,.043,[-1.34,.48,0],[1.34,.48,0]);
   for(let i=0;i<4;i++)line(kind==='dura'?yellow:ivory,.059,[-1.34,.68+i*.115,0],[0,.73+i*.115,.04],[1.34,.68+i*.115,0]);
   break;
  }
  case 'chief':case 'follicle':case 'gland':
   ring(15,.93,kind==='chief'?pink:cyan,.212);
   if(kind==='follicle'){ring(12,.57,pink,.17);egg([0,0,0],yellow,.33)}
   if(kind==='chief'){ring(8,.49,ivory,.19);line(red,.12,[0,-1.24,.27],[.12,.07,.36],[0,1.24,.27])}
   if(kind==='gland')for(let i=0;i<8;i++){
    const a=i*Math.PI/4,b=egg([0,0,0],yellow,.069);
    updates.push(t=>b.position.set(Math.cos(a)*(.74-(t*.26+i*.27)%.72),Math.sin(a)*(.74-(t*.26+i*.27)%.72),0));
   }
   break;
  case 'tendon':case 'ligament':case 'smooth':case 'stroma':
   for(let i=-3;i<=3;i++){
    const y=i*.31,slant=kind==='ligament'?.21*Math.sin(i*2):0;
    if(kind==='tendon'||kind==='ligament')line(ivory,.078,[-1.36,y-slant,0],[0,y+.043,0],[1.36,y+slant,0]);
    const x=Math.cos(i*2)*.44;
    const cell=egg([x,y+.14,.15],kind==='smooth'?red:pink,kind==='smooth'?.96:.58,.105,.145);
    cell.rotation.z=kind==='stroma'?i*1.26:slant;
    egg([x,y+.14,.27],violet,.15,.056,.041).rotation.z=cell.rotation.z;
    if(kind==='smooth')updates.push(t=>cell.scale.x=.9+.13*Math.sin(t*2));
   }
   break;
  case 'middle':
   for(let i=-5;i<=5;i++){egg([i*.24,-.28,0],pink,.16,.24,.26);egg([i*.24,-.32,.21],violet,.066)}
   line(ivory,.17,[-1.32,-.61,0],[1.32,-.61,0]);
   line(ivory,.095,[0,.03,0],[-.38,.72,0],[.19,.74,0],[.67,.24,0]);
   break;
  case 'fat':case 'sebum':
   egg([0,0,0],pink,1.13,1.12,.47);
   if(kind==='fat'){egg([-.067,0,.25],yellow,.95,.97,.53);egg([.94,0,.29],violet,.11,.28,.086)}
   else {egg([0,0,.48],violet,.27);for(let i=0;i<15;i++){const a=i*2.4,r=.4+i*.041;egg([r*Math.sin(a),r*Math.cos(a),.44],yellow,.13+(i%3)*.035)}}
   break;
 }
 return {group,updates,dispose(){sphere.dispose();group.children.forEach(m=>{if(m instanceof Mesh)m.geometry.dispose()});materials.forEach(m=>m.dispose())}};
}
