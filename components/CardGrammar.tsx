
import React from 'react';
import { GrammarData } from '../types';

interface Props {
  data: GrammarData;
  page?: number; 
}

export const CardGrammar: React.FC<Props> = ({ data }) => {
  
  // Helper to make text inside parentheses smaller (e.g. for "ဖြစ်သည် (입니다)")
  const renderMeaning = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(\(.*?\))/g);
    return (
        <span>
            {parts.map((part, i) => {
                if (part.startsWith('(') && part.endsWith(')')) {
                    // Reduce size to 60% relative to parent (70px -> ~42px)
                    return <span key={i} className="text-[0.6em] font-bold text-emerald-500 ml-2 align-middle opacity-90">{part}</span>;
                }
                return <span key={i}>{part}</span>;
            })}
        </span>
    );
  };

  return (
    <div 
        className="flex flex-col h-full w-full font-noto relative overflow-hidden p-6"
        style={{ backgroundColor: 'transparent' }} 
    >
        {/* Badge - Positioned Absolute TOP LEFT */}
        <div className="absolute top-0 left-0 z-30 pt-4 pl-6">
             <span className="bg-slate-900 text-white text-[28px] font-bold px-8 py-3 rounded-br-[40px] rounded-tl-[10px] shadow-2xl tracking-wider font-noto border-2 border-white/20">
                EPS Topik Myanmar
             </span>
        </div>

        {/* Main Card Container */}
        <div 
            className="flex-1 rounded-[60px] border-[6px] border-slate-300 border-b-[20px] bg-slate-50 flex flex-col relative overflow-hidden shadow-2xl"
        >
            {/* Soft Gradient Background */}
            <div className="absolute top-0 inset-x-0 h-[500px] bg-gradient-to-b from-white to-slate-50 z-0"></div>

            {/* Content Container */}
            <div className="relative z-10 flex flex-col h-full pt-12 pb-8 px-10">
                
                {/* 1. Header Section - Title */}
                <div className="flex flex-col items-center text-center mb-10 shrink-0">
                    <h1 className="text-[85px] leading-none font-black text-slate-900 tracking-tighter mb-4 break-words drop-shadow-sm">
                        {data.pattern || "Pattern"}
                    </h1>

                    <p className="text-[70px] font-bold font-padauk leading-tight text-emerald-600 drop-shadow-sm">
                        {renderMeaning(data.meaning_mm || "")}
                    </p>
                </div>

                {/* 2. Usage Section - Styled Box */}
                <div className="relative bg-white rounded-[40px] p-8 border-[4px] border-emerald-100 shadow-sm mb-10">
                    {/* Floating Header Label */}
                    <div className="absolute -top-10 left-10">
                        <span className="bg-emerald-500 text-white text-[45px] font-bold px-10 py-3 rounded-full shadow-lg font-padauk border-4 border-white">
                            အသုံးပြုပုံ
                        </span>
                    </div>
                    
                    {/* Usage Text - Increased Font Size to 65px */}
                    <p className="text-[65px] text-slate-800 font-padauk leading-[1.6] font-bold text-justify pt-4">
                        {data.usage_mm || "Usage explanation..."}
                    </p>
                </div>

                {/* 3. Examples Section - 3D Style Blocks */}
                <div className="flex-1 flex flex-col min-h-0 gap-6">
                     {/* Header */}
                     <div className="flex items-center gap-4 px-4 mt-1 mb-1">
                         <div className="bg-blue-600 px-6 py-2 rounded-xl shadow-md border-2 border-blue-500">
                            <h3 className="text-[40px] font-bold text-white font-padauk">ဥပမာများ</h3>
                         </div>
                         <div className="h-2 flex-1 bg-slate-200 rounded-full"></div>
                    </div>

                    {/* 3D Example Cards - Compacted Size as Requested */}
                    <div className="flex flex-col justify-center gap-6">
                        {(data.examples || []).map((ex, idx) => (
                            <div 
                                key={idx} 
                                className="bg-white rounded-[30px] border-[4px] border-slate-200 border-b-[10px] p-6 relative flex flex-col gap-2"
                            >
                                 {/* Number Badge */}
                                 <div className="absolute -left-3 -top-3 w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center text-white text-3xl font-bold shadow-lg border-4 border-slate-50 px-4 py-2">
                                    {idx + 1}
                                 </div>

                                 {/* Korean Example - Increased Size to 65px */}
                                <p className="text-[65px] font-black text-slate-900 font-noto leading-[1.3] pl-8 mt-1">
                                    {ex.kr || ""}
                                </p>
                                
                                {/* Divider Line */}
                                <div className="w-full h-[2px] bg-slate-100 my-1"></div>

                                {/* Myanmar Translation - Increased Size to 55px */}
                                <p className="text-[55px] text-slate-600 font-padauk leading-[1.4] font-black pl-8">
                                    {ex.mm || ""}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>

                {/* 4. Social Footer */}
                <div className="mt-6 border-t-[4px] border-slate-200 pt-4 flex justify-end items-center shrink-0">
                     <div className="flex flex-row items-center gap-6 w-full justify-end">
                         {/* Facebook */}
                         <div className="flex items-center gap-4 bg-white px-5 py-2 rounded-full border-2 border-slate-200 shadow-md">
                              <div className="bg-[#1877F2] text-white p-2 rounded-full w-12 h-12 flex items-center justify-center shadow-lg">
                                 <svg fill="currentColor" viewBox="0 0 24 24" className="w-7 h-7">
                                     <path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036c-2.148 0-2.797 1.603-2.797 2.898v1.072h4.418l-.559 3.667h-3.859v7.98h-5.018Z" />
                                 </svg>
                              </div>
                              <span className="text-[30px] font-black text-slate-900 font-padauk">EPS မေးခွန်းဟောင်းများ</span>
                         </div>
                         {/* Telegram */}
                         <div className="flex items-center gap-4 bg-white px-5 py-2 rounded-full border-2 border-slate-200 shadow-md">
                              <div className="bg-[#229ED9] text-white p-2 rounded-full w-12 h-12 flex items-center justify-center pr-1 pt-1 shadow-lg">
                                 <svg fill="currentColor" viewBox="0 0 24 24" className="w-7 h-7">
                                     <path d="M21.928 2.522c-.672-.258-1.55-.175-2.187.094L2.802 10.372c-1.356.54-1.393 2.05-.078 2.585l4.312 1.761 1.624 5.51c.205.696.864.577 1.13.235l2.424-2.387 4.965 4.027c.84.675 2.14.333 2.336-.732l3.868-17.726c.196-.902-.55-1.516-1.455-1.124Z" />
                                 </svg>
                              </div>
                              <span className="text-[30px] font-black text-slate-900 font-noto">@epstopikmyanmarubtexam</span>
                         </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
  );
};
