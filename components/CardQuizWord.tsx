
import React from 'react';
import { QuizWordData } from '../types';

interface Props {
  data: QuizWordData;
}

export const CardQuizWord: React.FC<Props> = ({ data }) => {
  return (
    <div className="flex flex-col h-full w-full bg-white relative font-noto overflow-hidden p-10">
        
        {/* 1. Header Instruction - Fixed Height - INCREASED FONT SIZE */}
        <div className="mb-6 shrink-0">
            <h2 className="text-[65px] font-bold text-slate-900 leading-tight">
                {data.instruction || "3. 빈칸에 들어갈 가장 알맞은 것을 고르십시오."}
            </h2>
        </div>

        {/* 2. Main Visual Box (White box with Border) */}
        {/* flex-1 allows it to fill all remaining vertical space */}
        <div className="flex-1 border-[5px] border-slate-800 flex items-center justify-between p-10 gap-10 bg-white mb-8 min-h-0">
            
            {/* Left Image Section - Smaller Size via Padding */}
            {/* Added p-16 to constrain image size */}
            <div className="flex-1 h-full flex items-center justify-center relative p-16">
                 {data.image ? (
                     <img 
                        src={`data:image/png;base64,${data.image}`} 
                        alt="Quiz Visual" 
                        className="w-full h-full object-contain"
                     />
                 ) : (
                     <div className="w-full h-full bg-red-50/50 flex flex-col items-center justify-center text-center p-8 border-2 border-dashed border-red-200 rounded-xl">
                         <span className="text-red-500 text-6xl mb-4">⚠️</span>
                         <span className="text-red-800 text-3xl font-bold mb-2">Image Generation Skipped</span>
                         <span className="text-red-600 text-2xl">{data.image_error || "No Image Available"}</span>
                     </div>
                 )}
            </div>

            {/* Right Puzzle Section - Fixed Width relative to boxes */}
            <div className="flex items-center gap-5 shrink-0">
                {(data.puzzle_chars || []).map((char, index) => {
                    const isBlank = char === "";
                    return (
                        <div 
                            key={index} 
                            className={`
                                w-[200px] h-[200px] flex items-center justify-center border-[6px] 
                                ${isBlank ? 'border-slate-800 bg-white' : 'border-slate-800 bg-white'}
                            `}
                        >
                            <span className="text-[120px] font-bold text-slate-900 leading-none pb-4">
                                {char}
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>

        {/* 3. Options List - Horizontal Row with Bigger Fonts */}
        <div className="shrink-0 flex items-center pb-4">
             <div className="flex flex-row w-full justify-start gap-32 pl-12">
                 {(data.options || []).map((opt) => (
                     <div key={opt.id} className="flex items-center gap-6">
                         {/* Circle Number - Increased Size */}
                         <div className="w-[80px] h-[80px] rounded-full border-[5px] border-slate-900 flex items-center justify-center shadow-sm">
                             <span className="text-[42px] font-bold text-slate-900 pt-1">{opt.id}</span>
                         </div>
                         {/* Text - Increased Font Size */}
                         <span className="text-[85px] font-bold text-slate-900 pt-1 leading-none">{opt.text}</span>
                     </div>
                 ))}
             </div>
        </div>
    </div>
  );
};
