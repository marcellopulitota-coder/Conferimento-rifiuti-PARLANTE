
import React, { useState } from 'react';
import type { Rifiuto, Giorno } from '../types';
import { GIORNI } from '../types';
import { TrashIcon, EditIcon, PlusIcon, SaveIcon, UploadIcon } from './icons';

interface ScheduleManagerProps {
  schedule: Rifiuto[];
  onAdd: (rifiuto: Omit<Rifiuto, 'id'>) => void;
  onUpdate: (rifiuto: Rifiuto) => void;
  onDelete: (id: string) => void;
  onSave: () => void;
  onLoad: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

interface ModalState {
  isOpen: boolean;
  rifiuto: Rifiuto | null;
}

export const ScheduleManager: React.FC<ScheduleManagerProps> = ({ schedule, onAdd, onUpdate, onDelete, onSave, onLoad }) => {
  const [modalState, setModalState] = useState<ModalState>({ isOpen: false, rifiuto: null });
  const [formData, setFormData] = useState<{ giorno: Giorno, tipo: string }>({ giorno: 'Lunedì', tipo: '' });

  const availableDays = GIORNI.filter(g => !schedule.some(s => s.giorno === g));

  const openModal = (rifiuto: Rifiuto | null = null) => {
    setModalState({ isOpen: true, rifiuto });
    if (rifiuto) {
      setFormData({ giorno: rifiuto.giorno, tipo: rifiuto.tipo });
    } else {
      if (availableDays.length > 0) {
        setFormData({ giorno: availableDays[0], tipo: '' });
      }
    }
  };

  const closeModal = () => {
    setModalState({ isOpen: false, rifiuto: null });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.tipo.trim() === '') return;

    if (modalState.rifiuto) {
      onUpdate({ ...modalState.rifiuto, ...formData });
    } else {
      onAdd(formData);
    }
    closeModal();
  };

  return (
    <div className="bg-white dark:bg-gray-800 shadow-lg rounded-xl p-6 w-full">
      <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
        <h2 className="text-xl font-bold text-gray-800 dark:text-white">Programma Settimanale</h2>
        <div className="flex items-center space-x-2">
            <input
                type="file"
                id="file-upload"
                className="hidden"
                accept=".json"
                onChange={onLoad}
            />
            <label
                htmlFor="file-upload"
                className="bg-gray-500 hover:bg-gray-600 text-white font-bold py-2 px-4 rounded-full flex items-center transition-colors cursor-pointer"
            >
                <UploadIcon className="h-5 w-5 sm:mr-2" />
                <span className="hidden sm:inline">Carica</span>
            </label>

            <button
                onClick={onSave}
                className="bg-green-500 hover:bg-green-600 text-white font-bold py-2 px-4 rounded-full flex items-center transition-colors"
            >
                <SaveIcon className="h-5 w-5 sm:mr-2" />
                <span className="hidden sm:inline">Salva</span>
            </button>
            <button
            onClick={() => openModal()}
            className="bg-blue-500 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-full flex items-center transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
            disabled={availableDays.length === 0}
            >
            <PlusIcon className="h-5 w-5 sm:mr-2" />
            <span className="hidden sm:inline">Aggiungi</span>
            </button>
        </div>
      </div>
      <div className="space-y-3">
        {schedule.length > 0 ? schedule.sort((a, b) => GIORNI.indexOf(a.giorno) - GIORNI.indexOf(b.giorno)).map(r => (
          <div key={r.id} className="flex items-center justify-between bg-gray-50 dark:bg-gray-700 p-3 rounded-lg">
            <div>
              <p className="font-semibold text-gray-700 dark:text-gray-200">{r.giorno}</p>
              <p className="text-gray-600 dark:text-gray-400">{r.tipo}</p>
            </div>
            <div className="flex space-x-2">
              <button onClick={() => openModal(r)} className="p-2 text-gray-500 hover:text-blue-500 dark:hover:text-blue-400 transition-colors rounded-full"><EditIcon className="h-5 w-5" /></button>
              <button onClick={() => onDelete(r.id)} className="p-2 text-gray-500 hover:text-red-500 dark:hover:text-red-400 transition-colors rounded-full"><TrashIcon className="h-5 w-5" /></button>
            </div>
          </div>
        )) : (
            <p className="text-center text-gray-500 dark:text-gray-400 py-4">Nessun programma inserito. Inizia aggiungendo un giorno di raccolta!</p>
        )}
      </div>

      {modalState.isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-8 w-full max-w-md">
            <h3 className="text-2xl font-bold mb-6 text-gray-800 dark:text-white">{modalState.rifiuto ? 'Modifica Giorno' : 'Aggiungi Giorno'}</h3>
            <form onSubmit={handleSave}>
              <div className="mb-4">
                <label htmlFor="giorno" className="block text-gray-700 dark:text-gray-300 font-semibold mb-2">Giorno</label>
                <select
                  id="giorno"
                  value={formData.giorno}
                  onChange={(e) => setFormData({ ...formData, giorno: e.target.value as Giorno })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={!!modalState.rifiuto}
                >
                  {modalState.rifiuto ? (
                     <option value={modalState.rifiuto.giorno}>{modalState.rifiuto.giorno}</option>
                  ) : (
                     availableDays.map(g => <option key={g} value={g}>{g}</option>)
                  )}
                </select>
              </div>
              <div className="mb-6">
                <label htmlFor="tipo" className="block text-gray-700 dark:text-gray-300 font-semibold mb-2">Tipo di Rifiuto</label>
                <input
                  type="text"
                  id="tipo"
                  value={formData.tipo}
                  onChange={(e) => setFormData({ ...formData, tipo: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Es. Umido, Plastica, Carta..."
                  required
                />
              </div>
              <div className="flex justify-end space-x-4">
                <button type="button" onClick={closeModal} className="px-6 py-2 rounded-lg text-gray-600 dark:text-gray-300 bg-gray-200 dark:bg-gray-600 hover:bg-gray-300 dark:hover:bg-gray-500 transition-colors">Annulla</button>
                <button type="submit" className="px-6 py-2 rounded-lg text-white bg-blue-500 hover:bg-blue-600 transition-colors">Salva</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};