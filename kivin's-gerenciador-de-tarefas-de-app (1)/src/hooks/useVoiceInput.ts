import {useCallback, useEffect, useRef, useState} from 'react';
import {transcribeAudioWithAI} from '../utils/aiTasks';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
  onerror: ((event: {error: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface UseVoiceInputOptions {
  onTranscript: (text: string) => void;
  onInterim?: (text: string) => void;
}

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler os dados do áudio gravado.'));
    reader.readAsDataURL(blob);
  });
}

function mapMicErrorToPortuguese(err: unknown): string {
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as {name: string}).name);
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'Permissão de microfone bloqueada. Libere o microfone nas configurações do navegador/app e tente de novo.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'Nenhum microfone encontrado neste aparelho.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'O microfone está sendo usado por outro aplicativo no momento.';
    }
  }
  return err instanceof Error && err.message
    ? err.message
    : 'Não foi possível acessar o microfone. Você pode digitar seu pedido.';
}

export function useVoiceInput({onTranscript, onInterim}: UseVoiceInputOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const cancelledRef = useRef(false);

  const cleanupMedia = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
  }, []);

  const cancelVoice = useCallback(() => {
    cancelledRef.current = true;
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    cleanupMedia();
    setIsRecording(false);
    setIsTranscribing(false);
    setRecordingSeconds(0);
  }, [cleanupMedia]);

  useEffect(() => {
    return () => {
      cancelVoice();
    };
  }, [cancelVoice]);

  const startSpeechFallback = useCallback(() => {
    const w = window as unknown as Record<string, new () => SpeechRecognitionInstance>;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) return false;

    try {
      const rec = new SpeechRec();
      rec.lang = 'pt-BR';
      rec.interimResults = true;
      rec.continuous = false;

      let latestTranscript = '';

      rec.onresult = (event) => {
        let text = '';
        for (let i = 0; i < event.results.length; i++) {
          text += event.results[i][0]?.transcript ?? '';
        }
        latestTranscript = text.trim();
        if (latestTranscript && onInterim) {
          onInterim(latestTranscript);
        }
      };

      rec.onerror = () => {
        setIsRecording(false);
        setVoiceError('Não foi possível captar o áudio pelo reconhecimento de voz. Tente novamente ou digite.');
      };

      rec.onend = () => {
        setIsRecording(false);
        speechRecRef.current = null;
        if (!cancelledRef.current && latestTranscript) {
          onTranscript(latestTranscript);
        }
      };

      cancelledRef.current = false;
      speechRecRef.current = rec;
      setVoiceError('');
      setIsRecording(true);
      rec.start();
      return true;
    } catch {
      return false;
    }
  }, [onInterim, onTranscript]);

  const startVoice = useCallback(async () => {
    if (isTranscribing) return;
    setVoiceError('');
    cancelledRef.current = false;

    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (offline) {
      const startedSpeech = startSpeechFallback();
      if (!startedSpeech) {
        setVoiceError(
          'Você está sem internet e este navegador não suporta ditado offline. Digite seu pedido abaixo.'
        );
      }
      return;
    }

    const canRecordMedia =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';

    if (!canRecordMedia) {
      const startedSpeech = startSpeechFallback();
      if (!startedSpeech) {
        setVoiceError(
          'Seu navegador não liberou gravação de áudio neste endereço. Tente no Chrome do Android ou digite seu pedido.'
        );
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;

      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, {mimeType})
        : new MediaRecorder(stream);

      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        cleanupMedia();
        setIsRecording(false);
        setRecordingSeconds(0);
        setVoiceError('Erro durante a gravação do áudio. Tente novamente.');
      };

      recorder.onstop = async () => {
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, {type: recordedMime});
        cleanupMedia();
        setIsRecording(false);
        setRecordingSeconds(0);

        if (cancelledRef.current) return;
        if (blob.size < 400) {
          setVoiceError('Áudio muito curto. Segure ou fale por pelo menos 1 segundo.');
          return;
        }

        setIsTranscribing(true);
        try {
          const base64 = await blobToBase64(blob);
          const transcript = await transcribeAudioWithAI(base64, recordedMime);
          if (!cancelledRef.current && transcript) {
            onTranscript(transcript);
          }
        } catch (err) {
          if (!cancelledRef.current) {
            setVoiceError(
              err instanceof Error
                ? err.message
                : 'Não foi possível transcrever seu áudio.'
            );
          }
        } finally {
          if (!cancelledRef.current) {
            setIsTranscribing(false);
          }
        }
      };

      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 59) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
              mediaRecorderRef.current.stop();
            }
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      cleanupMedia();
      setIsRecording(false);
      // Tenta Web Speech como última alternativa antes de mostrar erro
      const startedSpeech = startSpeechFallback();
      if (!startedSpeech) {
        setVoiceError(mapMicErrorToPortuguese(err));
      }
    }
  }, [cleanupMedia, isTranscribing, onTranscript, startSpeechFallback]);

  const stopVoice = useCallback(() => {
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      setIsRecording(false);
      return;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupMedia();
        setIsRecording(false);
      }
    }
  }, [cleanupMedia]);

  const toggleVoice = useCallback(() => {
    if (isRecording) {
      stopVoice();
    } else {
      void startVoice();
    }
  }, [isRecording, startVoice, stopVoice]);

  return {
    isRecording,
    isTranscribing,
    recordingSeconds,
    voiceError,
    clearVoiceError: () => setVoiceError(''),
    toggleVoice,
    cancelVoice,
  };
}
