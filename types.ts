
export const GIORNI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'] as const;

export type Giorno = typeof GIORNI[number];

export interface Rifiuto {
  id: string;
  giorno: Giorno;
  tipo: string;
}
