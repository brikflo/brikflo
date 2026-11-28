'use client';
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';

type SavedCtx = { saved: string[]; toggle: (id: string) => void; isSaved: (id: string) => boolean; count: number };
const Ctx = createContext<SavedCtx>({ saved: [], toggle: () => {}, isSaved: () => false, count: 0 });

export function SavedProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => {
    try { setSaved(JSON.parse(localStorage.getItem('brikflo-saved') || '[]')); } catch {}
  }, []);
  const toggle = (id: string) => {
    setSaved((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { localStorage.setItem('brikflo-saved', JSON.stringify(next)); } catch {}
      return next;
    });
  };
  return <Ctx.Provider value={{ saved, toggle, isSaved: (id) => saved.includes(id), count: saved.length }}>{children}</Ctx.Provider>;
}
export const useSaved = () => useContext(Ctx);
