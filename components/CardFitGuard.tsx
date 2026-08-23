import React, { useEffect, useRef, useState } from 'react';
import type { FlashcardContent } from '../types';
import { FlashcardCanvas, getFlashcardDimensions } from './FlashcardCanvas';

export type CardFitState = 'checking' | 'fits' | 'extended' | 'overflow';

interface CardFitGuardProps {
  content: FlashcardContent;
  onChange?: (state: CardFitState) => void;
  compact?: boolean;
}

export const CardFitGuard: React.FC<CardFitGuardProps> = ({ content, onChange, compact = false }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<CardFitState>('checking');

  useEffect(() => {
    let cancelled = false;
    setState('checking');
    onChange?.('checking');

    const measure = async () => {
      try { await document.fonts?.ready; } catch {}
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      await new Promise<void>((resolve) => window.setTimeout(resolve, 140));
      if (cancelled || !cardRef.current) return;

      const root = cardRef.current;
      const rootRect = root.getBoundingClientRect();
      const tolerance = 4;
      let clipped = root.scrollWidth > root.clientWidth + tolerance || root.scrollHeight > root.clientHeight + tolerance;
      const nodes = Array.from(root.querySelectorAll('*')) as HTMLElement[];
      for (const node of nodes) {
        const style = window.getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = node.getBoundingClientRect();
        if (rect.right > rootRect.right + tolerance || rect.bottom > rootRect.bottom + tolerance || rect.left < rootRect.left - tolerance) {
          clipped = true;
          break;
        }
      }

      const standard = getFlashcardDimensions(content.type);
      const extended = (content.type === 'reading' || content.type === 'blank') && root.clientHeight > standard.height + tolerance;
      const next: CardFitState = clipped ? 'overflow' : extended ? 'extended' : 'fits';
      setState(next);
      onChange?.(next);
    };
    measure();
    return () => { cancelled = true; };
  }, [content, onChange]);

  const appearance = state === 'overflow'
    ? 'border-rose-200 bg-rose-50 text-rose-700'
    : state === 'extended'
      ? 'border-amber-200 bg-amber-50 text-amber-800'
      : state === 'fits'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
        : 'border-slate-200 bg-slate-50 text-slate-500';
  const label = state === 'overflow'
    ? 'Text is outside the card — shorten it before final export.'
    : state === 'extended'
      ? 'All text is visible; this reading card is longer than the standard height.'
      : state === 'fits'
        ? 'Card fit passed — no clipped text detected.'
        : 'Checking the real output size…';

  return (
    <>
      <div className={`rounded-xl border px-3 py-2 text-xs font-extrabold ${appearance}`}>{compact ? label.split('—')[0].trim() : label}</div>
      <div aria-hidden="true" style={{ position: 'fixed', left: '-12000px', top: 0, visibility: 'hidden', pointerEvents: 'none' }}>
        <FlashcardCanvas ref={cardRef} data={content} broadcast={false} />
      </div>
    </>
  );
};
