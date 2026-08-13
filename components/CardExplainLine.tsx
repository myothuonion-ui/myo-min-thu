
import React from 'react';
import { ExplainLineData } from '../types';

interface Props {
  data: ExplainLineData;
}

export const CardExplainLine: React.FC<Props> = ({ data }) => {
  return (
    <div className="flex flex-col h-full relative font-noto bg-[#cceac1] p-6 overflow-hidden">
        
        {/* Badge - Absolute Top Left - Small Size */}
        <div className="absolute top-0 left-0 z-30 pt-4 pl-6">
            <span className="bg-slate-900 text-white text-[24px] font-bold px-6 py-3 rounded-br-[30px] rounded-tl-[15px] shadow-xl tracking-wider font-noto border-2 border-slate-100">
                EPS Topik Myanmar
            </span>
        </div>

        {/* Question Number Badge - Top Right */}
        {data.question_number && (
            <div className="absolute top-4 right-6 z-30">
                <div className="bg-slate-800 border-4 border-slate-100 w-20 h-20 rounded-full flex items-center justify-center shadow-xl">
                    <span className="text-[36px] font-black text-white font-noto pt-1">{data.question_number}</span>
                </div>
            </div>
        )}

        {/* Main Content Body - Reduced Top Padding */}
        <div className="flex-1 bg-white rounded-[40px] border-[4px] border-slate-200 p-6 pt-24 flex flex-col gap-4 shadow-xl overflow-hidden">
            
            {/* 1. Correct Answer Explanation - Compact with Scroll */}
            <div className="bg-emerald-50 rounded-[30px] p-6 border-l-[10px] border-emerald-500 shrink-0 shadow-sm flex flex-col max-h-[55%]">
                <div className="flex items-center gap-3 mb-2 shrink-0">
                    <span className="text-3xl">✅</span>
                    <h4 className="text-[42px] font-bold text-emerald-800 font-padauk">
                        {data.correct_synonym}
                    </h4>
                </div>
                {/* Scrollable Container for Explanation */}
                <div className="overflow-y-auto pr-2">
                    <p className="text-[40px] text-slate-800 font-padauk font-bold leading-[1.6] text-justify whitespace-pre-line">
                        {data.meaning_comparison_mm}
                    </p>
                </div>
            </div>

            {/* 2. Other Options Analysis - Compact Spacing */}
            {data.other_options_analysis && data.other_options_analysis.length > 0 && (
                <div className="flex-1 flex flex-col min-h-0 bg-rose-50 rounded-[30px] p-4 border border-rose-100">
                     <h4 className="text-[38px] font-bold text-rose-700 font-padauk mb-2 border-b-2 border-rose-200 pb-1 flex items-center gap-2 shrink-0">
                        ကျန်တဲ့အဖြေများ
                     </h4>
                     
                     <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-1">
                        {data.other_options_analysis.map((opt, i) => (
                            <div key={i} className="flex flex-col bg-white p-4 rounded-2xl shadow-sm border border-rose-100 shrink-0">
                                <div className="flex items-center gap-3 mb-1">
                                    <span className="text-[24px] font-bold text-rose-500 bg-rose-100 w-8 h-8 rounded-full flex items-center justify-center shrink-0">✕</span>
                                    <span className="text-[40px] font-bold text-slate-900 leading-tight">{opt.option}</span>
                                </div>
                                {/* Text 38px, Added font-bold */}
                                <p className="text-[38px] text-slate-600 font-padauk font-bold leading-[1.6] whitespace-pre-line pl-11">
                                    {opt.why_wrong_mm}
                                </p>
                            </div>
                        ))}
                     </div>
                </div>
            )}
        </div>

    </div>
  );
};
