
import React from 'react';
import { GrammarComparisonData } from '../types';
import { CheckIcon, XMarkIcon } from '@heroicons/react/24/solid';

interface Props {
  data: GrammarComparisonData;
}

export const CardGrammarComparison: React.FC<Props> = ({ data }) => {
  return (
    <div className="flex flex-col h-full w-full font-noto bg-slate-50 p-6 overflow-hidden relative">
        
        {/* Header Badge */}
        <div className="absolute top-0 left-0 z-30 pt-6 pl-8">
             <span className="bg-slate-900 text-white text-[28px] font-bold px-8 py-3 rounded-br-[40px] rounded-tl-[10px] shadow-xl tracking-wider font-noto border-2 border-white/20">
                Grammar VS
             </span>
        </div>

        {/* 1. Main Title Area */}
        <div className="flex flex-col items-center mt-16 mb-12">
            <h1 className="text-[90px] leading-tight font-black text-slate-900 tracking-tighter drop-shadow-sm text-center">
                {data.grammar1} <span className="text-rose-500 font-serif italic mx-4">vs</span> {data.grammar2}
            </h1>
        </div>

        {/* 2. Comparison Table */}
        <div className="mx-4 mb-8 overflow-hidden rounded-[30px] border-[4px] border-slate-200 shadow-sm bg-white shrink-0">
            {/* Header */}
            <div className="flex bg-slate-100 border-b-[4px] border-slate-200">
                <div className="w-[20%] p-4 flex items-center justify-center border-r-[4px] border-slate-200 bg-slate-200">
                    <span className="text-[30px] font-black text-slate-600 font-padauk">အကြောင်းအရာ</span>
                </div>
                <div className="w-[40%] p-4 flex items-center justify-center border-r-[4px] border-slate-200">
                    <span className="text-[35px] font-black text-blue-700">{data.grammar1}</span>
                </div>
                <div className="w-[40%] p-4 flex items-center justify-center">
                    <span className="text-[35px] font-black text-rose-600">{data.grammar2}</span>
                </div>
            </div>
            
            {/* Rows - Defensive Check */}
            {(data.comparison_table || []).map((row, idx) => (
                <div key={idx} className="flex border-b-[2px] border-slate-100 last:border-0">
                    <div className="w-[20%] p-4 flex items-center justify-center border-r-[4px] border-slate-200 bg-slate-50">
                        <span className="text-[28px] font-bold text-slate-500 font-padauk text-center">{row.feature}</span>
                    </div>
                    <div className="w-[40%] p-5 flex items-center justify-center border-r-[4px] border-slate-200">
                        <span className="text-[32px] font-bold text-slate-800 font-padauk text-center leading-snug">{row.g1}</span>
                    </div>
                    <div className="w-[40%] p-5 flex items-center justify-center">
                        <span className="text-[32px] font-bold text-slate-800 font-padauk text-center leading-snug">{row.g2}</span>
                    </div>
                </div>
            ))}
        </div>

        {/* 3. Differences & Examples - STACKED VERTICALLY (flex-col) */}
        <div className="flex-1 flex flex-col gap-6 mx-4 min-h-0 pb-4">
            
            {/* Top: Key Differences (Golden Rules) - Width Full - Defensive Check */}
            <div className="w-full flex flex-col gap-4 bg-amber-50 rounded-[30px] p-6 border-[3px] border-amber-200 shrink-0">
                 <div className="flex items-center gap-2 mb-2 border-b-2 border-amber-200 pb-2">
                     <span className="text-3xl">🔑</span>
                     <h3 className="text-[32px] font-bold text-amber-800 font-padauk">ကွာခြားချက်များ</h3>
                 </div>
                 <ul className="flex flex-col gap-3">
                     {(data.key_differences || []).map((diff, i) => (
                         <li key={i} className="flex gap-3">
                             <div className="mt-3 w-3 h-3 rounded-full bg-amber-500 shrink-0"></div>
                             <span className="text-[30px] text-slate-800 font-padauk font-bold leading-snug">{diff}</span>
                         </li>
                     ))}
                 </ul>
            </div>

            {/* Bottom: Examples - Width Full, Fill remaining space - Defensive Check */}
            <div className="w-full flex flex-col gap-4 flex-1">
                 {(data.examples || []).map((ex, i) => (
                     <div 
                        key={i} 
                        className={`
                            flex-1 rounded-[25px] p-5 border-l-[10px] shadow-sm flex flex-col justify-center
                            ${ex.type === 'correct' ? 'bg-white border-blue-500' : 'bg-rose-50 border-rose-500'}
                        `}
                     >
                         <div className="flex justify-between items-start mb-1">
                             <span className={`text-[24px] font-bold uppercase tracking-wider ${ex.type === 'correct' ? 'text-blue-600' : 'text-rose-600'}`}>
                                 {ex.note || (ex.type === 'correct' ? 'Correct' : 'Mistake')}
                             </span>
                             {ex.type === 'correct' ? <CheckIcon className="w-8 h-8 text-blue-500"/> : <XMarkIcon className="w-8 h-8 text-rose-500"/>}
                         </div>
                         <p className="text-[34px] font-bold text-slate-900 mb-1 leading-normal">{ex.korean}</p>
                         <p className="text-[28px] font-bold text-slate-500 font-padauk leading-normal">{ex.myanmar}</p>
                     </div>
                 ))}
            </div>

        </div>

        {/* Footer */}
        <div className="mt-2 flex justify-end opacity-60 px-4">
            <span className="text-xl font-bold font-noto text-slate-500">Korean Grammar Master</span>
        </div>
    </div>
  );
};
