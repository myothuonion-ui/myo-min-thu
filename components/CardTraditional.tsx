
import React from 'react';
import { TraditionalData } from '../types';

interface Props {
  data: TraditionalData;
}

export const CardTraditional: React.FC<Props> = ({ data }) => {
  return (
    <div className="flex flex-col h-full relative font-noto bg-[#cceac1] overflow-hidden text-gray-900">
        
        {/* --- 1. GLOBAL BACKGROUND --- */}
        <div className="absolute inset-0 z-0 bg-[#cceac1]">
             <div className="absolute inset-0 opacity-20" 
                  style={{ 
                      backgroundImage: `radial-gradient(#ffffff 1px, transparent 1px)`, 
                      backgroundSize: '40px 40px' 
                  }}>
             </div>
        </div>

        {/* --- 2. CENTRAL CARD --- */}
        <div className="relative z-10 flex flex-col h-full p-12 justify-center">
            
            {/* The Paper/Glass Card */}
            <div className="flex-1 bg-white/95 rounded-[50px] border-[6px] border-[#8D6E63]/20 shadow-2xl flex flex-col overflow-hidden relative">
                
                {/* --- CENTER LOGO FRAME REMOVED (Moved to FlashcardCanvas for Global Support) --- */}

                {/* Top Decorative Bar */}
                <div className="h-8 bg-[#5D4037] w-full absolute top-0 left-0 z-20 flex items-center justify-center">
                     <div className="w-32 h-3 bg-white/40 rounded-full"></div>
                </div>

                {/* Content Container */}
                <div className="flex-1 flex flex-col p-12 gap-10 overflow-hidden z-10 relative">
                    
                    {/* Header Area: Flex Row [Image | Title] */}
                    <div className="mt-8 border-b-[4px] border-[#8D6E63]/20 pb-8 shrink-0 flex justify-start items-center gap-10">
                        
                        {/* Image Box (Left) - Bigger Size (360px) */}
                        {data.image && (
                            <div className="w-[360px] h-[360px] rounded-[30px] border-[8px] border-[#5D4037] shadow-xl overflow-hidden shrink-0 bg-[#EFEBE9] relative">
                                <img 
                                    src={`data:image/png;base64,${data.image}`} 
                                    alt="Traditional" 
                                    className="w-full h-full object-cover"
                                    style={{
                                        objectPosition: `${data.image_settings?.x || 50}% ${data.image_settings?.y || 50}%`,
                                        transform: `scale(${data.image_settings?.scale || 1})`
                                    }}
                                />
                            </div>
                        )}

                        {/* Title Section (Right/Center of remaining space) */}
                        <div className="flex-1 flex flex-col items-center justify-center pt-2 text-center">
                            {/* Title - CENTERED */}
                            <h1 className="text-[100px] leading-none font-black text-[#3E2723] font-noto drop-shadow-sm tracking-tight mb-4">
                                {data.title}
                            </h1>
                            
                            {/* Meaning Pill - CENTERED */}
                            {data.title_meaning_mm && (
                                <div className="bg-[#5D4037] px-10 py-4 rounded-2xl relative z-20 inline-block">
                                    <span className="text-[34px] font-bold font-padauk leading-snug text-center block" style={{ color: '#ffffff' }}>
                                        {data.title_meaning_mm}
                                    </span>
                                </div>
                            )}
                        </div>

                    </div>

                    {/* Passage */}
                    <div className="bg-[#FDFBF7]/90 rounded-[40px] p-10 border-2 border-[#D7CCC8] shadow-sm shrink-0 relative backdrop-blur-sm">
                         <p className="text-[64px] font-bold text-[#4E342E] leading-[1.5] text-justify font-noto whitespace-pre-line">
                             {data.korean_passage}
                         </p>
                    </div>

                    {/* Vocab Section */}
                    <div className="flex-1 flex flex-col min-h-0 mt-4">
                         <h3 className="text-[48px] font-bold text-[#5D4037] font-padauk mb-6 flex items-center gap-4 shrink-0">
                            <span className="w-3 h-12 bg-[#5D4037] rounded-full"></span>
                            ဝေါဟာရများ
                         </h3>

                         {/* Flex Wrap Layout for 'Fit to Size' Blocks */}
                         <div className="flex flex-wrap content-start gap-5 overflow-y-auto pr-2 pb-2">
                             {(data.vocab_list || []).map((vocab, index) => (
                                 <div 
                                    key={index} 
                                    className="bg-white rounded-[20px] px-8 py-4 shadow-sm border-2 border-[#D7CCC8] flex items-center gap-6 shrink-0 hover:shadow-md transition-shadow"
                                 >
                                     {/* Korean Word */}
                                     <span className="text-[40px] font-bold text-[#3E2723] font-noto leading-none mt-[-2px]">
                                         {vocab.word}
                                     </span>

                                     <div className="w-[2px] h-[36px] bg-[#EFEBE9]"></div>

                                     {/* Myanmar Meaning */}
                                     <span className="text-[48px] font-bold text-[#6D4C41] font-padauk leading-none mt-[-2px]">
                                         {vocab.meaning}
                                     </span>
                                 </div>
                             ))}
                         </div>
                    </div>

                </div>
            </div>
        </div>
    </div>
  );
};
