import type {Valve} from './HeartCycle'
import {go} from '../state/router'

export type Link={id:string;line:string;focus?:Valve;source:string}
const rules:[Valve,RegExp][]=[
 ['mitral',/\bmitral (?:kapak|kapağ|yetmez|darlı|yetersiz)/],
 ['tricuspid',/\btriküspit (?:kapak|kapağ|yetmez|darlı|yetersiz)/],
 ['aortic-valve',/\baort (?:kapak|kapağ)/],
 ['pulmonary-valve',/\bpulmoner (?:kapak|kapağ)/]]
export function reference(raw:string):Link|undefined{
 const lines=raw.split(/\n+|(?<=[.!?])\s+/).map(s=>s.trim()).filter(Boolean)
 const hits=lines.filter(line=>!/(?:raporu|rapor|tetkiki|incelemesi)\s*:?$/iu.test(line)).map(line=>{
  const text=line.toLocaleLowerCase('tr-TR').replace(/\s+/g,' ')
  const matches=rules.filter(([,re])=>re.test(text))
  const ambiguous=/şüphe|olabilir|değerlendirileme|izlenemedi|olası|belirsiz|kuşku|yorumlanam|olasılı|sınırlı inceleme|yetersiz görüntü|izlenemem|net değil|ekarte|öykü|endikasyon|\?/.test(text)
  const focus=matches.length===1&&!ambiguous?matches[0]?.[0]:undefined
  const id=matches.length||/\bkalp|kardiyak|ventrikül ejeksiyon/.test(text)?'heart':
    /karaciğer/.test(text)?'liver':/böbrek/.test(text)?'kidneys':/akciğer/.test(text)?'lungs':undefined
  if(!id||line.length>260)return
  return {id,line,focus,source:'Rapor cümlesi'}
 }).filter(x=>!!x)
 const specific=hits.filter(h=>h.focus)
 if(specific.length>1)return {...specific[0]!,focus:undefined}
 return specific[0]??hits[0]
}
// Only the unlocked React tree receives the quote. Never put it in URL or history.
export function openReference(link:Link){
 window.dispatchEvent(new CustomEvent('kh-reference',{detail:link}))
 go({name:'atlas',id:link.id})
}
