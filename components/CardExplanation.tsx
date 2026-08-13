import React from 'react';
import { ExplanationData } from '../types';

interface Props {
  data: ExplanationData;
}

export const CardExplanation: React.FC<Props> = ({ data }) => {
  return (
    <div className="flex flex-col h-full relative font-noto bg-slate-50 p-12 overflow-hidden">
        
        {/* Header */}
        <div className="bg-slate-900 text-white p-8 rounded-t-[50px] flex justify-between items-center shadow-lg relative z-10">
            <h2 className="text-[45px] font-bold font-noto tracking-wider pl-4">မေးခွန်းလေ့လာချက်</h2>
            <div className="bg-emerald-500 px-6 py-2 rounded-full text-white font-bold text-2xl uppercase tracking-widest">
                Explanation
            </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 bg-white rounded-b-[50px] border-x-[6px] border-b-[6px] border-slate-900 p-10 flex flex-col gap-8 shadow-xl">
            
            {/* 1. The Correct Answer Section */}
            <div className="bg-emerald-50 rounded-[40px] p-10 border-4 border-emerald-100">
                <div className="flex items-center gap-4 mb-4">
                    <span className="text-[50px]">✅</span>
                    <span className="text-[40px] font-bold text-emerald-800 font-padauk">အဖြေမှန်</span>
                </div>
                <div className="text-[60px] font-black text-slate-900 leading-tight">
                    {data.correct_answer}
                </div>
            </div>

            {/* 2. Why Correct? */}
            <div className="flex-1 flex flex-col gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-4 h-12 bg-slate-900 rounded-full"></div>
                    <h3 className="text-[45px] font-bold text-slate-700 font-padauk">ဘာကြောင့်မှန်တာလဲ?</h3>
                </div>
                <p className="text-[40px] text-slate-800 font-padauk leading-[1.6] text-justify">
                    {data.why_correct_mm}
                </p>
            </div>

            <div className="w-full h-1 bg-slate-200 my-2"></div>

            {/* 3. Why Wrong? */}
             <div className="flex-1 flex flex-col gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-4 h-12 bg-rose-500 rounded-full"></div>
                    <h3 className="text-[45px] font-bold text-slate-700 font-padauk">ကျန်တဲ့အဖြေတွေဘာလို့မှားလဲ?</h3>
                </div>
                <p className="text-[35px] text-slate-600 font-padauk leading-[1.6] text-justify bg-rose-50 p-6 rounded-3xl border border-rose-100">
                    {data.why_wrong_mm}
                </p>
            </div>
            
            {/* 4. Vocabulary List */}
            {data.key_vocab && data.key_vocab.length > 0 && (
                <div className="mt-4 bg-slate-100 rounded-[30px] p-8">
                     <h4 className="text-[35px] font-bold text-slate-600 mb-6 font-noto border-b-2 border-slate-300 pb-2">Vocabulary</h4>
                     <div className="grid grid-cols-2 gap-x-8 gap-y-4">
                        {data.key_vocab.map((v, i) => (
                            <div key={i} className="flex items-center gap-4">
                                <span className="text-[30px] font-bold text-slate-900">{v.word}</span>
                                <span className="text-[28px] text-slate-500 font-padauk">- {v.meaning}</span>
                            </div>
                        ))}
                     </div>
                </div>
            )}
        </div>

        {/* Footer */}
        <div className="mt-8 flex justify-end items-center gap-6 opacity-80">
            <span className="text-3xl font-bold text-slate-800 font-noto">EPS Topik Expert</span>
            <div className="w-12 h-12 bg-slate-900 rounded-full flex items-center justify-center text-white text-xl font-bold">
                E
            </div>
        </div>

    </div>
  );
};