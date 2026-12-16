import {it,expect} from 'vitest'
import {reference} from '../explore/reportReference'
import {cycle} from '../explore/HeartCycle'
it('dolum ve ejeksiyon kapakları aynı anda açılmaz',()=>{
 for(let i=0;i<=100;i++){
  const {fill,eject}=cycle(i/100)
  expect(fill*eject).toBe(0)
 }
 expect(cycle(.2).eject).toBe(1)
 expect(cycle(.7).fill).toBe(1)
})
it('yalnız tek ve açık kapak ifadesi yapısal odak verir',()=>{
 expect(reference('Mitral kapakta hafif yetersizlik.')?.focus).toBe('mitral')
 expect(reference('Aort kapağı normal.')?.focus).toBe('aortic-valve')
 for(const text of ['Kalp normal.','Mitral kapak değerlendirilemedi.','Mitral kapak ve triküspit kapak normal.','Mitral kapak şüpheli.','Aort çapı 32 mm','Ferritin 8,2 ng/mL'])expect(reference(text)?.focus).toBeUndefined()
})

it('başlık yerine bulgu cümlesini açar',()=>{
 expect(reference('EKOKARDİYOGRAFİ RAPORU\nKalp boyutları normal.')?.line).toBe('Kalp boyutları normal.')
})
