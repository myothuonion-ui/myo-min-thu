
import React, { forwardRef, useState, useLayoutEffect, useEffect, useRef } from 'react';
import { FlashcardContent } from '../types';
import { CardVocabulary } from './CardVocabulary';
import { CardGrammar } from './CardGrammar';
import { CardQuestion } from './CardQuestion';
import { CardMultiMeaning } from './CardMultiMeaning';
import { CardMotivation } from './CardMotivation';
import { CardExplanation } from './CardExplanation';
import { CardTraditional } from './CardTraditional';
import { CardExplainLine } from './CardExplainLine';
import { CardSimpleLine } from './CardSimpleLine';
import { CardQuizWord } from './CardQuizWord';
import { CardGrammarComparison } from './CardGrammarComparison';
import { CardImageEnhance } from './CardImageEnhance';
import { CardListening } from './CardListening';

interface Props {
  data: FlashcardContent;
  page?: number;
}

export const FlashcardCanvas = forwardRef<HTMLDivElement, Props>(({ data, page }, ref) => {
  const [measuredHeight, setMeasuredHeight] = useState<number | null>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
      window.dispatchEvent(new CustomEvent<FlashcardContent>('topik:generated-content', { detail: data }));
  }, [data]);

  useLayoutEffect(() => {
      setMeasuredHeight(null);
      if (data.type === 'reading' || data.type === 'blank') {
          const timer = setTimeout(() => {
              if (innerRef.current) {
                  setMeasuredHeight(innerRef.current.scrollHeight);
              }
          }, 100);
          return () => clearTimeout(timer);
      }
      setMeasuredHeight(null);
  }, [data]);

  let width = 1640;
  let height = 1900;

  if (data.type === 'vocab') {
      height = 2048;
  } else if (data.type === 'multi_meaning') {
      height = 2100;
  } else if (data.type === 'grammar') {
      height = 2100;
  } else if (data.type === 'motivation') {
      height = 1900;
  } else if (data.type === 'explanation') {
      height = 2300;
  } else if (data.type === 'explain_line') {
      width = 1080;
      height = 1600;
  } else if (data.type === 'line') {
      height = 1450;
  } else if (data.type === 'traditional') {
      height = 2048;
  } else if (data.type === 'simple_line' || data.type === 'quiz_word' || data.type === 'image_enhance') {
      width = 1920;
      height = 1080;
  } else if (data.type === 'grammar_comparison') {
      height = 2048;
  } else if (data.type === 'listening') {
      width = 1640;
      height = 2048;
  }

  let bgStyle = '#ffffff';
  switch(data.type) {
      case 'grammar': bgStyle = '#cceac1'; break;
      case 'blank':
      case 'reading': bgStyle = '#cceac1'; break;
      case 'listening': bgStyle = '#ffffff'; break;
      case 'line': bgStyle = '#f1f5f9'; break;
      case 'multi_meaning': bgStyle = '#fff1f2'; break;
      case 'explanation': bgStyle = '#f8fafc'; break;
      case 'explain_line': bgStyle = '#cceac1'; break;
      case 'motivation': bgStyle = 'transparent'; break;
      case 'traditional': bgStyle = '#cceac1'; break;
      case 'simple_line': bgStyle = '#ffffff'; break;
      case 'quiz_word': bgStyle = '#ffffff'; break;
      case 'grammar_comparison': bgStyle = '#f8fafc'; break;
      case 'image_enhance': bgStyle = '#f8fafc'; break;
      default: bgStyle = '#ffffff';
  }

  const renderCard = () => {
      switch (data.type) {
          case 'vocab': return <CardVocabulary data={data} />;
          case 'grammar': return <CardGrammar data={data} page={page || 1} />;
          case 'blank':
          case 'reading':
          case 'line': return <CardQuestion data={data as any} />;
          case 'listening': return <CardListening data={data} />;
          case 'multi_meaning': return <CardMultiMeaning data={data} />;
          case 'motivation': return <CardMotivation data={data} />;
          case 'explanation': return <CardExplanation data={data} />;
          case 'traditional': return <CardTraditional data={data} />;
          case 'explain_line': return <CardExplainLine data={data} />;
          case 'simple_line': return <CardSimpleLine data={data as any} />;
          case 'quiz_word': return <CardQuizWord data={data} />;
          case 'grammar_comparison': return <CardGrammarComparison data={data} />;
          case 'image_enhance': return <CardImageEnhance data={data} />;
          default: return null;
      }
  };

  return (
    <div
      ref={ref}
      id={`capture-target-${page || 1}`}
      className={`bg-white text-gray-800 relative shadow-2xl overflow-hidden box-border flex flex-col shrink-0 ${data.type === 'reading' ? 'min-h-[1900px]' : ''}`}
      style={{
        width: `${width}px`,
        height: (data.type === 'reading' || data.type === 'blank') ? (measuredHeight ? `${Math.max(height, measuredHeight)}px` : 'auto') : `${height}px`,
        fontFeatureSettings: '"pnum" on, "lnum" on',
        background: bgStyle
      }}
    >
      {data.logo && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[60] pointer-events-none select-none">
              <div
                  className="w-[420px] h-[420px] flex items-center justify-center overflow-hidden"
                  style={{
                      transform: `scale(${data.logo_settings?.scale || 1})`,
                      borderRadius: `${data.logo_settings?.radius ?? 50}%`
                    }}
              >
                  <img
                      src={`data:image/png;base64,${data.logo}`}
                      alt="Watermark"
                      className="w-full h-full object-cover"
                      style={{ opacity: data.logo_settings?.opacity || 0.2 }}
                  />
              </div>
          </div>
      )}

      <div ref={innerRef} className="w-full h-full flex flex-col">
          {renderCard()}
      </div>
    </div>
  );
});

FlashcardCanvas.displayName = 'FlashcardCanvas';
