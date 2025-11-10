import React, { useState, useMemo, useRef, useEffect } from 'react';
import { GoogleGenAI, Modality } from '@google/genai';
import type { Rifiuto, Giorno } from '../types';
import { GIORNI } from '../types';
import { decode, decodeAudioData } from '../utils/audioUtils';
import { SpeakerIcon, LoadingSpinner } from './icons';

interface ScheduleViewerProps {
  schedule: Rifiuto[];
}

const getDayName = (date: Date): Giorno => {
    const dayIndex = (date.getDay() + 6) % 7;
    return GIORNI[dayIndex];
};

export const ScheduleViewer: React.FC<ScheduleViewerProps> = ({ schedule }) => {
  const [selectedDay, setSelectedDay] = useState<Giorno | null>(null);
  const [audioStatus, setAudioStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    // Cleanup audio context and source on component unmount
    return () => {
        if (audioSourceRef.current) {
            audioSourceRef.current.stop();
        }
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
            audioContextRef.current.close();
        }
    };
  }, []);

  const speak = async (text: string) => {
    if (!text) return;
    
    // Stop any currently playing audio
    if (audioSourceRef.current) {
        audioSourceRef.current.onended = null;
        audioSourceRef.current.stop();
        audioSourceRef.current = null;
    }

    setAudioStatus('loading');
    try {
      if (!process.env.API_KEY) {
        console.error("API_KEY environment variable not set.");
        setAudioStatus('idle');
        return;
      }
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });
      
      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (base64Audio) {
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
          audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        }
        const ctx = audioContextRef.current;
        const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
        const source = ctx.createBufferSource();
        audioSourceRef.current = source;
        source.buffer = audioBuffer;
        source.connect(ctx.destination);
        
        source.onended = () => {
            setAudioStatus('idle');
            audioSourceRef.current = null;
        };
        
        source.start();
        setAudioStatus('playing');
      } else {
        setAudioStatus('idle');
      }
    } catch (error) {
      console.error("Error generating speech:", error);
      setAudioStatus('idle');
    }
  };

  const today = useMemo(() => getDayName(new Date()), []);
  const tomorrow = useMemo(() => {
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    return getDayName(tomorrowDate);
  }, []);

  const selectedWaste = useMemo(() => {
    if (!selectedDay) return null;
    return schedule.find(r => r.giorno === selectedDay) || null;
  }, [selectedDay, schedule]);

  const handleSelectDay = (day: Giorno) => {
    setSelectedDay(day);
    const waste = schedule.find(r => r.giorno === day);
    const textToSpeak = waste 
      ? `Per ${day} è previsto il conferimento di ${waste.tipo}.` 
      : `Per ${day} non è prevista nessuna raccolta.`;
    speak(textToSpeak);
  };

  return (
    <div className="bg-white dark:bg-gray-800 shadow-lg rounded-xl p-6 w-full flex flex-col items-center">
      <h2 className="text-xl font-bold text-gray-800 dark:text-white mb-4">Verifica Raccolta</h2>
      
      <div className="grid grid-cols-2 gap-3 mb-4 w-full">
         <button
          onClick={() => handleSelectDay(today)}
          className={`w-full text-white font-bold py-3 px-4 rounded-lg transition-colors ${
            selectedDay === today ? 'bg-green-600' : 'bg-green-500 hover:bg-green-600'
          }`}
        >
          Oggi ({today})
        </button>
        <button
          onClick={() => handleSelectDay(tomorrow)}
          className={`w-full text-white font-bold py-3 px-4 rounded-lg transition-colors ${
            selectedDay === tomorrow ? 'bg-indigo-600' : 'bg-indigo-500 hover:bg-indigo-600'
          }`}
        >
          Domani ({tomorrow})
        </button>
      </div>

      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">Oppure seleziona un giorno:</p>
      
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-6 w-full">
        {GIORNI.map(giorno => (
          <button
            key={giorno}
            onClick={() => handleSelectDay(giorno)}
            className={`font-semibold py-2 px-3 rounded-md transition-colors text-sm ${
              selectedDay === giorno
                ? 'bg-blue-500 text-white'
                : 'bg-gray-200 dark:bg-gray-700 hover:bg-blue-200 dark:hover:bg-gray-600'
            }`}
          >
            {giorno}
          </button>
        ))}
      </div>

      <div className="w-full h-28 bg-gray-50 dark:bg-gray-700 rounded-lg p-4 flex items-center justify-center text-center relative">
        {selectedDay ? (
          <>
            <div>
              <p className="font-bold text-lg text-gray-800 dark:text-white mb-1">{selectedDay}</p>
              {selectedWaste ? (
                <p className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-500 to-green-500">
                  {selectedWaste.tipo}
                </p>
              ) : (
                <p className="text-gray-500 dark:text-gray-400">Nessuna raccolta programmata.</p>
              )}
            </div>
            <button
                onClick={() => {
                  const textToSpeak = selectedWaste
                    ? `Per ${selectedDay} è previsto il conferimento di ${selectedWaste.tipo}.`
                    : `Per ${selectedDay} non è prevista nessuna raccolta.`;
                  speak(textToSpeak);
                }}
                className="absolute top-2 right-2 p-2 text-gray-500 hover:text-blue-500 dark:hover:text-blue-400 rounded-full disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
                disabled={audioStatus === 'loading'}
                aria-label="Ascolta la descrizione"
            >
                {audioStatus === 'loading' ? 
                    <LoadingSpinner className="h-6 w-6" /> : 
                    <SpeakerIcon className="h-6 w-6" />
                }
            </button>
          </>
        ) : (
          <p className="text-gray-500 dark:text-gray-400">Seleziona un giorno per vedere cosa conferire.</p>
        )}
      </div>
    </div>
  );
};