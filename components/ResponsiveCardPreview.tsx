import React, { useEffect, useRef, useState } from 'react';
import type { FlashcardContent } from '../types';
import { FlashcardCanvas, getFlashcardDimensions } from './FlashcardCanvas';

export const ResponsiveCardPreview: React.FC<{ content: FlashcardContent }> = ({ content }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.34);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const update = () => {
      const { width } = getFlashcardDimensions(content.type);
      setScale(Math.min(0.4, Math.max(0.08, element.clientWidth / width)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [content.type]);

  const { width, height } = getFlashcardDimensions(content.type);
  const estimatedHeight = (content.type === 'reading' || content.type === 'blank' ? Math.max(height, 2250) : height) * scale;

  return (
    <div ref={containerRef} className="mx-auto w-full max-w-[656px] overflow-hidden rounded-2xl bg-white shadow-inner" style={{ height: estimatedHeight }}>
      <div style={{ width, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        <FlashcardCanvas data={content} broadcast={false} />
      </div>
    </div>
  );
};
