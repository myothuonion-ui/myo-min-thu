import React from 'react';
import { VocabData } from '../types';

interface Props {
  data: VocabData;
}

export const CardVocabulary: React.FC<Props> = ({ data }) => {
  return (
    <div className="flex flex-col h-full justify-between relative bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 overflow-hidden">
      
      {/* Vibrant Abstract Backgrounds */}
      <div className="absolute -top-40 -right-40 w-[900px] h-[900px] bg-gradient-to-bl from-fuchsia-200 via-pink-200 to-purple-200 rounded-full mix-blend-multiply filter blur-[100px] opacity-50"></div>
      <div className="absolute top-1/2 -left-40 w-[800px] h-[800px] bg-gradient-to-tr from-violet-200 via-indigo-200 to-cyan-200 rounded-full mix-blend-multiply filter blur-[100px] opacity-50"></div>
      <div className="absolute -bottom-40 right-20 w-[600px] h-[600px] bg-yellow-100 rounded-full mix-blend-multiply filter blur-[80px] opacity-60"></div>

      {/* Content Container */}
      <div className="relative z-10 flex flex-col h-full p-12">
        
        {/* Header */}
        <div className="flex justify-between items-center pb-8">
          <div className="flex items-center gap-5">
              <div className="bg-white/80 backdrop-blur-md p-4 rounded-3xl shadow-sm border border-white/50">
                <span className="text-6xl">🇰🇷</span>
              </div>
              <div className="flex flex-col">
                <span className="text-2xl font-bold text-gray-400 font-noto tracking-widest uppercase mb-1">Vocabulary</span>
                <span className="text-4xl font-bold text-gray-800 font-noto tracking-tight">Today's Word</span>
              </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex flex-col justify-center items-center py-10 gap-12">
          
          {/* Word Card */}
          <div className="w-full relative group perspective">
             <div className="absolute inset-0 bg-gradient-to-r from-violet-600 to-fuchsia-600 rounded-[60px] transform rotate-1 opacity-20 group-hover:rotate-2 transition-transform duration-500 blur-xl"></div>
             <div className="relative bg-white/70 backdrop-blur-xl rounded-[60px] p-20 shadow-2xl border border-white/60 text-center">
                <h1 className="text-[220px] leading-none font-black text-transparent bg-clip-text bg-gradient-to-b from-gray-900 to-gray-700 font-noto tracking-tighter filter drop-shadow-sm mb-8">
                {data.korean_word}
                </h1>
                <div className="inline-flex items-center gap-6 px-12 py-6 bg-gray-900 text-white rounded-full shadow-lg">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-8 h-8 text-pink-400">
                      <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 001.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06zM18.584 5.106a.75.75 0 011.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 11-1.06-1.06 8.25 8.25 0 000-11.668.75.75 0 010-1.06z" />
                      <path d="M15.932 7.757a.75.75 0 011.061 0 6 6 0 010 8.486.75.75 0 01-1.06-1.061 4.5 4.5 0 000-6.364.75.75 0 010-1.06z" />
                    </svg>
                    <span className="text-5xl font-padauk font-bold tracking-wide pb-1">
                    {data.pronunciation}
                    </span>
                </div>
             </div>
          </div>

          {/* Meaning */}
          <div className="text-center px-8 relative py-8">
             <div className="relative inline-block">
                <span className="absolute -top-12 -left-16 text-[180px] text-fuchsia-200 font-serif leading-none opacity-60 z-0">“</span>
                <p className="relative z-10 text-9xl text-gray-800 font-bold font-padauk leading-snug drop-shadow-sm">
                {data.meaning_mm}
                </p>
                <span className="absolute -bottom-24 -right-16 text-[180px] text-violet-200 font-serif leading-none opacity-60 z-0">”</span>
             </div>
          </div>

          {/* Example Box */}
          <div className="w-full mt-8">
              <div className="relative bg-white/60 backdrop-blur-md rounded-[50px] p-16 border-2 border-white shadow-xl overflow-hidden group">
                  <div className="absolute top-0 left-0 w-4 h-full bg-gradient-to-b from-fuchsia-500 to-violet-500"></div>
                  
                  <div className="flex items-center gap-4 mb-8">
                      <span className="text-sm font-bold bg-fuchsia-100 text-fuchsia-600 px-4 py-1 rounded-full uppercase tracking-wider">Example Sentence</span>
                  </div>
                  
                  <p className="text-6xl text-gray-900 font-bold font-noto mb-8 leading-snug">
                  {data.example_kr}
                  </p>
                  <p className="text-5xl text-gray-600 font-padauk leading-relaxed pl-6 border-l-4 border-gray-200">
                  {data.example_mm}
                  </p>
              </div>
          </div>

          {/* Tip Box */}
          {data.tip && (
              <div className="w-full bg-amber-50 rounded-[40px] p-10 border border-amber-100 shadow-sm flex items-start gap-8 mt-4">
                  <div className="bg-amber-400 text-white p-5 rounded-full shadow-amber-200 shadow-lg shrink-0">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-4xl text-amber-800 font-bold font-padauk mb-3">မှတ်သားရန်</h3>
                    <p className="text-4xl text-gray-700 font-padauk leading-relaxed">
                        {data.tip}
                    </p>
                  </div>
              </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-12 flex justify-between items-end opacity-70 border-t border-gray-200/50 pt-8">
          <div className="flex flex-col gap-1">
             <span className="font-noto font-bold text-3xl text-gray-900 tracking-tight">Korean Study Card</span>
             <span className="font-padauk text-2xl text-gray-500">AI Vocabulary Generator</span>
          </div>
          <div className="text-right">
              <div className="text-fuchsia-600 font-black text-4xl font-noto tracking-tighter">Daily Korean</div>
              <div className="text-gray-400 text-2xl font-noto">@myanmarkoreanclass</div>
          </div>
        </div>
      </div>
    </div>
  );
};