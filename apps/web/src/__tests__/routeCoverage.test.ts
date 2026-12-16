import {Mesh} from 'three';
import {it,expect} from 'vitest';
import {STRUCTURES} from '@kh/catalog';
import {INTERIORS} from '@kh/analysis';
import {interiorForStructure} from '../lib/anatomyNav';
import {coverage,tours,isTour} from '../explore/organTours';
import {buildTour} from '../explore/TourScene';
import {levelView} from '../explore/interiorNav';

it('atlas seçimi, yönlendirmeler ve özgül sahnesi olmayan basamaklar',()=>{
 const report=STRUCTURES.map(s=>{
  const def=interiorForStructure(s.id);
  expect(def,s.id).toBeDefined();
  return [s.id,def!.organId,isTour(s.id)?'tur':def!.interiorScene.kind];
 });
 console.log('Atlas → iç yapı → giriş',JSON.stringify(report));
 const missing:string[]=[],generic:string[]=[],counts:Record<string,number>={};
 for(const def of INTERIORS){
  const steps=coverage(def);
  expect(steps.length).toBeGreaterThan(0);
  expect(steps).toHaveLength(def.stages.length);
  for(const [i,step] of steps.entries()){
   const view=levelView(def,i);
   expect(view.stage.id).toBe(step.step);
   if(view.scene.kind==='inside')expect(view.scene.id).toBe(step.geometry);
   if(view.scene.kind==='wall')expect(def.wallLayers?.length).toBeGreaterThan(0);
   if(def.type==='solid'&&view.scene.kind==='interior')expect(step.geometry).not.toBe('lumen');
   counts[step.label]=(counts[step.label]??0)+1;
   if(step.label.includes('henüz yok'))missing.push(def.organId+'/'+step.step);
   if(step.label.includes('Şematik doku'))generic.push(def.organId+'/'+step.step);
  }
 }
 console.log('Sahne türleri',JSON.stringify(counts));
 console.log('Özgül katman eksik',missing.join(', '));
 console.log('Paylaşılan doku atlası',generic.join(', '));
});
it('rehberli turlarda dört farklı geometri ve çalışan süreç',()=>{
 const distinct=new Set<string>();
 for(const id of Object.keys(tours)){
  if(!isTour(id))throw Error(id);
  for(let step=0;step<4;step++){
   const {group,animate,dispose}=buildTour(id,step);
   expect(group.children.length).toBeGreaterThan(1);
   const geometry=JSON.stringify(group.children.map(m=>[m.position,m.scale,m.rotation,m instanceof Mesh ? [m.geometry.type, ...m.geometry.attributes.position.array.slice(0,12)] : '']));
   expect(distinct.has(geometry),id+'/'+step).toBe(false);
   distinct.add(geometry);
   if(step===2){
    const initial=JSON.stringify(group.children.map(c=>c.position))+group.scale.x;
    animate.forEach(f=>f(.7));
    expect(JSON.stringify(group.children.map(c=>c.position))+group.scale.x).not.toBe(initial);
   }
   dispose();
  }
 }
 expect(distinct.size).toBe(56);
});

import {microModel} from '../explore/inside/MicroModel';
it('yakın planlar gerçekten nesne üretir ve her bağlı adım kendi sahnesine geçer',()=>{
 const seen=new Set<string>();
 const paths=[];
 for(const d of INTERIORS)for(let i=0;i<d.stages.length;i++){
  const v=levelView(d,i);
  if(!v.micro)continue;
  const m=microModel(v.micro);
  expect(v.sceneKey).toContain(':micro:'+v.micro);
  expect(m.group.children.length).toBeGreaterThan(1);
  m.updates.forEach(f=>f(.42));
  m.dispose();
  seen.add(v.micro);
  paths.push([d.organId,i+1,v.micro]);
 }
 console.log('Mikro yollar',JSON.stringify(paths));
 expect(paths.length).toBe(20);
 expect(seen.size).toBe(19);
});
