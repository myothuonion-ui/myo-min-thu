
import React from 'react';
import { QuestionData } from '../types';

interface Props {
  data: QuestionData;
}

export const CardSimpleLine: React.FC<Props> = ({ data }) => {
  
  // Helper: Convert (text) into underlined text
  // Reusing logic but styled cleaner for flat design
  const renderWithUnderline = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(\(.*?\))/g);
    return (
        <span>
            {parts.map((part, i) => {
                if (part.startsWith('(') && part.endsWith(')')) {
                    const content = part.slice(1, -1);
                    return (
                        <span key={i} className="inline-block border-b-[8px] border-black pb-1 px-1 font-black mx-2 text-black leading-snug">
                            {content}
                        </span>
                    );
                }
                return <span key={i}>{part}</span>;
            })}
        </span>
    );
  };

  return (
    <div className="flex flex-col h-full w-full bg-white relative font-noto p-0 overflow-hidden">
        
        {/* Top Bar Removed */}

        {/* Question Number - Top Right */}
        {data.question_number && (
            <div className="absolute top-10 right-10">
                <div className="w-[120px] h-[120px] rounded-full border-[6px] border-slate-900 flex items-center justify-center bg-white shadow-sm">
                     <span className="text-[70px] font-black text-slate-900 leading-none pt-2">{data.question_number}</span>
                </div>
            </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col justify-center items-center px-12">
            
            {/* If question text exists, render it big */}
            {data.question_text && (
                 <div className="w-full text-center mb-12">
                    <h2 className="text-[95px] font-bold text-slate-900 leading-[1.4] whitespace-pre-line tracking-tight">
                        {renderWithUnderline(data.question_text)}
                    </h2>
                 </div>
            )}

            {/* Options List - Vertical Stack, No Borders, No Numbers */}
            <div className="w-full flex flex-col gap-16"> 
                {(data.options || []).map((opt) => (
                    <div 
                        key={opt.id} 
                        className="flex items-start justify-start w-full pl-2"
                    >
                        {/* Option Text - Left Aligned, HUGE Font (95px) */}
                        <div className="flex-1 text-left">
                            <span className="text-[95px] font-bold text-slate-900 leading-normal block tracking-tight">
                                <span className="mr-6 bg-slate-900 text-white rounded-full inline-flex items-center justify-center w-[90px] h-[90px] text-[60px] font-black">{opt.id}</span>
                                {renderWithUnderline(opt.text)}
                            </span>
                        </div>
                    </div>
                ))}
            </div>

        </div>

        {/* Bottom Bar (Minimal) */}
        <div className="absolute bottom-0 left-0 w-full h-[12px] bg-slate-200"></div>
    </div>
  );
};
