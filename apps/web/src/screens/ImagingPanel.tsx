import {reference,openReference} from '../explore/reportReference'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type DicomInfo, burnedInRisk, parseDicom, scanDicomPixels } from '@kh/ingest';
import { type Bytes, DOC_CATEGORIES, type DocCategory, type FileInfo } from '@kh/vault';
import { useUnlockedVault, useVault } from '../state/VaultContext';
import { go, hrefFor } from '../state/router';
import type { ExtractProgress } from '../lib/extract';
import { OcrError, cancelOcr } from '../lib/ocr';
import { CATEGORY_ABOUT, CATEGORY_LABEL, CATEGORY_REGION, RADIOLOGY, IMAGING_QUESTIONS, REGIONS, findTerms, guessRegion, isImaging, isReadableReport, regionByKey, splitReport } from '../lib/imaging';
import { type ImagingNote, MAX_NOTE_CHARS, noteForFile, removeManualMeasurement, saveImagingNote } from '../lib/imagingRecords';
import { isAbnormal, measurementsOf } from '../lib/imagingMeasurements';
import { loadSex } from '../lib/reports';
import { MeasureList } from '../components/measures';
import type { Sex } from '@kh/catalog';
import { userMessage } from '../lib/messages';
import { formatDate } from '../lib/format';
import { Banner } from '../components/ui';
import { BodyIcon, CheckIcon, ChevronRightIcon, PencilIcon, RefreshIcon, ScanIcon, SpinnerIcon } from '../components/icons';
import { ExtractingView, ocrMessage } from './ReportPanel';
import { relatedStudies, useImagingStudies } from '../lib/imagingStudies';
import { classifyPhoto } from '../lib/photo';
import { ImagingStudyList } from '../components/imaging';
import { AnalysisCard } from '../components/AnalysisCard';
import { reportFindingsFrom } from '../lib/analysisBridge';
import { useReports } from '../lib/useReports';
import { FindingList } from '../components/findings';
import { extractFindings } from '../lib/imagingFindings';
import { type ImageEvidence, type ReviewCoverage, evaluate, protocolFor, techniqueOf } from '../lib/imagingProtocol';
import { SystematicReview } from '../components/checklist';
import { KIND_LABEL } from '../lib/format';
import { LOCATION_NOTICE } from '../lib/locationNotice';
import { SeriesModelPanel } from '../components/SeriesModelPanel';


const METHOD_TEXT: Record<ImagingNote['method'], string> = {
  text: 'PDF metninden okundu',
  ocr: 'Görüntüden okundu (OCR) — hatalı harfler olabilir',
  mixed: 'PDF metni ve OCR',
  manual: 'Elle girildi',
};

/**
 * Görüntüleme belgesi (MR, BT, röntgen, ultrason) paneli. Tahlillerden farklı olarak sayısal sonuç
 * çıkarılmaz: belge türü, bölge ve tarih düzenlenir; rapor metni okunup bölümlerine ayrılır ve
 * geçen terimlerin genel anlamı gösterilir. Görüntü veya rapor YORUMLANMAZ.
 */
export function ImagingPanel({ info, bytes, seriesIds, onInfoChange }: { info: FileInfo; bytes: Bytes; seriesIds: string[]; onInfoChange: (f: FileInfo) => void }) {
  const vault = useUnlockedVault();
  const { bump, revision } = useVault();
  // DICOM serisinde not ve ölçümler serinin ilk kesitine bağlanır (hangi kesit açılırsa açılsın aynı).
  const noteFileId = seriesIds.length > 1 ? seriesIds[0]! : info.id;
  const [note, setNote] = useState<ImagingNote | null | undefined>(undefined);
  const [sex, setSex] = useState<Sex>('unspecified');
  const autoTried = useRef(false);
  const [mode, setMode] = useState<'idle' | 'reading' | 'editing'>('idle');
  const [progress, setProgress] = useState<ExtractProgress | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [suggested, setSuggested] = useState<{ region?: string; date?: string; from: 'report' | 'image' | 'shape' } | null>(null);
  const [pickRegion, setPickRegion] = useState(false);
  /** Film/ekran fotoğrafının üstündeki yazılar (ör. "MR BEYIN", tarih) yalnızca bölge önerisi için okunur. */
  const [overlay, setOverlay] = useState<'idle' | 'reading' | 'done'>('idle');
  /** Fotoğraf bir rapor kâğıdı/ekranı mı (kendiliğinden okunur) yoksa film mi? */
  const [photoKind, setPhotoKind] = useState<'document' | 'film' | 'unknown' | null>(null);
  /** Görüntüden yapılan basit sağ-sol karşılaştırmasının özeti (yapıldıysa). */
  const [imageEvidence, setImageEvidence] = useState<ImageEvidence | undefined>();
  const studies = useImagingStudies();
  const { reports: labReports } = useReports();
  const related = useMemo(() => {
    const self = studies?.find((st) => st.files.some((f) => f.id === info.id));
    return self && studies ? relatedStudies(self, studies) : [];
  }, [studies, info.id]);
  /** Aynı tür ve bölgede, bu çalışmadan farklı tarihli başka görüntüleme var mı (zaman karşılaştırması için). */
  const previousAvailable = useMemo(() => {
    const self = studies?.find((st) => st.files.some((f) => f.id === info.id));
    return Boolean(self && studies?.some((st) => st.key !== self.key && st.category === self.category && st.region === self.region && st.date !== self.date));
  }, [studies, info.id]);

  useEffect(() => {
    if (info.kind !== 'jpeg' && info.kind !== 'png') return;
    let cancelled = false;
    void classifyPhoto(bytes, info.mimeType).then((k) => !cancelled && setPhotoKind(k));
    return () => {
      cancelled = true;
    };
  }, [info.kind, info.mimeType, bytes]);

  const dicom = useMemo<DicomInfo | null>(() => {
    if (info.kind !== 'dicom') return null;
    try {
      return parseDicom(bytes);
    } catch {
      return null;
    }
  }, [info.kind, bytes]);
  // Meta veri + piksel: başlık temizlense bile görüntüye yakılmış yazı silinemez.
  const burned = useMemo(() => (dicom ? burnedInRisk(dicom, scanDicomPixels(bytes, dicom)) : null), [dicom, bytes]);

  useEffect(() => {
    let cancelled = false;
    noteForFile(vault, noteFileId).then(
      (n) => !cancelled && setNote(n ?? null),
      () => !cancelled && setNote(null),
    );
    void loadSex(vault).then((x) => !cancelled && setSex(x));
    return () => {
      cancelled = true;
    };
    // revision: görüntüleyicide ölçüm kaydedilince yenilenir
  }, [vault, noteFileId, revision]);

  /** Seri içindeki tüm kesitlere uygulanır: tür, bölge ve tarih serinin ortak bilgisidir. */
  const updateMeta = async (patch: { category?: DocCategory; region?: string | null; studyDate?: string | null }) => {
    setError(null);
    try {
      let updated = info;
      for (const id of seriesIds.length ? seriesIds : [info.id]) {
        const f = await vault.updateFileMeta(id, patch);
        if (id === info.id) updated = f;
      }
      onInfoChange(updated);
      bump();
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (e) {
      setError(userMessage(e));
    }
  };

  const read = useCallback(async () => {
    setMode('reading');
    setError(null);
    setProgress(null);
    try {
      const { extractReportText } = await import('../lib/extract');
      const got = await extractReportText(info, bytes as Uint8Array<ArrayBuffer>, setProgress);
      if (!got.text.trim()) {
        setError('Belgede okunabilir metin bulunamadı. Rapor metnini elle yazabilirsin.');
        setMode('idle');
        return;
      }
      // Film/MR fotoğrafında OCR anlamsız harf öbekleri üretir ("ERAS Gn"): rapor diye kaydedilmez.
      if (got.method !== 'text' && !isReadableReport(got.text)) {
        setError(
          'Bu görüntüde okunabilir bir rapor metni yok: okunan yazı anlamsız harflerden oluşuyordu ve kaydedilmedi. Görüntünün kendisi aşağıdaki otomatik incelemede değerlendirilir; raporun varsa ayrıca yükleyebilir ya da metnini elle yazabilirsin.',
        );
        setMode('idle');
        return;
      }
      const n = await saveImagingNote(vault, noteFileId, got.text, got.method);
      setNote(n);
      bump();
      const head = got.text.slice(0, 400);
      const region = info.region ? undefined : (guessRegion(head) ?? CATEGORY_REGION[info.category]);
      const date = info.studyDate ? undefined : got.date;
      setSuggested(region || date ? { region, date, from: 'report' } : null);
      setMode('idle');
    } catch (e) {
      setError(e instanceof OcrError ? ocrMessage(e) : userMessage(e));
      setMode('idle');
    }
  }, [vault, info, bytes, bump, noteFileId]);

  // Rapor kendiliğinden okunur: PDF her zaman; fotoğraf ise kâğıt/ekran görüntüsüne benziyorsa.
  // Film/MR baskısı fotoğrafında OCR çalışmaz (metin yoktur); düğmeyle istenebilir.
  const autoRead = info.kind === 'pdf' || photoKind === 'document';
  const hasText = Boolean(note && note.text.trim());
  // Önceki sürümlerde görüntüden okunup kaydedilmiş anlamsız metin rapor gibi gösterilmez.
  const garbled = Boolean(note && hasText && (note.method === 'ocr' || note.method === 'mixed') && !isReadableReport(note.text));
  useEffect(() => {
    if (note === undefined || hasText || !autoRead || mode !== 'idle' || error || autoTried.current) return;
    autoTried.current = true;
    void read();
  }, [note, hasText, autoRead, mode, error, read]);

  // Film fotoğrafında bölge seçilmemişse: görüntünün köşelerindeki yazılardan (görüntüleyici etiketleri,
  // ör. "MR BEYIN", "DIZ AP", çekim tarihi) bölge ve tarih önerilir. Metin kaydedilmez, rapor sayılmaz;
  // görüntünün kendisi yorumlanmaz.
  const overlayFor = useRef<string | null>(null);
  useEffect(() => {
    if (!isImaging(info.category) || photoKind !== 'film' || info.region || mode !== 'idle' || note === undefined || hasText) return;
    if (overlayFor.current === info.id) return; // her belge için bir kez
    overlayFor.current = info.id;
    const id = info.id;
    setOverlay('reading');
    void (async () => {
      try {
        const { extractReportText } = await import('../lib/extract');
        const got = await extractReportText(info, bytes as Uint8Array<ArrayBuffer>);
        if (overlayFor.current !== id) return;
        const region = guessRegion(got.text.slice(0, 600));
        const date = info.studyDate ? undefined : got.date;
        if (region || date) setSuggested({ region, date, from: 'image' });
      } catch {
        // Okunamazsa kullanıcı bölgeyi listeden seçer.
      } finally {
        if (overlayFor.current === id) setOverlay('done');
      }
    })();
    // info nesnesi her kayıtta yenilenir; yalnızca kimlik ve ilgili alanlar izlenir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info.id, info.category, info.region, photoKind, note, hasText, mode]);

  const saveManual = async () => {
    try {
      setNote(await saveImagingNote(vault, noteFileId, draft, 'manual'));
      setMode('idle');
      bump();
    } catch (e) {
      setError(userMessage(e));
    }
  };

  const category = info.category;
  const about = isImaging(category) ? CATEGORY_ABOUT[category] : null;
  const region = info.region ? regionByKey.get(info.region) : undefined;
  const sections = useMemo(() => (note && hasText && !garbled ? splitReport(note.text) : []), [note, hasText, garbled]);
  const terms = useMemo(() => (note && hasText && !garbled ? findTerms(note.text) : []), [note, hasText, garbled]);
  const findings = useMemo(() => (note && hasText && !garbled ? extractFindings(note.text, info.region ?? CATEGORY_REGION[info.category]) : []), [note, hasText, garbled, info.region, info.category]);
  const measures = useMemo(() => measurementsOf(note ?? undefined, info.region, sex), [note, info.region, sex]);
  const hasReport = Boolean(note && hasText && !garbled);
  const hasImage = info.kind === 'dicom' || ((info.kind === 'jpeg' || info.kind === 'png') && photoKind !== null && photoKind !== 'document');
  const review = useMemo(() => {
    const text = hasReport && note ? note.text : '';
    const schemaRegion = info.region ?? CATEGORY_REGION[category] ?? (text ? guessRegion(text.slice(0, 600)) : undefined);
    const sources = [text, dicom?.studyDescription, dicom?.seriesDescription, info.displayName].filter((x): x is string => Boolean(x));
    const technique = techniqueOf(category, sources);
    const protocol = protocolFor(category, schemaRegion, [text.slice(0, 600), dicom?.studyDescription, dicom?.seriesDescription, info.displayName].join(' '));
    const results = evaluate(protocol, { category, findings, hasReport, hasImage, technique, image: imageEvidence });
    const regionLabel = schemaRegion ? regionByKey.get(schemaRegion)?.label : undefined;
    return {
      protocol,
      results,
      steps: {
        method: `${KIND_LABEL[info.kind]} · ${CATEGORY_LABEL[category]}${info.kind === 'dicom' && dicom?.modality ? ` (dosya başlığında ${dicom.modality})` : ''}`,
        region: regionLabel ? `${regionLabel}${info.region ? '' : ' (tahmin)'}` : undefined,
        technique: technique.labels,
        quality: technique.quality,
        report: hasReport ? `Okundu · ${findings.length} bulgu cümlesi yapılandırıldı.` : 'Rapor metni yok; başlıklar rapordan değerlendirilemiyor.',
        image: !hasImage
          ? 'Bu belgede incelenebilir görüntü yok (rapor belgesi).'
          : imageEvidence && imageEvidence.compared > 0
            ? `Görüntü açıldı; ${imageEvidence.compared} kesitte sağ-sol simetri ön kontrolü yapıldı. Bu görüntü (fotoğraf / tek kesit) için kurulu doğrulanmış model yok; görüntüden bulgu analizi yapılmıyor (3B modeller DICOM serisi ister).`
            : 'Görüntü görüntüleyicide açılabiliyor; görüntüden otomatik bulgu analizi yapılmıyor (yalnızca uygun kesitlerde basit sağ-sol karşılaştırması).',
      },
    };
  }, [category, info.region, info.kind, info.displayName, dicom, note, hasReport, hasImage, findings, imageEvidence]);
  const coverage: ReviewCoverage = !hasImage
    ? { kind: 'report-only', frames: 0 }
    : info.kind === 'dicom'
      ? (Math.max(seriesIds.length, dicom?.frames ?? 1) > 1 ? { kind: 'dicom-series', frames: Math.max(seriesIds.length, dicom?.frames ?? 1) } : { kind: 'dicom-single', frames: 1 })
      : { kind: 'photo', frames: imageEvidence?.panels ?? 1 };
  // Görüntü analizinin karşılaştırılacağı rapor bulguları: kendi raporu ya da aynı çekime bağlı rapor belgesi (ayrı kaynak).
  const analysisReportFindings = useMemo(() => {
    if (findings.length) return reportFindingsFrom(findings, { documentId: info.id, ocr: note?.method === 'ocr' });
    const linked = related.find((r) => r.findings.length > 0);
    return linked ? reportFindingsFrom(linked.findings, { documentId: linked.head.id }) : [];
  }, [findings, related, info.id, note?.method]);
  const abnormal = measures.filter(isAbnormal);
  const refLink=hasReport&&note?reference(note.text):undefined;
  const spacing = Boolean(dicom?.pixelSpacing);
  const canRead = info.kind === 'pdf' || info.kind === 'jpeg' || info.kind === 'png';

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="space-y-5 p-4 md:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-low/25 bg-low/8 text-low">
            <ScanIcon size={20} />
          </span>
          <div className="min-w-0">
            <p className="label-caps">{RADIOLOGY.has(category) ? 'Görüntüleme' : 'Tıbbi rapor'}</p>
            <h2 className="text-lg font-semibold tracking-tight">
              {CATEGORY_LABEL[category]}
              {region ? ` · ${region.label}` : ''}
            </h2>
            {info.studyDate && <p className="text-xs text-fg-muted">Çekim: {formatDate(info.studyDate)}</p>}
          </div>
        </div>


        {findings.length > 0 && (
          <a href={hrefFor({ name: 'story', file: info.id })} className="btn-primary flex min-h-14 w-full items-center justify-center text-[17px]" data-testid="open-story">
            Bana anlat <ChevronRightIcon size={18} />
          </a>
        )}
        {refLink&&<section className="surface p-3 text-sm"><p className="break-words">{refLink.line}</p><button className="btn-ghost mt-2 min-h-12 w-full" onClick={()=>openReference(refLink)}>Normal işleyişi gör</button></section>}
        {dicom && seriesIds.length > 1 && note !== undefined && (dicom.modality === 'CT' || dicom.modality === 'MR') && (
          <SeriesModelPanel seriesIds={seriesIds} dicom={dicom} stored={note?.volume} pathology={note?.pathology} noteFileId={noteFileId} />
        )}

        {isImaging(category) && hasImage && note !== undefined && (
          <AnalysisCard
            info={info}
            bytes={bytes}
            dicom={dicom}
            noteFileId={noteFileId}
            stored={note?.analysis}
            {...(note?.review ? { storedReview: note.review } : {})}
            reportFindings={analysisReportFindings}
            labsAvailable={Boolean(labReports?.some((r) => r.results.length > 0))}
            previousAvailable={previousAvailable}
            files={seriesIds.length || 1}
            onHeadLike={() => {
              if (!info.region) setSuggested((s) => s ?? { region: 'beyin', from: 'shape' });
            }}
            onReview={setImageEvidence}
          />
        )}

        {/* Vücutta göster: bölge biliniyorsa doğrudan; bilinmiyorsa önce bölge sorulur. */}
        <div className="space-y-2">
          <button
            type="button"
            className={`${refLink || (hasImage && isImaging(category)) ? 'btn-ghost' : 'btn-primary'} w-full justify-center`}
            onClick={() => (region?.structure ? go({ name: 'body', structure: region.structure }) : setPickRegion((v) => !v))}
          >
            <BodyIcon size={16} /> {region?.structure ? `Vücutta göster · ${region.label}` : 'Vücutta göster'}
          </button>
          {!region?.structure && pickRegion && (
            <label className="block rounded-xl border border-accent/30 bg-accent/5 p-3 text-xs text-fg-muted">
              Görüntülenen bölgeyi seç; seçince 3B vücutta açılır ve belgeye kaydedilir.
              <select
                className="field mt-2 py-2 text-sm"
                defaultValue=""
                aria-label="Vücutta gösterilecek bölge"
                onChange={(e) => {
                  const r = regionByKey.get(e.target.value);
                  if (!r) return;
                  void updateMeta({ region: r.key }).then(() => r.structure && go({ name: 'body', structure: r.structure }));
                }}
              >
                <option value="" disabled>
                  Bölge seç…
                </option>
                {REGIONS.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p className="text-[11px] leading-relaxed text-fg-faint">{LOCATION_NOTICE.region}</p>
        </div>


        {isImaging(category) && note !== undefined && <SystematicReview protocol={review.protocol} results={review.results} steps={review.steps} coverage={coverage} />}

        {/* Bulgular: rapordaki her cümle, konumu ve olağan/dikkat ayrımıyla; tıklayınca 3B'de ilgili yer */}
        {findings.length > 0 && (
          <section className="space-y-2" aria-label="Rapordaki bulgular">
            <div className="flex items-end justify-between gap-2">
              <p className="label-caps">Rapordaki bulgular ({findings.length})</p>
              <span className="text-xs text-fg-muted">
                {findings.filter((f) => f.status === 'abnormal').length} dikkat · {findings.filter((f) => f.status === 'uncertain').length} belirsiz
              </span>
            </div>
            <FindingList findings={findings} fileId={info.id} />
            <p className="text-[11px] leading-relaxed text-fg-faint">
              Bulgular raporda yazan cümlelerden çıkarılır: yer adı ve "izlenmedi / olağan" gibi ifadeler sözcüklere göre okunur, hatalı eşleşebilir. Görüntü
              yorumlanmaz; önem ve anlam hekim tarafından değerlendirilir.
            </p>
          </section>
        )}

        {/* Ölçümler: tahlil sonuçları gibi genel referansa göre */}
        <section className="space-y-2" aria-label="Ölçümler">
          <div className="flex items-end justify-between gap-2">
            <p className="label-caps">Ölçümler{measures.length ? ` (${measures.length})` : ''}</p>
            {measures.length > 0 && (
              <span className={`text-xs ${abnormal.length ? 'text-high' : 'text-accent'}`}>
                {abnormal.length ? `${abnormal.length} tanesi genel referans dışında` : 'Hepsi genel referans içinde'}
              </span>
            )}
          </div>
          {measures.length > 0 ? (
            <>
              <MeasureList
                measures={measures}
                onRemove={(m) =>
                  m.manualId &&
                  void removeManualMeasurement(vault, noteFileId, m.manualId)
                    .then(() => bump())
                    .catch((e) => setError(userMessage(e)))
                }
              />
              <p className="text-[11px] leading-relaxed text-fg-faint">
                Değerler genel yetişkin referanslarıyla karşılaştırılır; yaşa, cinsiyete, vücut ölçüsüne ve ölçüm tekniğine göre değişir. Referans dışı bir ölçüm tanı değildir;
                referans içinde olması da sorun olmadığını göstermez. Görüntünün kendisini ve raporu hekimin değerlendirir.
              </p>
            </>
          ) : (
            <p className="rounded-2xl border border-dashed border-ink-600 p-4 text-sm text-fg-muted">
              {hasText ? 'Raporda referans değeri olan bir ölçüm bulunamadı (ör. dalak 13 cm, EF %55, T skoru −2,1). ' : 'Rapor metni okununca içindeki ölçümler (ör. dalak boyu, aort çapı, EF, T-skoru) burada tahlil sonuçları gibi değerlendirilir. '}
              {info.kind === 'dicom'
                ? spacing
                  ? 'Görüntü üzerinde kendin ölçmek için görüntüleyicideki cetvel ya da yoğunluk aracını kullanabilirsin.'
                  : ''
                : info.kind !== 'pdf'
                  ? 'Fotoğrafta milimetre ölçeği olmadığı için yalnızca oranlar (ör. kalp/göğüs oranı) cetvelle ölçülebilir.'
                  : ''}
            </p>
          )}
        </section>

        {/* Belge bilgileri */}
        <section className="space-y-3 card p-4" aria-label="Belge bilgileri">
          <div className="flex items-center justify-between">
            <p className="label-caps">Belge bilgileri</p>
            {saved && (
              <span className="flex items-center gap-1 text-xs text-accent">
                <CheckIcon size={12} /> Kaydedildi
              </span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-fg-muted">
              Tür
              <select className="field mt-1 py-2 text-sm" value={category} onChange={(e) => void updateMeta({ category: e.target.value as DocCategory })}>
                {DOC_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-fg-muted">
              Bölge
              <select id="imaging-region" className="field mt-1 py-2 text-sm" value={info.region ?? ''} onChange={(e) => void updateMeta({ region: e.target.value || null })}>
                <option value="">Belirtilmemiş</option>
                {REGIONS.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-fg-muted sm:col-span-2">
              Çekim tarihi
              <input
                type="date"
                className="field mt-1 py-2 text-sm"
                value={info.studyDate ?? ''}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => void updateMeta({ studyDate: e.target.value || null })}
              />
            </label>
          </div>
          {seriesIds.length > 1 && <p className="text-xs text-fg-faint">Değişiklikler serideki {seriesIds.length} kesitin hepsine uygulanır.</p>}
          {suggested && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-accent/25 bg-accent/5 px-3 py-2 text-xs">
              <span className="text-fg-muted">
                {suggested.from === 'image' ? 'Görüntüdeki yazılardan önerilen:' : suggested.from === 'shape' ? 'Kesitlerin şeklinden önerilen (kesin değil):' : 'Rapordan önerilen:'}
              </span>
              {suggested.region && <span>{regionByKey.get(suggested.region)?.label}</span>}
              {suggested.date && <span>{formatDate(suggested.date)}</span>}
              <button
                type="button"
                className="btn-primary ml-auto px-2.5 py-1 text-xs"
                onClick={() => {
                  void updateMeta({ ...(suggested.region ? { region: suggested.region } : {}), ...(suggested.date ? { studyDate: suggested.date } : {}) });
                  setSuggested(null);
                }}
              >
                Uygula
              </button>
              {suggested.region && regionByKey.get(suggested.region)?.structure && (
                <button
                  type="button"
                  className="btn-ghost px-2.5 py-1 text-xs"
                  onClick={async () => {
                    const r = regionByKey.get(suggested.region!)!;
                    await updateMeta({ region: r.key, ...(suggested.date ? { studyDate: suggested.date } : {}) });
                    setSuggested(null);
                    go({ name: 'body', structure: r.structure });
                  }}
                >
                  <BodyIcon size={14} /> Uygula ve vücutta göster
                </button>
              )}
            </div>
          )}
          {isImaging(category) && !region?.structure && !suggested?.region && (
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-ink-600 px-3 py-2 text-xs text-fg-muted">
              <BodyIcon size={15} />
              <span className="flex-1">
                {overlay === 'reading' ? 'Görüntüdeki yazılardan bölge aranıyor…' : 'Vücutta göstermek için bölgeyi seç.'}
              </span>
              {overlay === 'reading' ? (
                <SpinnerIcon size={14} />
              ) : (
                <button type="button" className="text-accent underline-offset-4 hover:underline" onClick={() => document.getElementById('imaging-region')?.focus()}>
                  Bölge seç
                </button>
              )}
            </div>
          )}
        </section>

        {error && <Banner tone="error">{error}</Banner>}

        {/* Rapor metni */}
        <section className="space-y-3" aria-label="Rapor metni">
          <div className="flex items-center justify-between gap-2">
            <p className="label-caps">Rapor metni</p>
            {hasText && note && mode === 'idle' && (
              <div className="flex gap-1">
                {canRead && (
                  <button type="button" className="icon-btn h-8 w-8" onClick={() => void read()} aria-label="Yeniden oku" title="Yeniden oku">
                    <RefreshIcon size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn h-8 w-8"
                  onClick={() => {
                    setDraft(note.text);
                    setMode('editing');
                  }}
                  aria-label="Metni düzenle"
                  title="Metni düzenle"
                >
                  <PencilIcon size={15} />
                </button>
              </div>
            )}
          </div>

          {mode === 'reading' ? (
            <div className="card">
              <ExtractingView progress={progress} kind={info.kind} onCancel={cancelOcr} />
            </div>
          ) : mode === 'editing' ? (
            <div className="space-y-2">
              <textarea
                className="field min-h-56 font-mono text-[13px] leading-relaxed"
                value={draft}
                maxLength={MAX_NOTE_CHARS}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={'Ör.\nBULGULAR: …\nSONUÇ: …'}
                aria-label="Rapor metni"
              />
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-ghost" onClick={() => setMode('idle')}>
                  Vazgeç
                </button>
                <button type="button" className="btn-primary" onClick={() => void saveManual()} disabled={!draft.trim()}>
                  Kaydet
                </button>
              </div>
            </div>
          ) : note === undefined ? (
            <div className="flex items-center gap-2 text-sm text-fg-muted">
              <SpinnerIcon size={14} /> Yükleniyor…
            </div>
          ) : garbled && note ? (
            <div className="space-y-2 rounded-2xl border border-caution/30 bg-caution/[0.06] p-4 text-sm">
              <p className="text-caution-fg">
                Daha önce bu görüntüden okunan yazı anlamlı bir rapor değil (“{note.text.trim().slice(0, 40)}”). Film/MR fotoğrafında okunacak rapor metni yoktur; görüntü
                yukarıdaki otomatik incelemede değerlendirilir.
              </p>
              <button
                type="button"
                className="btn-ghost px-3 py-1.5 text-xs"
                onClick={() =>
                  void saveImagingNote(vault, noteFileId, '', 'manual')
                    .then((n) => {
                      setNote(n);
                      bump();
                    })
                    .catch((e) => setError(userMessage(e)))
                }
              >
                Bu anlamsız metni sil
              </button>
            </div>
          ) : hasText && note ? (
            <div className="space-y-3">
              {sections.map((s, i) => (
                <div
                  key={`${s.kind}-${i}`}
                  className={`rounded-2xl border p-4 ${s.kind === 'sonuc' ? 'border-accent/30 bg-accent/5' : 'border-ink-600/60 bg-ink-850/60'}`}
                >
                  <p className={`label-caps mb-1.5 ${s.kind === 'sonuc' ? 'text-accent' : ''}`}>{s.title}</p>
                  <p className="whitespace-pre-line text-sm leading-relaxed">{s.text}</p>
                </div>
              ))}
              <p className="text-[11px] text-fg-faint">
                {METHOD_TEXT[note.method]} · {formatDate(note.updatedAt)}
              </p>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-dashed border-ink-600 p-4 text-sm">
              <p className="text-fg-muted">
                {canRead
                  ? photoKind === 'film'
                    ? 'Bu fotoğraf bir görüntüye (film) benziyor; üzerinde okunacak rapor metni olmayabilir. Raporun kendisini ayrıca yükleyebilir ya da metnini buraya yazabilirsin.'
                    : 'Bu belge radyoloji raporunun kendisiyse metnini cihazında okuyabilirsin. Okunan metin kasada şifreli saklanır.'
                  : 'Görüntü dosyasında rapor metni bulunmaz. Radyoloji raporunu ayrıca PDF ya da fotoğraf olarak yükleyebilir veya metnini buraya yazabilirsin.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {canRead && (
                  <button type="button" className="btn-primary" disabled={overlay === 'reading'} onClick={() => void read()}>
                    <ScanIcon size={16} /> Rapor metnini oku
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    setDraft('');
                    setMode('editing');
                  }}
                >
                  <PencilIcon size={16} /> Elle yaz
                </button>
              </div>
            </div>
          )}
        </section>

        {related.length > 0 && (
          <section className="space-y-2" aria-label="Aynı çekime ait belgeler">
            <p className="label-caps">Aynı çekime ait belgeler</p>
            <p className="text-xs leading-relaxed text-fg-faint">Aynı tür ve tarihli (ya da aynı bölge, birkaç gün arayla) görüntü ve raporlar. Tarih veya bölge yanlışsa yukarıdan düzelt.</p>
            <ImagingStudyList studies={related} compact />
          </section>
        )}

        {/* Sözlük */}
        {terms.length > 0 && mode === 'idle' && (
          <section className="space-y-2" aria-label="Raporda geçen terimler">
            <p className="label-caps">Raporda geçen terimler</p>
            <p className="text-xs leading-relaxed text-fg-faint">Genel anlamlarıdır. Bir terimin senin raporunda ne ifade ettiğini ve önemini hekimin değerlendirir.</p>
            <ul className="space-y-2">
              {terms.map((t) => (
                <li key={t.key} className="rounded-xl border border-ink-600/60 bg-ink-850/60 px-3.5 py-2.5">
                  <p className="text-sm font-medium">{t.term}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-fg-muted">{t.meaning}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {burned && (burned.level === 'yes' || burned.level === 'possible') && (
          <p className="flex items-start gap-2 rounded-xl border border-high/45 bg-high/[0.07] px-3 py-2 text-sm text-high" role="note" data-testid="burned-in-warning">
            <span aria-hidden="true">⚠</span>
            <span>
              <strong>{burned.level === 'yes' ? 'Görüntünün içine yazı yakılmış.' : 'Görüntünün içinde yazı olabilir.'}</strong> {burned.reason} Paylaşmadan önce görüntüyü kontrol et.
            </span>
          </p>
        )}

        <details className="card p-4">
          <summary className="cursor-pointer text-sm font-medium text-fg">Daha fazla bilgi · yöntem, doktora sorular{dicom ? ', DICOM bilgileri' : ''}</summary>
          <div className="mt-4 space-y-4">
        {/* DICOM bilgileri */}
        {dicom && (
          <section className="card p-4" aria-label="Görüntü bilgileri">
            <p className="label-caps mb-2">Görüntü bilgileri (DICOM)</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {(
                [
                  ['Modalite', dicom.modality],
                  ['Çalışma', dicom.studyDescription],
                  ['Seri', dicom.seriesDescription],
                  ['İncelenen bölge', dicom.bodyPart],
                  ['Kesit', seriesIds.length > 1 ? `${seriesIds.length} dosya` : dicom.frames > 1 ? `${dicom.frames} kare` : 'Tek görüntü'],
                  ['Boyut', `${dicom.columns} × ${dicom.rows} piksel`],
                  ['Piksel aralığı', dicom.pixelSpacing ? `${dicom.pixelSpacing.map((v) => v.toLocaleString('tr-TR', { maximumFractionDigits: 3 })).join(' × ')} mm` : undefined],
                  ['Kesit kalınlığı', dicom.sliceThickness ? `${dicom.sliceThickness.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} mm` : undefined],
                  ['Yakılmış yazı', burned ? (burned.level === 'yes' ? 'Var (başlık bildiriyor)' : burned.level === 'possible' ? (burned.pixel?.status === 'detected' ? 'Olabilir (piksel kontrolü: yazı benzeri alan)' : 'Olabilir (ikincil yakalama)') : burned.level === 'no' ? 'Yok (başlık bildiriyor)' : 'Bilinmiyor') : undefined],
                  ['Yönelim', dicom.imageOrientation ? dicom.imageOrientation.map((v) => v.toLocaleString('tr-TR', { maximumFractionDigits: 2 })).join(' ') : undefined],
                  ['Kodlama', dicom.codec === 'native' ? 'Sıkıştırmasız' : dicom.codec === 'rle' ? 'RLE (kayıpsız)' : dicom.codec === 'jpeg-baseline' ? 'JPEG' : 'Desteklenmeyen sıkıştırma'],
                ] as Array<[string, string | undefined]>
              )
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-fg-muted">{k}</dt>
                    <dd className="min-w-0 break-words">{v}</dd>
                  </div>
                ))}
            </dl>
            <p className="mt-3 text-[11px] leading-relaxed text-fg-faint">
              Hasta adı, kimlik numarası ve doğum tarihi gibi alanlar okunmaz ve burada gösterilmez; özgün dosya kasada değiştirilmeden, şifreli durur.
            </p>
          </section>
        )}

        {about && (
          <section className="card p-4" aria-label="Yöntem hakkında">
            <p className="label-caps mb-1.5">{about.name} — temelde nasıl çalışır</p>
            <p className="text-sm leading-relaxed text-fg-muted">{about.how}</p>
            <p className="mt-2 text-xs text-fg-faint">{about.radiation}</p>
          </section>
        )}

        <section className="card p-4" aria-label="Doktora sorulabilecekler">
          <p className="label-caps mb-2">Doktoruna sorabileceklerin</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-fg-muted">
            {IMAGING_QUESTIONS.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </section>
          </div>
        </details>

        <p className="text-[11px] leading-relaxed text-fg-faint">
          Kan Haritası görüntüye bakıp teşhis koymaz. Rapordaki ve senin görüntü üzerinde yaptığın ölçümleri genel referans aralıklarıyla karşılaştırır, terimleri açıklar ve
          görüntünün kendisinde yalnızca açıkça listelenen otomatik ölçümleri yapar. Değerlendirme, raporu yazan ve seni takip eden hekime aittir.
        </p>
      </div>
    </div>
  );
}
