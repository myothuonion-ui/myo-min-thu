
import React from 'react';
import { MultiMeaningData } from '../types';

interface Props {
  data: MultiMeaningData;
}

export const CardMultiMeaning: React.FC<Props> = ({ data }) => {
  const words = data.word_list || [];
  const count = words.length;
  
  // Clean text helper
  const cleanMeaning = (text: string) => {
      return text.replace(/\([A-Za-z\s]+\)/g, '').trim();
  };

  // Dynamic Sizing - INCREASED FONT SIZES
  let textSizeKr = 'text-[65px]';
  let textSizeMm = 'text-[55px]';
  let paddingY = 'py-5';

  if (count > 25) {
      textSizeKr = 'text-[40px]';
      textSizeMm = 'text-[35px]';
      paddingY = 'py-2';
  } else if (count > 15) {
      textSizeKr = 'text-[50px]';
      textSizeMm = 'text-[45px]';
      paddingY = 'py-3';
  }

  return (
    <div className="flex flex-col h-full w-full bg-white font-noto p-12">
        {/* Title Section REMOVED */}

        {/* Table Container */}
        <div className="w-full border-[6px] border-slate-800 flex flex-col text-slate-900 bg-white shadow-sm flex-1">
           
           {/* Header Row - Matches reference color tone (Greenish/Sage) */}
           <div className="flex w-full bg-[#D6E6D2] border-b-[6px] border-slate-800 h-28 shrink-0">
               <div className="w-1/2 flex items-center justify-center border-r-[6px] border-slate-800">
                   <span className="text-[55px] font-black">단어</span>
               </div>
               <div className="w-1/2 flex items-center justify-center">
                   <span className="text-[50px] font-bold font-padauk">အဓိပ္ပါယ်</span>
               </div>
           </div>

           {/* Rows Container */}
           <div className="flex flex-col flex-1">
               {words.map((item, index) => (
                   <div 
                        key={index} 
                        className={`flex w-full border-b-[2px] border-slate-300 last:border-b-0 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}
                   >
                       {/* Korean Column */}
                       <div className={`w-1/2 flex items-center justify-center border-r-[6px] border-slate-800 ${paddingY} px-2`}>
                           <span className={`${textSizeKr} font-bold text-center leading-tight`}>
                               {item.korean}
                           </span>
                       </div>

                       {/* Myanmar Column */}
                       <div className={`w-1/2 flex items-center justify-center ${paddingY} px-2`}>
                           <span className={`${textSizeMm} font-bold font-padauk text-center leading-tight text-slate-700`}>
                               {cleanMeaning(item.myanmar)}
                           </span>
                       </div>
                   </div>
               ))}
               
               {/* Filler rows if list is short to maintain table look (Optional, but looks cleaner if it stops) */}
           </div>
        </div>
        
        {/* Footer Credit */}
        <div className="mt-4 flex justify-end opacity-50 shrink-0">
            <span className="text-2xl font-bold font-noto">EPS Topik Myanmar</span>
        </div>
    </div>
  );
};
