import React from 'react';
import { MotivationData } from '../types';

interface Props {
  data: MotivationData;
}

export const CardMotivation: React.FC<Props> = ({ data }) => {
  // Theme based on the provided reference image
  const theme = { 
      bg: 'bg-[#F0FDF9]', // Very light mint/azure
      textKor: 'text-[#064E3B]', // Dark Green for quote
      quoteMark: 'text-[#D1FAE5]', // Pale Mint for Quote marks
      divider: 'bg-[#34D399]', // Green Divider
      vocabHeader: 'text-[#10B981]', // Green Text
  };

  return (
    <div className={`flex flex-col h-full relative p-16 font-noto justify-center items-center overflow-hidden ${theme.bg}`}>
      
      {/* Decorative Quote Mark */}
      <div className={`absolute top-16 left-16 text-[300px] leading-none font-serif ${theme.quoteMark} opacity-80 select-none`}>“</div>

      {/* Main Content Centered */}
      <div className="flex-1 flex flex-col items-center justify-center text-center z-10 w-full gap-16 pt-20">
          
          {/* Korean Quote */}
          <h1 className={`text-[110px] font-bold leading-tight tracking-tight ${theme.textKor} break-words whitespace-pre-line drop-shadow-sm max-w-[90%]`}>
              {data.korean_quote}
          </h1>

          {/* Divider and Vocab Section */}
          <div className="w-full flex flex-col items-center gap-10 mt-10">
              
              {/* Green Divider Bar */}
              <div className={`w-32 h-[8px] rounded-full ${theme.divider}`}></div>

              {/* Title */}
              <h2 className={`text-[32px] font-bold tracking-[0.2em] uppercase ${theme.vocabHeader} mt-4`}>
                  Vocabulary Check
              </h2>

              {/* Vocab Blocks (Meaning Blocks) - Side-by-Side / Wrap Layout */}
              <div className="flex flex-wrap justify-center content-center gap-6 w-full max-w-[95%] mt-2">
                  {(data.vocab_list || []).map((item, idx) => (
                      <div key={idx} className="bg-white rounded-[24px] px-8 py-5 flex items-center justify-center gap-5 shadow-sm border border-emerald-50 shrink-0">
                          {/* Korean Word */}
                          <span className="text-[40px] font-black text-slate-800 leading-none pb-1">
                              {item.word}
                          </span>

                          {/* Divider Pipe */}
                          <span className="text-[35px] text-slate-300 font-light leading-none pb-1">|</span>

                          {/* Myanmar Meaning */}
                          <span className="text-[38px] font-medium text-slate-600 font-padauk leading-none pb-1">
                              {item.meaning}
                          </span>
                      </div>
                  ))}
              </div>
          </div>

      </div>

    </div>
  );
};