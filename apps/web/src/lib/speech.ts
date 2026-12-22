import { useCallback, useEffect, useRef, useState } from 'react';
import { platform } from '../platform';

const MISSING = 'Telefonunda internetsiz çalışan Türkçe ses yüklü değil. Telefonun ayarlarında “metin okuma” (Metinden konuşmaya) bölümünden Türkçe ses verisini indirirsen buradan dinleyebilirsin.';

/**
 * "Sesli dinle": telefonun kendi, internetsiz Türkçe sesi. Sayfa/adım değişince ya da uygulama arka plana
 * geçince okuma durur. Tarayıcıda uygun ses yoksa düğme hiç görünmez; telefonda nasıl ekleneceği söylenir.
 */
export function useSpeech(key: string) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const turn = useRef(0);
  useEffect(() => {
    let live = true;
    void platform.speech.available().then((v) => live && setAvailable(v));
    return () => {
      live = false;
    };
  }, []);
  const stop = useCallback(() => {
    turn.current++;
    setSpeaking(false);
    platform.speech.stop();
  }, []);
  useEffect(() => {
    setNote(null);
    return () => stop();
  }, [key, stop]);
  useEffect(() => platform.onLifecycle((s) => s === 'background' && stop()), [stop]);
  const speak = useCallback(async (text: string) => {
    if (!text) return;
    // Ses bu arada yüklenmiş olabilir: yeniden sorulur. Beklerken sayfa değişirse eski yazı okunmaz.
    const mine = ++turn.current;
    const ok = await platform.speech.available();
    setAvailable(ok);
    if (turn.current !== mine) return;
    if (!ok) return setNote(MISSING);
    setNote(null);
    setSpeaking(true);
    await platform.speech.speak(text);
    if (turn.current === mine) setSpeaking(false);
  }, []);
  return { shown: available === true || (platform.platform === 'android' && available !== null), speaking, note, speak, stop };
}
