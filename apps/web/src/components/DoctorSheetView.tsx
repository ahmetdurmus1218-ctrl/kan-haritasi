/** "Doktor için tek sayfa": ekranda kâğıt görünümü, resim olarak kaydetme ve metin paylaşma. */
import { useState } from 'react';
import { type DoctorSheetData, SHEET_FOOT, doctorSheetText, drawDoctorSheet } from '../lib/doctorSheet';
import { shareOrCopy } from '../lib/share';
import { platform } from '../platform';
import { type Route, go } from '../state/router';
import { ChevronLeftIcon, SpinnerIcon } from './icons';

export function DoctorSheetView({ sheet, back, shareTitle }: { sheet: DoctorSheetData; back: Route; shareTitle: string }) {
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setNote(null);
    try {
      const bytes = await drawDoctorSheet(sheet);
      setNote((await platform.files.save('doktor-sayfasi.png', bytes, 'image/png')) ? 'Sayfa kaydedildi. Doktoruna telefonundan gösterebilir ya da yazdırabilirsin.' : 'Kaydetme iptal edildi.');
    } catch {
      setNote('Sayfa kaydedilemedi. Metin olarak paylaşmayı deneyebilirsin.');
    }
    setBusy(false);
  };
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="doctor-sheet">
      <header className="flex shrink-0 items-center gap-2 px-3 pt-2">
        <button type="button" className="icon-btn h-11 w-11" aria-label="Geri" onClick={() => go(back)}>
          <ChevronLeftIcon size={20} />
        </button>
        <h1 className="text-[16px] font-semibold">Doktor için tek sayfa</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <article className="mx-auto max-w-2xl rounded-2xl bg-[#fbfaf7] p-5 text-[15px] leading-relaxed text-[#1d2430] md:p-8">
          <h2 className="text-[20px] font-semibold">{sheet.title ?? 'Aralık dışındaki sonuçlarım'}</h2>
          <p className="text-[#566072]">{[sheet.date, sheet.lab, sheet.sex].filter(Boolean).join(' · ')}</p>
          {sheet.quotes && (
            <dl className="mt-3 divide-y divide-[#e6e5e0]" data-testid="sheet-quotes">
              {sheet.quotes.map((q) => (
                <div key={`${q.where}-${q.text}`} className="py-2.5">
                  <dt className="font-semibold">{q.where}</dt>
                  <dd className="mt-0.5">“{q.text}”</dd>
                  {q.note && <dd className="mt-0.5 text-[13px] text-[#8a4b00]">{q.note}</dd>}
                </div>
              ))}
              {!sheet.quotes.length && <p className="py-2.5">Raporda dikkat çeken bir cümle seçilmedi.</p>}
            </dl>
          )}
          {sheet.quotes ? null : sheet.rows.length ? (
            <table className="mt-3 w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#c9ccd3] text-[13px] text-[#566072]">
                  <th className="py-1.5 pr-2 font-medium">Test</th>
                  <th className="py-1.5 pr-2 font-medium">Sonuç</th>
                  <th className="py-1.5 font-medium">Aralık</th>
                </tr>
              </thead>
              <tbody>
                {sheet.rows.map((r, i) => (
                  <tr key={`${r.name}-${i}`} className="border-b border-[#e6e5e0] align-top">
                    <td className="py-2 pr-2">
                      {r.name}
                      {r.check && <span className="block text-[12px] text-[#8a4b00]">okuma şüpheli, kâğıttan bak</span>}
                    </td>
                    <td className="py-2 pr-2 font-semibold tabular-nums">
                      {r.dir === 'high' ? '▲' : '▼'} {r.value}
                      {r.critical && <span className="block text-[12px] text-[#a3201b]">acil düzey</span>}
                    </td>
                    <td className="py-2 tabular-nums">{r.range}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-3">Aralık dışında sonuç yok.</p>
          )}
          {sheet.questions.length > 0 && (
            <>
              <h2 className="mt-5 text-[18px] font-semibold">Sormak istediklerim</h2>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {sheet.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-5 text-[12.5px] text-[#566072]">{sheet.foot ?? SHEET_FOOT}</p>
        </article>
      </div>
      <footer className="safe-bottom shrink-0">
        <div className="mx-auto w-full max-w-2xl px-4 pb-3 pt-2">
        <button type="button" className="btn-primary min-h-14 w-full rounded-full text-[17px]" disabled={busy} onClick={() => void save()}>
          {busy && <SpinnerIcon size={16} />} Resim olarak kaydet
        </button>
        <button type="button" className="btn-ghost mt-2 min-h-12 w-full rounded-full" onClick={() => void shareOrCopy(shareTitle, doctorSheetText(sheet)).then(setNote)}>
          Metin olarak paylaş
        </button>
        {note && (
          <p className="mt-2 text-sm text-fg-muted" role="status">
            {note}
          </p>
        )}
        </div>
      </footer>
    </div>
  );
}
