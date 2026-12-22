import {useEffect as useLinkEffect,useState as useLinkState} from 'react'
import type {Link} from './explore/reportReference'
import { VaultProvider, useVault } from './state/VaultContext';
import { useRoute } from './state/router';
import { SetupScreen, UnlockScreen } from './screens/AuthScreens';
import { AppShell } from './screens/AppShell';
import { DocumentsPage } from './screens/DocumentsPage';
import { HomePage } from './screens/HomePage';
import { Start } from './screens/Start';
import { useSetting } from './state/settings';
const Atlas = lazy(() => import('./screens/Atlas'));
import { AddPage } from './screens/AddPage';
import { DocumentDetail } from './screens/DocumentDetail';
import { PrivacyPage } from './screens/PrivacyPage';
import { Suspense, lazy, useSyncExternalStore } from 'react';
import { subscribeUpdate, updateReady } from './lib/updates';
import { TimelinePage } from './screens/TimelinePage';
import { AboutPage } from './screens/AboutPage';
import { CoveragePage } from './screens/CoveragePage';
import { StoryPage } from './screens/StoryPage';
import { ResultDetail, ResultsPage } from './screens/ResultsPage';
import { ImagesPage } from './screens/ImagesPage';

import { Banner } from './components/ui';
import { Splash } from './components/Splash';
import { SpinnerIcon } from './components/icons';

// 3D keşif ekranı (three.js) büyük olduğu için yalnızca açıldığında yüklenir.
const Explorer = lazy(() => import('./explore/Explorer').then((m) => ({ default: m.Explorer })));
// Vücut merkezli ekranlar (bilgi grafiği ve analiz motoru) da açıldığında yüklenir.
const MyBodyPage = lazy(() => import('./screens/MyBodyPage').then((m) => ({ default: m.MyBodyPage })));
const OrganPage = lazy(() => import('./screens/OrganPage').then((m) => ({ default: m.OrganPage })));
const FlowPage = lazy(() => import('./screens/FlowPage').then((m) => ({ default: m.FlowPage })));
const SystemPage = lazy(() => import('./screens/SystemPage').then((m) => ({ default: m.SystemPage })));
const PersonalOrganPage = lazy(() => import('./screens/PersonalOrganPage').then((m) => ({ default: m.PersonalOrganPage })));
const PhysiologyPage = lazy(() => import('./screens/PhysiologyPage').then((m) => ({ default: m.PhysiologyPage })));
const SentencePage = lazy(() => import('./screens/SentencePage').then((m) => ({ default: m.SentencePage })));
const BrainMapPage = lazy(() => import('./screens/BrainMapPage').then((m) => ({ default: m.BrainMapPage })));
// Simülasyon laboratuvarı (matematiksel fizyoloji modelleri) ve anatomi laboratuvarı.
const SimLabPage = lazy(() => import('./screens/SimLabPage').then((m) => ({ default: m.SimLabPage })));
const AnatomyLabPage = lazy(() => import('./screens/AnatomyLabPage').then((m) => ({ default: m.AnatomyLabPage })));

function ExplorerFallback() {
  return (
    <div className="explore-bg flex h-full items-center justify-center gap-2 text-sm text-fg-muted">
      <SpinnerIcon size={16} /> 3D sahne hazırlanıyor…
    </div>
  );
}

function PageFallback() {
  return (
    <div className="flex h-full items-center justify-center gap-2 text-sm text-fg-muted">
      <SpinnerIcon size={16} /> Hazırlanıyor…
    </div>
  );
}

/** Ana ekran: 3B vücut ve sonuç özeti; istenirse sade (üç düğmeli) başlangıç. */
function Home({ navigate }: { navigate: Parameters<typeof HomePage>[0]['navigate'] }) {
  const [style] = useSetting('homeStyle');
  return style === 'simple' ? <Start /> : <HomePage navigate={navigate} />;
}

function Gate() {
  const { status } = useVault();
  const [route, navigate] = useRoute();

  const [link,setLink]=useLinkState<Link>()
  useLinkEffect(()=>{
    if(status.kind!=='unlocked'){setLink(undefined);return}
    const receive=(event:Event)=>setLink((event as CustomEvent<Link>).detail)
    window.addEventListener('kh-reference',receive)
    return ()=>window.removeEventListener('kh-reference',receive)
  },[status.kind])
  useLinkEffect(()=>{if(route.name!=='atlas'||!route.id)setLink(undefined)},[route])
  switch (status.kind) {
    case 'loading':
      return (
        <div className="flex h-full items-center justify-center gap-2 text-sm text-fg-muted">
          <SpinnerIcon size={16} /> Hazırlanıyor…
        </div>
      );
    case 'unsupported':
      return (
        <div className="mx-auto max-w-md p-6">
          <Banner tone="error">{status.reason}</Banner>
        </div>
      );
    case 'setup':
      return <SetupScreen />;
    case 'locked':
      return <UnlockScreen />;
    case 'unlocked':
      return (
        <AppShell route={route}>
          {route.name === 'home' ? (
            <Home navigate={navigate} />
          ) : route.name === 'atlas' ? (
            <Suspense fallback={<PageFallback />}><Atlas key={route.id} link={link?.id===route.id?link:undefined} id={route.id} step={route.step ?? 0} /></Suspense>
          ) : route.name === 'add' ? (
            <AddPage navigate={navigate} />
          ) : route.name === 'document' ? (
            <DocumentDetail key={route.id} id={route.id} navigate={navigate} />
          ) : route.name === 'privacy' ? (
            <PrivacyPage />
          ) : route.name === 'about' ? (
            <AboutPage />
          ) : route.name === 'coverage' ? (
            <CoveragePage />
          ) : route.name === 'images' ? (
            <ImagesPage />
          ) : route.name === 'results' ? (
            <ResultsPage />
          ) : route.name === 'result' ? (
            <ResultDetail key={route.key} testKey={route.key} />
          ) : route.name === 'story' ? (
            <StoryPage file={route.file} topic={route.topic} step={route.step ?? 1} />
          ) : route.name === 'body' || route.name === 'simulation' || route.name === 'interior' ? (
            // "İçine gir" (#/ic/…) da 3B keşifte açılır: aynı tuval ve kamera, vücut → organ → iç dünya → duvar → hücre.
            <Suspense fallback={<ExplorerFallback />}>
              <Explorer route={route} />
            </Suspense>
          ) : route.name === 'timeline' ? (
            <TimelinePage testKey={route.key} />
          ) : route.name === 'mybody' ? (
            <Suspense fallback={<PageFallback />}>
              <MyBodyPage />
            </Suspense>
          ) : route.name === 'organ' ? (
            <Suspense fallback={<PageFallback />}>
              <OrganPage key={`${route.id}/${route.view ?? ''}`} id={route.id} view={route.view} trail={route.trail} />
            </Suspense>
          ) : route.name === 'flow' ? (
            <Suspense fallback={<PageFallback />}>
              <FlowPage key={route.id ?? 'list'} id={route.id} step={route.step} personal={route.personal} />
            </Suspense>
          ) : route.name === 'system' ? (
            <Suspense fallback={<PageFallback />}>
              <SystemPage key={route.id} id={route.id} />
            </Suspense>
          ) : route.name === 'personalOrgan' ? (
            <Suspense fallback={<PageFallback />}>
              <PersonalOrganPage key={route.id} id={route.id} inside={!!route.inside} />
            </Suspense>
          ) : route.name === 'physiology' ? (
            <Suspense fallback={<PageFallback />}>
              <PhysiologyPage key={route.id ?? 'list'} id={route.id} />
            </Suspense>
          ) : route.name === 'brain' ? (
            <Suspense fallback={<PageFallback />}>
              <BrainMapPage key={route.region ?? 'map'} region={route.region} />
            </Suspense>
          ) : route.name === 'simlab' ? (
            <Suspense fallback={<PageFallback />}>
              <SimLabPage id={route.id} scenario={route.scenario} />
            </Suspense>
          ) : route.name === 'anatomylab' ? (
            <Suspense fallback={<PageFallback />}>
              <AnatomyLabPage />
            </Suspense>
          ) : route.name === 'sentence' ? (
            <Suspense fallback={<PageFallback />}>
              <SentencePage key={`${route.file}/${route.n}`} file={route.file} n={route.n} />
            </Suspense>
          ) : (
            <DocumentsPage navigate={navigate} />
          )}
        </AppShell>
      );
  }
}

/** Yeni web sürümü indirildiğinde: kullanıcı istediği an yeniler (kasa yeniden kilitlenir). */
function UpdateNotice() {
  const ready = useSyncExternalStore(subscribeUpdate, updateReady, () => false);
  const { status } = useVault();
  if (!ready) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 md:bottom-6">
      <div className="flex max-w-md items-center gap-3 rounded-2xl border border-accent/40 bg-ink-850 px-4 py-3 text-sm shadow-2xl shadow-black/40">
        <span className="min-w-0 flex-1">
          Uygulamanın yeni sürümü hazır.
          {status.kind === 'unlocked' ? <span className="block text-xs text-fg-muted">Yenileyince kasa kilitlenir; parolanla yeniden açarsın.</span> : null}
        </span>
        <button type="button" className="btn-primary shrink-0 px-3 py-1.5 text-xs" onClick={() => location.reload()}>
          Yenile
        </button>
      </div>
    </div>
  );
}

/** Açılış ekranı: kasa durumu belirlenince (yükleme bitti) çubuk tamamlanır. */
function SplashGate() {
  const { status } = useVault();
  return <Splash ready={status.kind !== 'loading'} />;
}

export function App() {
  return (
    <VaultProvider>
      <Gate />
      <SplashGate />
      <UpdateNotice />
    </VaultProvider>
  );
}
