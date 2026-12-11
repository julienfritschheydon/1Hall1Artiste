/**
 * Hook audio « Voix de Pierre » :
 * 1. Joue un ou plusieurs fichiers MP3 pré-générés en séquence (/audio/rallye/<clipId>.mp3)
 *    s'ils figurent tous dans le manifest.
 * 2. Bascule automatiquement sur window.speechSynthesis (fr-FR, débit 0.95 adapté aux 6–7 ans).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { RALLYE_STATIC_AUDIO_CLIPS } from '@/data/rallyeAudioManifest';
import { getImagePath } from '@/utils/imagePaths';

const SPEECH_RATE_KIDS = 0.95;

export function usePierreVoice() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);

  const stop = useCallback(() => {
    cancelledRef.current = true;
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (audioRef.current) {
      try {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // ignore audio stop errors
      }
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel errors
      }
    }
    setIsSpeaking(false);
  }, []);

  const speakWithSynthesis = useCallback((text: string) => {
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    ) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'fr-FR';
        utterance.rate = SPEECH_RATE_KIDS;
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);
        return;
      } catch {
        // fallback below
      }
    }
    setIsSpeaking(true);
    fallbackTimerRef.current = window.setTimeout(() => {
      setIsSpeaking(false);
      fallbackTimerRef.current = null;
    }, 1500);
  }, []);

  const speak = useCallback(
    (text: string, clipIds?: string | string[]) => {
      if (isSpeaking) {
        stop();
        return;
      }
      stop();
      cancelledRef.current = false;

      const list = Array.isArray(clipIds) ? clipIds : clipIds ? [clipIds] : [];
      const canPlayStatic =
        list.length > 0 &&
        typeof Audio !== 'undefined' &&
        list.every((id) => RALLYE_STATIC_AUDIO_CLIPS.has(id));

      if (canPlayStatic) {
        const playAt = (index: number) => {
          if (cancelledRef.current) return;
          if (index >= list.length) {
            audioRef.current = null;
            setIsSpeaking(false);
            return;
          }
          const audio = new Audio(getImagePath(`/audio/rallye/${list[index]}.mp3`));
          audioRef.current = audio;
          audio.onended = () => playAt(index + 1);
          audio.onerror = () => {
            audioRef.current = null;
            if (!cancelledRef.current) speakWithSynthesis(text);
          };
          setIsSpeaking(true);
          audio.play().catch(() => {
            audioRef.current = null;
            if (!cancelledRef.current) speakWithSynthesis(text);
          });
        };
        playAt(0);
        return;
      }

      speakWithSynthesis(text);
    },
    [isSpeaking, stop, speakWithSynthesis]
  );

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    isSpeaking,
    speak,
    stop,
  };
}
