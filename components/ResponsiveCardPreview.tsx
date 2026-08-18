import React, { useEffect, useRef, useState } from 'react';
import type { FlashcardContent } from '../types';
import { FlashcardCanvas } from './FlashcardCanvas';

export const ResponsiveCardPreview: React.FC<{ content: FlashcardContent }> = ({ content }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.34);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const update = () => setScale(Math.min(0.4, Math.max(0.12, element.clientWidth / 1640)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const estimatedHeight = (content.type === 'reading' || content.type === 'blank' ? 2250 : 1900) * scale;

  return (
    <div ref={containerRef} className="mx-auto w-full max-w-[656px] overflow-hidden rounded-2xl bg-white shadow-inner" style={{ height: estimatedHeight }}>
      <div style={{ width: 1640, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        <FlashcardCanvas data={content} />
      </div>
    </div>
  );
};
