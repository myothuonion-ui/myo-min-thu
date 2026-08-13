
import React from 'react';
import { ImageEnhanceData } from '../types';

interface Props {
  data: ImageEnhanceData;
}

export const CardImageEnhance: React.FC<Props> = ({ data }) => {
  return (
    <div className="flex flex-col h-full w-full bg-white relative font-noto overflow-hidden">
        
        {/* Main Content - Full Screen Image */}
        {/* REMOVED FILTERS: contrast, grayscale, brightness to allow True Color / AI output */}
        <div className="flex-1 w-full h-full flex items-center justify-center p-0 bg-white">
            
            {data.image ? (
                <img 
                    src={`data:image/png;base64,${data.image}`} 
                    alt="Remastered" 
                    className="w-full h-full object-contain"
                />
            ) : (
                <div className="flex flex-col items-center justify-center gap-4 text-slate-400">
                    <span className="text-6xl animate-pulse">✨</span>
                    <span className="font-bold text-3xl">Enhancing Image...</span>
                </div>
            )}

        </div>

    </div>
  );
};
