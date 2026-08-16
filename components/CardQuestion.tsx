
import React from 'react';
import { QuestionData } from '../types';

interface Props {
  data: QuestionData;
}

export const CardQuestion: React.FC<Props> = ({ data }) => {
  const isLineMode = data.type === 'line';
  const isReadingMode = data.type === 'reading';

  // Helper: Convert (text) into underlined text
  const renderWithUnderline = (text: string, isLightText = false) => {
    if (!text) return null;
    
    // Handle HTML <u> tags
    const parts = text.split(/(<u>.*?<\/u>)/g);
    
    return (
        <span>
            {parts.map((part, i) => {
                if (part.startsWith('<u>') && part.endsWith('</u>')) {
                    const content = part.slice(3, -4);
                    return (
                        <span key={i} className={`inline-block border-b-[6px] pb-1 px-1 font-black mx-1 ${isLightText ? 'border-yellow-400 text-yellow-300' : 'border-slate-900 text-slate-900'}`}>
                            {content}
                        </span>
                    );
                }
                
                // Fallback for old (word) format just in case
                if (part.startsWith('(') && part.endsWith(')')) {
                    const content = part.slice(1, -1);
                    return (
                        <span key={i} className={`inline-block border-b-[6px] pb-1 px-1 font-black mx-1 ${isLightText ? 'border-yellow-400 text-yellow-300' : 'border-slate-900 text-slate-900'}`}>
                            {content}
                        </span>
                    );
                }
                
                return <span key={i}>{part}</span>;
            })}
        </span>
    );
  };

  const renderBlankText = (text: string) => {
      if (!text) return "";
      return text.replace(/______/g, ' ______ ');
  };

  // --- LINE MODE RENDER (Compact, 3D Blocks) ---
  if (isLineMode) {
      return (
        <div className="flex flex-col h-full relative font-noto p-8 bg-slate-100 overflow-hidden">
             
             {/* Badge - Absolute Top Left */}
            <div className="absolute top-0 left-0 z-30 pt-6 pl-8">
                <span className="bg-slate-900 text-white text-[28px] font-bold px-8 py-3 rounded-br-[30px] rounded-tl-[10px] shadow-2xl tracking-wider font-noto border-2 border-slate-700">
                    EPS Topik Myanmar
                </span>
            </div>

            {/* Question Number Badge - Top Right */}
            {data.question_number && (
                <div className="absolute top-6 right-8 z-30 pt-2 pr-2">
                    <div className="bg-slate-800 border-4 border-slate-100 w-24 h-24 rounded-full flex items-center justify-center shadow-xl">
                        <span className="text-[40px] font-black text-white font-noto pt-1">{data.question_number}</span>
                    </div>
                </div>
            )}

            <div className="flex-1 flex flex-col justify-start gap-12 pt-32 px-6">
                
                {/* 1. 3D QUESTION BLOCK (Header) */}
                {/* Removed outer duplicate title. Using Box as main header. */}
                <div className="relative group shrink-0">
                    <div className="bg-[#2e3650] rounded-[40px] px-8 py-10 border-4 border-[#1e2336] border-b-[16px] shadow-2xl relative overflow-hidden flex items-center justify-center min-h-[180px]">
                         {/* Decoration */}
                         <div className="absolute top-0 right-0 w-40 h-40 bg-white/5 rounded-full blur-3xl"></div>
                         
                         {/* Text: Fixed Instruction for Line Mode */}
                         <h3 className="text-[55px] font-bold text-white leading-tight text-center drop-shadow-md relative z-10 whitespace-nowrap">
                             다음 중 밑줄 친 부분이 맞는 것은 무엇입니까?
                         </h3>
                    </div>
                </div>

                {/* 2. 3D OPTIONS STACK */}
                <div className="flex-1 flex flex-col justify-center gap-6 pb-20">
                    {(data.options || []).map((opt, idx) => {
                        const colors = [
                            'bg-rose-500 border-rose-700', 
                            'bg-amber-500 border-amber-700', 
                            'bg-emerald-500 border-emerald-700', 
                            'bg-blue-500 border-blue-700'
                        ];
                        const badgeColor = colors[idx % 4];

                        return (
                            <div key={opt.id} className="bg-white rounded-[35px] border-[3px] border-slate-200 border-b-[12px] p-8 flex items-center gap-8 shadow-md hover:translate-y-1 hover:border-b-[8px] transition-all duration-200">
                                {/* Number Badge */}
                                <div className={`w-[85px] h-[85px] rounded-2xl ${badgeColor} border-b-[6px] border-black/20 flex items-center justify-center shrink-0 text-white text-[50px] font-black shadow-sm`}>
                                    {opt.id}
                                </div>
                                {/* Text - INCREASED SIZE FOR SENTENCES (55px) */}
                                <div className="flex-1">
                                    <span className="text-[55px] font-bold text-slate-800 leading-snug">
                                        {renderWithUnderline(opt.text)}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Footer - Social Media Links (Bottom Right) */}
            <div className="absolute bottom-8 right-8 flex flex-col items-end gap-4 z-30">
                {/* Facebook */}
                <div className="flex items-center gap-4 bg-white/90 backdrop-blur-sm px-6 py-3 rounded-full border border-slate-300 shadow-md">
                    <div className="bg-[#1877F2] text-white p-2 rounded-full w-10 h-10 flex items-center justify-center shadow-sm">
                         <svg fill="currentColor" viewBox="0 0 24 24" className="w-6 h-6">
                             <path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036c-2.148 0-2.797 1.603-2.797 2.898v1.072h4.418l-.559 3.667h-3.859v7.98h-5.018Z" />
                         </svg>
                    </div>
                    <span className="text-[26px] font-bold text-slate-800 font-padauk pt-1">EPS မေးခွန်းဟောင်းများ</span>
                </div>
                
                {/* Telegram */}
                <div className="flex items-center gap-4 bg-white/90 backdrop-blur-sm px-6 py-3 rounded-full border border-slate-300 shadow-md">
                     <div className="bg-[#229ED9] text-white p-2 rounded-full w-10 h-10 flex items-center justify-center pr-[1px] pt-[1px] shadow-sm">
                         <svg fill="currentColor" viewBox="0 0 24 24" className="w-6 h-6">
                             <path d="M21.928 2.522c-.672-.258-1.55-.175-2.187.094L2.802 10.372c-1.356.54-1.393 2.05-.078 2.585l4.312 1.761 1.624 5.51c.205.696.864.577 1.13.235l2.424-2.387 4.965 4.027c.84.675 2.14.333 2.336-.732l3.868-17.726c.196-.902-.55-1.516-1.455-1.124Z" />
                         </svg>
                    </div>
                    <span className="text-[26px] font-bold text-slate-800 font-noto pt-1">@epstopikmyanmarubtexam</span>
                </div>
            </div>

        </div>
      );
  }

  // --- DEFAULT RENDER (Blank / Reading) ---
  // Determine background color based on mode
  const backgroundColor = (data.type === 'blank' || isReadingMode) ? '#cceac1' : '#F1F5F9';

  return (
    <div 
        className="flex flex-col flex-1 min-h-full relative font-noto p-8"
        style={{ backgroundColor: backgroundColor }}
    >
        {/* Main Card Container with 3D Depth Effect */}
        <div 
            className="flex-1 rounded-[60px] border-[6px] border-slate-300 border-b-[20px] bg-white flex flex-col relative overflow-hidden shadow-2xl"
            style={{ backgroundColor: '#ffffff' }}
        >
            {/* 1. Header Badge */}
            <div className="absolute top-0 left-0 z-30 pt-6 pl-8">
                <span className="bg-slate-900 text-white text-[32px] font-bold px-10 py-4 rounded-br-[40px] rounded-tl-[20px] shadow-xl tracking-wider font-noto border-4 border-slate-100">
                   EPS Topik Myanmar
                </span>
            </div>

            {/* Content Container - Centered Vertically */}
            <div className="flex-1 flex flex-col justify-center px-10 pt-24 pb-8 gap-12">
                
                {/* 2. Title / Instruction */}
                <div className="text-center px-4">
                     {isReadingMode ? (
                        <h2 className="font-black text-slate-800 leading-tight text-[53px] whitespace-nowrap overflow-hidden">
                            다음 글을 읽고 내용과 같은 것을 고르십시오.
                        </h2>
                     ) : (
                        data.title && (
                             // CHANGED: 85px -> 80px (preserved from previous step)
                             <h2 className="text-[80px] font-black text-slate-800 leading-tight whitespace-pre-line">
                                {data.title}
                             </h2>
                        )
                     )}
                </div>

                {/* 3. Reading Passage Box (If exists) */}
                {data.passage && (
                    <div className="bg-[#F1F5F9] border-[4px] border-slate-200 rounded-[40px] p-10">
                        <p className={`
                            font-bold text-slate-800 leading-[1.7] text-justify font-noto whitespace-pre-line
                            ${isReadingMode ? 'text-[56px]' : 'text-[50px]'}
                        `}>
                           {data.passage}
                        </p>
                    </div>
                )}

                {/* 4. Question Text (Blank or specific question) */}
                {/* Hide Question Text for Reading Mode as requested */}
                {!isReadingMode && data.question_text && (
                    <div className={`
                        ${data.passage ? 'mt-2 mb-2' : 'bg-gradient-to-br from-indigo-50 to-slate-50 border-[5px] border-indigo-100 rounded-[50px] p-14 shadow-sm text-center'}
                    `}>
                        <h3 className="text-[65px] font-black text-slate-900 leading-[1.5] whitespace-pre-line drop-shadow-sm">
                             {renderBlankText(data.question_text)}
                        </h3>
                    </div>
                )}

                {/* 5. Options Grid - 3D BLOCKS */}
                <div className={`grid grid-cols-1 ${isReadingMode ? 'gap-4' : 'gap-6'}`}>
                    {(data.options || []).map((opt) => (
                        <div 
                            key={opt.id} 
                            className={`
                                flex items-center gap-8 bg-white border-[4px] border-slate-200 shadow-sm
                                ${isReadingMode 
                                    ? 'justify-start rounded-[30px] p-4 border-b-[10px] pl-8' 
                                    : 'justify-start rounded-[35px] p-6 border-b-[14px] pl-10'
                                }
                            `}
                        >
                            {/* Number Circle */}
                            <div className={`
                                bg-slate-800 border-b-[6px] border-black/30 flex items-center justify-center shrink-0 shadow-lg text-white
                                ${isReadingMode 
                                    ? 'w-[75px] h-[75px] rounded-[20px]' 
                                    : 'w-[85px] h-[85px] rounded-[25px]'
                                }
                            `}>
                                <span className={`font-black ${isReadingMode ? 'text-[45px]' : 'text-[45px]'}`}>{opt.id}</span>
                            </div>
                            
                            {/* Option Text */}
                            <div className="">
                                <span className={`font-bold text-slate-800 leading-snug ${isReadingMode ? 'text-[60px]' : 'text-[58px]'}`}>
                                    {renderWithUnderline(opt.text)}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>

            </div>
            
            {/* Social Footer - 3D BLOCKS & BOLD TEXT */}
            <div className="px-10 pb-10 pt-6 bg-slate-50 border-t-[4px] border-slate-200">
                <div className="flex flex-row items-center gap-6 justify-center w-full">
                     {/* Facebook - 3D Block */}
                    <div className="flex-1 flex items-center gap-5 bg-white px-4 py-3 rounded-[30px] border-[3px] border-slate-300 border-b-[10px] shadow-sm">
                        <div className="bg-[#1877F2] text-white p-3 rounded-2xl w-16 h-16 flex items-center justify-center shadow-md border-b-4 border-blue-800">
                            <svg fill="currentColor" viewBox="0 0 24 24" className="w-9 h-9">
                                <path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036c-2.148 0-2.797 1.603-2.797 2.898v1.072h4.418l-.559 3.667h-3.859v7.98h-5.018Z" />
                            </svg>
                        </div>
                        <span className="text-[36px] font-black text-slate-900 font-padauk whitespace-nowrap">EPS မေးခွန်းဟောင်းများ</span>
                    </div>
                    
                    {/* Telegram - 3D Block */}
                    <div className="flex-1 flex items-center gap-5 bg-white px-4 py-3 rounded-[30px] border-[3px] border-slate-300 border-b-[10px] shadow-sm">
                        <div className="bg-[#229ED9] text-white p-3 rounded-2xl w-16 h-16 flex items-center justify-center pr-1 pt-1 shadow-md border-b-4 border-sky-700">
                            <svg fill="currentColor" viewBox="0 0 24 24" className="w-9 h-9">
                                <path d="M21.928 2.522c-.672-.258-1.55-.175-2.187.094L2.802 10.372c-1.356.54-1.393 2.05-.078 2.585l4.312 1.761 1.624 5.51c.205.696.864.577 1.13.235l2.424-2.387 4.965 4.027c.84.675 2.14.333 2.336-.732l3.868-17.726c.196-.902-.55-1.516-1.455-1.124Z" />
                            </svg>
                        </div>
                        <span className="text-[36px] font-black text-slate-900 font-noto whitespace-nowrap">@epstopikmyanmarubtexam</span>
                    </div>
                </div>
            </div>
        </div>
    </div>
  );
};
