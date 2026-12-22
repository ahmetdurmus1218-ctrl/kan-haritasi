import type { PlatformAdapter } from '@kh/platform';
import { PassphraseKeyWrapper } from '@kh/vault';

/** Cihazdaki (bulut olmayan) Türkçe ses; liste tarayıcıda geç dolabilir. */
async function localVoice(): Promise<SpeechSynthesisVoice | null> {
  const synth = globalThis.speechSynthesis as SpeechSynthesis | undefined;
  if (!synth) return null;
  if (!synth.getVoices().length)
    await new Promise<void>((done) => {
      const t = setTimeout(done, 700);
      synth.addEventListener('voiceschanged', () => (clearTimeout(t), done()), { once: true });
    });
  return synth.getVoices().find((v) => v.localService && v.lang.toLowerCase().startsWith('tr')) ?? null;
}

/** Web kabuğu: parola + Argon2id, tarayıcı indirmesi, sekme görünürlüğü. */
export const webPlatform: PlatformAdapter = {
  platform: 'web',
  async info() {
    return { platform: 'web', deviceAuth: 'not_applicable' };
  },
  keys: {
    passphrase: (secret) => new PassphraseKeyWrapper(secret),
    device: () => null,
    forget: async () => undefined,
  },
  files: {
    async save(fileName, bytes, mimeType) {
      const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
      try {
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.rel = 'noopener';
        a.style.display = 'none';
        document.body.append(a);
        a.click();
        a.remove();
        return true;
      } finally {
        // İndirme başlasın diye kısa süre sonra bırakılır; çözülmüş veri bellekte kalmaz.
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    },
  },
  speech: {
    async available() {
      return (await localVoice()) !== null;
    },
    async speak(text) {
      const voice = await localVoice();
      if (!voice) return false;
      speechSynthesis.cancel();
      return new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(text);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = 0.95;
        u.onend = () => resolve(true);
        u.onerror = () => resolve(false);
        speechSynthesis.speak(u);
      });
    },
    stop: () => globalThis.speechSynthesis?.cancel(),
  },
  onLifecycle(listener) {
    const handler = () => listener(document.visibilityState === 'hidden' ? 'background' : 'foreground');
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  },
};
