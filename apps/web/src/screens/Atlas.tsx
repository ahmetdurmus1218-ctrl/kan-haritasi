import {useState} from 'react';
import {STRUCTURES, structureById} from '@kh/catalog';
import {go} from '../state/router';
import {interiorForStructure} from '../lib/anatomyNav';
import {coverage,isTour,tours} from '../explore/organTours';
import {TourScene} from '../explore/TourScene';
import {ChevronRightIcon} from '../components/icons';

export default function Atlas({id,step}:{id?:string;step:number}){
 const [search,setSearch]=useState('');
 const [playing,setPlaying]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches);
 const selected=id && structureById.get(id);
 if(!id || !selected){
  const found=STRUCTURES.filter(s=>s.nameTr.toLocaleLowerCase('tr').includes(search.trim().toLocaleLowerCase('tr')));
  return <div className="mx-auto max-w-xl p-5">
   <h1 className="mb-4 text-2xl font-semibold">Bir organ seç</h1>
   <input type="search" className="surface mb-5 min-h-12 w-full px-4" placeholder="Organ veya yapı ara" aria-label="Organ veya yapı ara" value={search} onChange={e=>setSearch(e.target.value)}/>
   {([true,false] as const).map(guided=>{
     const list=found.filter(s=>isTour(s.id)===guided);
     return list.length ? <section className="mb-5" key={String(guided)}>
       <h2 className="mb-2 text-sm text-fg-muted">{guided?'Adım adım 3B turlar':'Diğer organ ve yapılar'}</h2>
       <div className="surface divide-y divide-ink-700">{list.map(s=>
        <button key={s.id} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left" onClick={()=>go({name:'atlas',id:s.id})}>{s.nameTr}<ChevronRightIcon size={16}/></button>)}</div>
     </section>:null;
   })}
   {!found.length&&<p>Bu adla bir yapı bulunamadı.</p>}
   <button className="btn-ghost min-h-12" onClick={()=>go({name:'body'})}>Tüm vücudu 3B aç</button>
  </div>
 }
 const def=interiorForStructure(id);
 const guide=isTour(id)?tours[id]:null;
 const info=guide?.[step];
 const enter=()=>def&&go({name:'interior',id:def.organId});
 const layers=def?coverage(def):[];
 return <div className="mx-auto max-w-lg px-4 py-4">
   <div className="flex items-center justify-between gap-2"><h1 className="text-2xl font-semibold">{selected.nameTr}</h1>
     {guide&&<span className="text-sm text-fg-muted">{step+1} / 4</span>}</div>
   <p className="mb-3 mt-1 text-xs text-fg-muted">Eğitim şeması · Kişisel görüntü değildir.</p>
   {isTour(id)&&info ? <>
     <div className="relative h-[min(40svh,86vw,380px)] overflow-hidden rounded-3xl" style={{background:'radial-gradient(ellipse at 50% 45%,#203e4d,#07131d)'}}>
       <TourScene id={id} step={step} playing={playing}/>
       <button className="absolute bottom-2 right-2 min-h-11 rounded-2xl bg-black/60 px-4 text-sm text-white" onClick={()=>setPlaying(!playing)}>{playing?'Duraklat':'Oynat'}</button>
     </div>
     <div className="my-4 flex gap-1" aria-hidden>{[0,1,2,3].map(i=><div key={i} className={'h-1 flex-1 rounded '+(i<=step?'bg-accent':'bg-ink-600')}/>)}</div>
     <article aria-live="polite"><h2 className="text-xl font-semibold">{info[0]}</h2><p className="mt-2 min-h-20 leading-relaxed text-fg-muted">{info[1]}</p></article>
     <button className="btn-primary my-3 min-h-14 w-full" onClick={()=>step<3?go({name:'atlas',id,step:step+1}):go({name:'atlas'})}>{['İçine gir','Nasıl çalışır?','Hücreye yaklaş','Başka organ seç'][step]}</button>
   </>:<article className="surface my-5 p-5">
     <h2 className="text-lg font-semibold">{def?.name ?? selected.nameTr}</h2>
     <p className="mt-3 leading-relaxed">{def?.summary ?? 'Bu iç katman henüz yok.'}</p>
     {def&&<button className="btn-primary mt-5 min-h-14 w-full" onClick={enter}>İçine gir</button>}
   </article>}
   <details><summary className="min-h-12 py-3 text-sm text-accent">Konum ve ayrıntılı katmanlar</summary>
    <button className="btn-ghost min-h-12" onClick={()=>go({name:'body',structure:id})}>Dış görünümü vücutta aç</button>
    {def&&layers.map((s,i)=><button key={s.step} className="block min-h-14 w-full border-b border-ink-700 py-2 text-left" onClick={()=>go({name:'interior',id:def.organId,stage:i+1})}>{def.stages[i]?.title}<span className="block text-xs text-fg-muted">{s.label}</span></button>)}
   </details>
 </div>
}
