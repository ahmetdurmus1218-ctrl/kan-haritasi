import {useReports} from '../lib/useReports';
import {hrefFor} from '../state/router';
import {UploadIcon, ListIcon, BodyIcon, ChevronRightIcon, LockIcon} from '../components/icons';
export function Start() {
  const {reports} = useReports();
  return <div className="mx-auto max-w-lg px-5 pt-10" data-testid="home">
    <h1 className="text-3xl font-semibold tracking-tight">Vücudum nasıl?</h1>
    <p className="mt-3 mb-7 text-base leading-relaxed text-fg-muted">Raporunu ekle, hangi değerlerin aralık dışında olduğunu gör.</p>
    <a className="btn-primary flex min-h-16 w-full items-center justify-center gap-3 text-lg" href={hrefFor({name:'add'})}><UploadIcon size={23}/>Tahlil yükle</a>
    {!!reports?.length && <a className="btn-ghost mt-3 flex min-h-14 w-full items-center justify-center text-lg" href={hrefFor({name:'story'})} data-testid="open-story">Son sonuçlarımı anlat</a>}
    <div className="surface mt-5 divide-y divide-ink-700 px-4">
      <a className="flex min-h-20 items-center gap-3" href={hrefFor({name:'results'})}><ListIcon size={22}/><span className="flex-1 font-semibold">Sonuçlarım</span><ChevronRightIcon size={18}/></a>
      <a className="flex min-h-20 items-center gap-3" href={hrefFor({name:'atlas'})}><BodyIcon size={22}/><span className="flex-1 font-semibold">Vücudu keşfet</span><ChevronRightIcon size={18}/></a>
    </div>
    <p className="mt-6 flex items-center gap-2 text-sm text-fg-muted"><LockIcon size={16}/>Kasan bu cihazda şifreli kalır.</p>
  </div>;
}
