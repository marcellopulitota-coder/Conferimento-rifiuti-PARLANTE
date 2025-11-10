import React, { useState, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveSession, Modality, Type } from '@google/genai';
import type { LiveServerMessage, FunctionDeclaration } from '@google/genai';
// Fix: Import 'decode' utility for base64 decoding in the browser.
import { decode, decodeAudioData, createBlob } from '../utils/audioUtils';
import { MicIcon, StopIcon } from './icons';
import type { Rifiuto } from '../types';

interface ConversationProps {
  schedule: Rifiuto[];
}

type ConversationStatus = 'idle' | 'connecting' | 'listening' | 'error';

const getWasteForDayFunctionDeclaration: FunctionDeclaration = {
  name: 'getWasteForDay',
  description: "Ottiene il tipo di rifiuto da conferire per un dato giorno della settimana.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      giorno: {
        type: Type.STRING,
        description: "Il giorno della settimana, ad es. 'Lunedì', 'Martedì', 'Oggi', 'Domani'."
      }
    },
    required: ['giorno']
  }
};

export const Conversation: React.FC<ConversationProps> = ({ schedule }) => {
  const [status, setStatus] = useState<ConversationStatus>('idle');
  const [transcription, setTranscription] = useState<{ user: string, model: string, final: boolean }[]>([]);
  
  const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const mediaStreamSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  
  const handleStopConversation = useCallback(() => {
    if (sessionPromiseRef.current) {
        sessionPromiseRef.current.then(session => session.close());
        sessionPromiseRef.current = null;
    }
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }
    if (mediaStreamSourceRef.current) {
        mediaStreamSourceRef.current.disconnect();
        mediaStreamSourceRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    if (inputAudioContextRef.current && inputAudioContextRef.current.state !== 'closed') {
      inputAudioContextRef.current.close();
    }
     if (outputAudioContextRef.current && outputAudioContextRef.current.state !== 'closed') {
      outputAudioContextRef.current.close();
    }
    setStatus('idle');
  }, []);

  const handleStartConversation = async () => {
    setStatus('connecting');
    setTranscription([]);
    nextStartTimeRef.current = 0;

    try {
      if (!process.env.API_KEY) {
        throw new Error("API_KEY environment variable not set.");
      }
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

      let currentInputTranscription = "";
      let currentOutputTranscription = "";
      
      sessionPromiseRef.current = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
          systemInstruction: "Sei un'assistente virtuale per la gestione dei rifiuti. Il tuo compito è aiutare l'utente a sapere quale rifiuto conferire. Usa un tono gentile e amichevole. Parla solo italiano. Quando l'utente chiede informazioni su un giorno, utilizza la funzione `getWasteForDay`. Se l'utente saluta, rispondi al saluto in modo amichevole.",
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: [getWasteForDayFunctionDeclaration] }]
        },
        callbacks: {
          onopen: async () => {
              // Fix: Cast window to `any` to allow for `webkitAudioContext` fallback in older browsers.
              inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
              // Fix: Cast window to `any` to allow for `webkitAudioContext` fallback in older browsers.
              outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
              mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
              
              mediaStreamSourceRef.current = inputAudioContextRef.current.createMediaStreamSource(mediaStreamRef.current);
              scriptProcessorRef.current = inputAudioContextRef.current.createScriptProcessor(4096, 1, 1);
              
              scriptProcessorRef.current.onaudioprocess = (audioProcessingEvent) => {
                  const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                  const pcmBlob = createBlob(inputData);
                  if (sessionPromiseRef.current) {
                    sessionPromiseRef.current.then((session) => {
                        session.sendRealtimeInput({ media: pcmBlob });
                    });
                  }
              };
              
              mediaStreamSourceRef.current.connect(scriptProcessorRef.current);
              scriptProcessorRef.current.connect(inputAudioContextRef.current.destination);
              setStatus('listening');
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.inputTranscription) {
                currentInputTranscription += message.serverContent.inputTranscription.text;
                setTranscription(prev => {
                    const newTranscriptions = [...prev];
                    if (newTranscriptions.length === 0 || newTranscriptions[newTranscriptions.length - 1].final) {
                        newTranscriptions.push({ user: currentInputTranscription, model: '', final: false });
                    } else {
                        newTranscriptions[newTranscriptions.length - 1].user = currentInputTranscription;
                    }
                    return newTranscriptions;
                });
            }
            if (message.serverContent?.outputTranscription) {
                currentOutputTranscription += message.serverContent.outputTranscription.text;
                setTranscription(prev => {
                    const newTranscriptions = [...prev];
                    if (newTranscriptions.length > 0) {
                        newTranscriptions[newTranscriptions.length - 1].model = currentOutputTranscription;
                    }
                    return newTranscriptions;
                });
            }
            if (message.serverContent?.turnComplete) {
                setTranscription(prev => prev.map((t, i) => i === prev.length -1 ? {...t, final: true} : t));
                currentInputTranscription = "";
                currentOutputTranscription = "";
            }

            if (message.toolCall) {
                for (const fc of message.toolCall.functionCalls) {
                  if (fc.name === 'getWasteForDay' && fc.args.giorno) {
                    const giornoArg = fc.args.giorno.toLowerCase();
                    const oggi = new Date();
                    const domani = new Date();
                    domani.setDate(oggi.getDate() + 1);

                    const giorniSettimana = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
                    
                    let giornoCercato: string;
                    if (giornoArg === 'oggi') {
                        giornoCercato = giorniSettimana[oggi.getDay()];
                    } else if (giornoArg === 'domani') {
                        giornoCercato = giorniSettimana[domani.getDay()];
                    } else {
                        giornoCercato = giornoArg;
                    }
                    
                    const scheduledDay = schedule.find(r => r.giorno.toLowerCase() === giornoCercato);
                    const result = scheduledDay ? `Per ${scheduledDay.giorno} è previsto il conferimento di: ${scheduledDay.tipo}.` : `Mi dispiace, non ci sono informazioni per ${giornoCercato}.`;

                    if (sessionPromiseRef.current) {
                       sessionPromiseRef.current.then((session) => {
                            session.sendToolResponse({ functionResponses: { id: fc.id, name: fc.name, response: { result } } });
                       });
                    }
                  }
                }
            }

            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio && outputAudioContextRef.current) {
              const audioBuffer = await decodeAudioData(
                // Fix: Use browser-compatible `decode` function instead of Node.js `Buffer`.
                decode(base64Audio),
                outputAudioContextRef.current,
                24000, 1
              );

              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputAudioContextRef.current.currentTime);
              const source = outputAudioContextRef.current.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputAudioContextRef.current.destination);
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
            }
          },
          onerror: (e: ErrorEvent) => {
            console.error(e);
            setStatus('error');
            handleStopConversation();
          },
          onclose: () => {
            setStatus('idle');
          },
        }
      });
    } catch (error) {
      console.error(error);
      setStatus('error');
      handleStopConversation();
    }
  };

  const getStatusText = () => {
    switch (status) {
      case 'idle': return 'Clicca per parlare';
      case 'connecting': return 'Connessione...';
      case 'listening': return 'In ascolto... Parla ora!';
      case 'error': return 'Errore. Riprova.';
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 shadow-lg rounded-xl p-6 w-full flex flex-col items-center">
      <h2 className="text-xl font-bold text-gray-800 dark:text-white mb-4">Assistente Vocale</h2>
      <div className="relative mb-4">
        <button
          onClick={status === 'listening' || status === 'connecting' ? handleStopConversation : handleStartConversation}
          className={`relative w-24 h-24 rounded-full flex items-center justify-center transition-all duration-300 ${
            status === 'listening' ? 'bg-red-500 hover:bg-red-600' : 'bg-blue-500 hover:bg-blue-600'
          }`}
          aria-label={status === 'listening' ? 'Ferma conversazione' : 'Inizia conversazione'}
        >
          {status === 'listening' && <div className="absolute inset-0 rounded-full bg-red-400 animate-ping"></div>}
          {status === 'connecting' && <div className="absolute inset-0 rounded-full bg-blue-400 animate-ping"></div>}
          <div className="relative text-white">
            {status === 'listening' || status === 'connecting' ? <StopIcon className="h-10 w-10" /> : <MicIcon className="h-10 w-10" />}
          </div>
        </button>
      </div>
      <p className="text-gray-600 dark:text-gray-400 mb-4 h-6">{getStatusText()}</p>
      <div className="w-full h-48 bg-gray-50 dark:bg-gray-700 rounded-lg p-3 overflow-y-auto space-y-2">
        {transcription.map((t, i) => (
            <div key={i}>
                <p className="text-sm text-gray-500 dark:text-gray-400"><strong>Tu:</strong> {t.user}</p>
                {t.model && <p className="text-sm text-blue-600 dark:text-blue-400"><strong>Assistente:</strong> {t.model}</p>}
            </div>
        ))}
        {transcription.length === 0 && (
            <p className="text-center text-gray-400 dark:text-gray-500 pt-16">La conversazione apparirà qui.</p>
        )}
      </div>
    </div>
  );
};
