import { createStore, useStore } from './store';

export interface Notice {
  id: number;
  tone: 'done' | 'problem' | 'ask';
  text: string;
  actions?: { label: string; run: () => void }[];
}

const notice = createStore<Notice | null>(null);
let ids = 0;

export const useNotice = () => useStore(notice);

/** One message at a time. A new one takes the place of the last. */
export const tell = (next: Omit<Notice, 'id'>) => notice.set({ ...next, id: ++ids });
export const tellProblem = (text: string) => tell({ tone: 'problem', text });
export const clearNotice = (id?: number) => notice.set((now) => (id === undefined || now?.id === id ? null : now));
