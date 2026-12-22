import {mechanisms,type Mechanism} from '../explore/OrganFlow'
function workingId(id:string):id is Tour|Mechanism{return isTour(id)||Object.hasOwn(mechanisms,id)}
import {WorkingScene} from '../explore/WorkingScene'
import {valves,type Valve} from '../explore/HeartCycle'
import type {Link} from '../explore/reportReference'
import type {Tour} from '../explore/organTours'
import {useState} from 'react';
import {STRUCTURES, structureById} from '@kh/catalog';
import {go} from '../state/router';
import {interiorForStructure} from '../lib/anatomyNav';
import {coverage,isTour,tours} from '../explore/organTours';
import {TourScene} from '../explore/TourScene';
import {ChevronRightIcon} from '../components/icons';
import OrganStage from '../components/OrganStage';
import {useBody} from '../lib/bodyChoice';
import {organInfo} from '../anatomy/organs';

export default function Atlas({id,step,link}:{id?:string;step:number;link?:Link}){
 const [advanced,setAdvanced]=useState(false)
 const [search,setSearch]=useState('');
 const [playing,setPlaying]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches);
 const body=useBody(id);
 const selected=id && structureById.get(id);
 if(!id || !selected){
  const found=STRUCTURES.filter(s=>s.nameTr.toLocaleLowerCase('tr').includes(search.trim().toLocaleLowerCase('tr')));
  return <div className="mx-auto max-w-xl p-5">
   <h1 className="mb-4 text-2xl font-semibold">Bir organ seç</h1>
   <input type="search" className="surface mb-5 min-h-12 w-full px-4" placeholder="Organ veya yapı ara" aria-label="Organ veya yapı ara" value={search} onChange={e=>setSearch(e.target.value)}/>
   {([true,false] as const).map(guided=>{
     const list=found.filter(s=>workingId(s.id)===guided);
     return list.length ? <section className="mb-5" key={String(guided)}>
       <h2 className="mb-2 text-sm text-fg-muted">{guided?'Normal işleyiş (hareketli)':'3B organ ve yapılar'}</h2>
       <div className="surface divide-y divide-ink-700">{list.map(s=>
        <button key={s.id} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left" onClick={()=>go({name:'atlas',id:s.id})}>{s.nameTr}<ChevronRightIcon size={16}/></button>)}</div>
     </section>:null;
   })}
   {!found.length&&<p>Bu adla bir yapı bulunamadı.</p>}
   <button className="btn-ghost min-h-12" onClick={()=>go({name:'body'})}>Tüm vücudu 3B aç</button>
  </div>
 }
 if(workingId(id)&&step===0&&!advanced)return <Working id={id} name={selected.nameTr} link={link} advanced={()=>{const def=interiorForStructure(id);if(!isTour(id)&&def)go({name:"interior",id:def.organId});else setAdvanced(true)}}/>;
 const def=interiorForStructure(id);
 const guide=isTour(id)?tours[id]:null;
 const info=guide?.[step];
 const enter=()=>def&&go({name:'interior',id:def.organId});
 const layers=def?coverage(def):[];
 return <div className="mx-auto max-w-lg px-4 py-4">
   <div className="flex items-center justify-between gap-2"><h1 className="text-2xl font-semibold">{selected.nameTr}</h1>
     {guide&&<span className="text-sm text-fg-muted">{step+1} / 4</span>}</div>
   <p className="mb-3 mt-1 text-xs text-fg-muted">{guide?'Eğitim şeması':`3B referans modeli · ${body==='female'?'kadın':'erkek'} vücudu`} · Kişisel görüntü değildir.</p>
   {isTour(id)&&info ? <>
     <div className="relative h-[min(40svh,86vw,380px)] overflow-hidden rounded-3xl" style={{background:'radial-gradient(ellipse at 50% 45%,#203e4d,#07131d)'}}>
       <TourScene id={id} step={step} playing={playing}/>
       <button className="absolute bottom-2 right-2 min-h-11 rounded-2xl bg-black/60 px-4 text-sm text-white" onClick={()=>setPlaying(!playing)}>{playing?'Duraklat':'Oynat'}</button>
     </div>
     <div className="my-4 flex gap-1" aria-hidden>{[0,1,2,3].map(i=><div key={i} className={'h-1 flex-1 rounded '+(i<=step?'bg-accent':'bg-ink-600')}/>)}</div>
     <article aria-live="polite"><h2 className="text-xl font-semibold">{info[0]}</h2><p className="mt-2 min-h-20 leading-relaxed text-fg-muted">{info[1]}</p></article>
     <button className="btn-primary my-3 min-h-14 w-full" onClick={()=>step<3?go({name:'atlas',id,step:step+1}):go({name:'atlas'})}>{['İçine gir','Nasıl çalışır?','Hücreye yaklaş','Başka organ seç'][step]}</button>
   </>:<>
     {link&&<div className="mb-3 rounded-xl bg-ink-800 p-3 text-sm break-words"><span className="text-accent">{link.source}</span><p>{link.line}</p>
      <p className="mt-1 text-xs text-fg-muted">{link.part&&link.where?`${link.where} vurgulandı.`:'Genel bağlantı gösteriliyor.'} Bu veri tek başına organının nasıl çalıştığını göstermez.</p></div>}
     <div className="relative h-[min(48svh,100vw,460px)] overflow-hidden rounded-3xl" style={{background:'radial-gradient(ellipse at 50% 45%,#16303d,#07131d)'}}><OrganStage key={id} structure={id} part={link?.part} body={body}/></div>
     <article className="my-3"><p className="leading-relaxed">{selected.blurb}</p>
      {organInfo(id)&&<p className="mt-2 text-sm leading-relaxed text-fg-muted"><strong className="text-fg">Nerede?</strong> {organInfo(id)!.location}</p>}</article>
     {def&&<button className="btn-primary mb-1 min-h-14 w-full" onClick={enter}>İçine gir</button>}
     <button className="btn-ghost min-h-12 w-full" onClick={()=>go({name:'atlas'})}>Başka organ seç</button>
   </>}
   <details><summary className="min-h-12 py-3 text-sm text-accent">Konum ve ayrıntılı katmanlar</summary>
    <button className="btn-ghost min-h-12" onClick={()=>go({name:'body',structure:id})}>Dış görünümü vücutta aç</button>
    {def&&layers.map((s,i)=><button key={s.step} className="block min-h-14 w-full border-b border-ink-700 py-2 text-left" onClick={()=>go({name:'interior',id:def.organId,stage:i+1})}>{def.stages[i]?.title}<span className="block text-xs text-fg-muted">{s.label}</span></button>)}
   </details>
 </div>
}

function Working({id,name,link,advanced}:{id:Tour|Mechanism;name:string;link?:Link;advanced:()=>void}){
 const body=useBody(id)
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 const [playing,setPlaying]=useState(!reduce)
 const [near,setNear]=useState(!!link)
 const [focus,setFocus]=useState(link?.focus)
 const [title,description]=Object.hasOwn(mechanisms,id)?mechanisms[id as Mechanism]:tours[id as Tour][2]!
 const label=focus?valves[focus]:title
 const explanation=focus?({
  mitral:'Dolumda sol kulakçıktan sol karıncığa açılır. Karıncık kasılırken kapanarak kanın geri kaçmasını sınırlar.',
  tricuspid:'Sağ kulakçık ile sağ karıncık arasındadır. Dolumda açılır, pompalama sırasında kapanır.',
  'aortic-valve':'Sol karıncık kasıldığında kanın aorta geçmesi için açılır. Gevşemede kapanır.',
  'pulmonary-valve':'Sağ karıncık kasıldığında kanı akciğer atardamarına geçirir. Gevşemede kapanır.'
 })[focus]:id==='heart'?'Dolumda giriş kapakları açılır. Karıncıklar kasılınca bu kapaklar kapanır, çıkış kapakları açılır. Mavi akış akciğerlere, turuncu akış vücuda gider.':description
 return <div className="mx-auto max-w-lg px-4 py-3">
  <div className="mb-2 flex items-baseline justify-between gap-2"><h1 className="text-xl font-semibold">{name}</h1><span className="text-xs text-fg-muted">Normal işleyiş · Eğitim</span></div>
  {link&&<div className="mb-3 rounded-xl bg-ink-800 p-3 text-sm break-words"><span className="text-accent">{link.source}</span><p>{link.line}</p>
   <p className="mt-1 text-xs text-fg-muted">{link.focus?'Adı geçen yapının normal hareketi gösteriliyor.':'Genel bağlantı gösteriliyor.'} Bu veri tek başına organının nasıl çalıştığını göstermez.</p></div>}
  <div data-cycle={id} className="relative h-[min(43svh,91vw,420px)] overflow-hidden rounded-3xl" style={{background:'radial-gradient(ellipse at 42% 45%,#37252a,#090f19 76%)'}}>
   {id==="heart"&&<span data-phase className="pointer-events-none absolute left-3 top-3 z-10 rounded-xl bg-black/60 px-3 py-1 text-xs text-white"/>}
   <WorkingScene id={id} focus={focus} playing={playing} near={near} reduce={reduce} body={body}/>
   <button className="absolute bottom-2 left-2 min-h-11 rounded-2xl bg-black/60 px-4 text-sm text-white" onClick={()=>setPlaying(!playing)}>{playing?'Duraklat':'Oynat'}</button>
   <button className="absolute bottom-2 right-2 min-h-11 rounded-2xl bg-black/60 px-4 text-sm text-white" onClick={()=>setNear(!near)}>{near?'Genel görünüm':'Yaklaş'}</button>
  </div>
  <article className="my-3" aria-live="polite"><h2 className="text-lg font-semibold">{label}</h2><p className="mt-1 text-sm leading-relaxed">{explanation}</p></article>
  {id==='heart'&&<details className="mb-1"><summary className="min-h-11 py-3 text-accent">Kapakları incele</summary><div className="grid grid-cols-2 gap-2">{(Object.keys(valves) as Valve[]).map(v=><button key={v} className="surface min-h-12 text-sm" onClick={()=>{setFocus(v);setNear(true)}}>{valves[v]}</button>)}</div></details>}
  <p className="text-xs leading-relaxed text-fg-muted">{id==='heart'?'HuBMAP HRA · CC BY 4.0 · Uyarlanmış referans kesiti. Kapak hareketleri ve akış temsili.':`${body==='female'?'Kadın':'Erkek'} 3B referans modeli (HuBMAP HRA, BodyParts3D, Z-Anatomy). Akış yolları ve hareketler temsilidir. Kişisel görüntü değildir.`}</p>
  <button className="btn-primary mt-4 min-h-12 w-full" onClick={()=>go({name:'atlas'})}>Başka organ seç</button>
  <button className="btn-ghost mt-1 min-h-12 w-full" onClick={advanced}>{isTour(id)?'Ayrıntılı eğitim turu':'İçine gir'}</button>
 </div>
}
