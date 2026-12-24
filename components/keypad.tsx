'use client';

import { useEffect, useState } from 'react';
import { Icon } from './ui';

/** True on phones and tablets, where the app shows its own number pad and keeps the system keyboard down. */
export function useTouch() {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(pointer: coarse)');
    const set = () => setTouch(q.matches);
    set();
    q.addEventListener('change', set);
    return () => q.removeEventListener('change', set);
  }, []);
  return touch;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'erase'];

/** Works on whichever amount field has focus. Holding the pointer down never takes that focus away. */
export function Keypad({ onKey, decimals = true }: { onKey: (k: string) => void; decimals?: boolean }) {
  return (
    <div role="group" aria-label="Number pad" className="grid grid-cols-3 select-none touch-manipulation">
      {KEYS.map((k) => (
        <button key={k} type="button" tabIndex={-1} disabled={k === '.' && !decimals}
          aria-label={k === '.' ? 'Decimal point' : k === 'erase' ? 'Delete' : k}
          onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => onKey(k)}
          className="h-[clamp(42px,6.2dvh,52px)] rounded-2xl grid place-items-center font-display text-[25px] font-semibold active:bg-hair disabled:opacity-0">
          {k === 'erase' ? <Icon name="erase" size={24} stroke={2} /> : k === '.' ? '·' : k}
        </button>
      ))}
    </div>
  );
}
