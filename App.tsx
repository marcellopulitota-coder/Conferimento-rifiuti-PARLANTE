import React, { useState, useEffect } from 'react';
import type { Rifiuto } from './types';
import { ScheduleViewer } from './components/ScheduleViewer';
import { ScheduleManager } from './components/ScheduleManager';

const App: React.FC = () => {
  const [schedule, setSchedule] = useState<Rifiuto[]>(() => {
    try {
      const savedSchedule = localStorage.getItem('wasteSchedule');
      return savedSchedule ? JSON.parse(savedSchedule) : [
        { id: '1', giorno: 'Lunedì', tipo: 'Umido e Organico' },
        { id: '2', giorno: 'Martedì', tipo: 'Carta e Cartone' },
        { id: '3', giorno: 'Mercoledì', tipo: 'Plastica e Lattine' },
        { id: '4', giorno: 'Giovedì', tipo: 'Vetro' },
        { id: '5', giorno: 'Venerdì', tipo: 'Indifferenziato' },
      ];
    } catch (error) {
      console.error("Failed to parse schedule from localStorage", error);
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('wasteSchedule', JSON.stringify(schedule));
  }, [schedule]);

  const handleAddRifiuto = (newRifiuto: Omit<Rifiuto, 'id'>) => {
    setSchedule(prev => [...prev, { ...newRifiuto, id: Date.now().toString() }]);
  };

  const handleUpdateRifiuto = (updatedRifiuto: Rifiuto) => {
    setSchedule(prev => prev.map(r => r.id === updatedRifiuto.id ? updatedRifiuto : r));
  };

  const handleDeleteRifiuto = (id: string) => {
    setSchedule(prev => prev.filter(r => r.id !== id));
  };

  const handleSaveSchedule = () => {
    try {
      const dataStr = JSON.stringify(schedule, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'RIFIUTI.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Failed to save schedule", error);
      alert("Errore durante il salvataggio dei dati.");
    }
  };

  const handleLoadSchedule = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result;
        if (typeof text !== 'string') {
          throw new Error("Il contenuto del file non è una stringa.");
        }
        const loadedSchedule: Rifiuto[] = JSON.parse(text);

        if (!Array.isArray(loadedSchedule) || !loadedSchedule.every(item => 'id' in item && 'giorno' in item && 'tipo' in item)) {
          throw new Error("Formato del file non valido.");
        }
        
        setSchedule(loadedSchedule);
        alert("Dati caricati con successo!");
      } catch (error) {
        console.error("Failed to load or parse schedule file", error);
        alert(`Errore: il file selezionato non è valido o è corrotto. Dettagli: ${error instanceof Error ? error.message : String(error)}`);
      } finally {
          event.target.value = '';
      }
    };
    reader.onerror = () => {
        console.error("Failed to read file");
        alert("Errore durante la lettura del file.");
        event.target.value = '';
    }
    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen text-gray-900 dark:text-gray-200 p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto">
        <header className="text-center mb-8">
          <h1 className="text-4xl sm:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-500 to-green-500">
            Assistente Raccolta Rifiuti
          </h1>
          <p className="mt-2 text-lg text-gray-600 dark:text-gray-400">
            Verifica cosa buttare o gestisci il tuo calendario di raccolta.
          </p>
        </header>

        <main className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <ScheduleViewer schedule={schedule} />
          <ScheduleManager
            schedule={schedule}
            onAdd={handleAddRifiuto}
            onUpdate={handleUpdateRifiuto}
            onDelete={handleDeleteRifiuto}
            onSave={handleSaveSchedule}
            onLoad={handleLoadSchedule}
          />
        </main>
        
        <footer className="text-center mt-12 text-sm text-gray-500 dark:text-gray-400">
          <p>&copy; {new Date().getFullYear()} Assistente Raccolta. Realizzato con Gemini.</p>
        </footer>
      </div>
    </div>
  );
};

export default App;