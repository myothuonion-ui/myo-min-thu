
import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';
import { FlashcardCanvas } from './components/FlashcardCanvas';
import { generateFlashcardContent, LogEntry } from './services/geminiService';
import { FlashcardContent, FlashcardType, ExplanationData, ExplainLineData, QuestionData, GrammarData, TraditionalData, GrammarComparisonData } from './types';
import { 
    CloudArrowDownIcon,
    ArrowPathIcon, 
    SparklesIcon, 
    ExclamationTriangleIcon, 
    PaperClipIcon, 
    XMarkIcon,
    PencilSquareIcon, 
    BookOpenIcon,
    AcademicCapIcon,
    DocumentTextIcon,
    SwatchIcon,
    Bars3CenterLeftIcon,
    ChatBubbleLeftRightIcon,
    GlobeAsiaAustraliaIcon,
    MagnifyingGlassIcon,
    KeyIcon,
    EyeIcon,
    EyeSlashIcon,
    PhotoIcon,
    ArrowsPointingOutIcon,
    FingerPrintIcon,
    ListBulletIcon,
    PuzzlePieceIcon,
    ScaleIcon,
    TrashIcon,
    PlusIcon,
    PaintBrushIcon
} from '@heroicons/react/24/solid';

declare global {
  interface Window {
    html2canvas: (element: HTMLElement, options?: any) => Promise<HTMLCanvasElement>;
  }
}

const App: React.FC = () => {
  // --- STATE ---
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<FlashcardType>('vocab');
  const [loading, setLoading] = useState(false);
  const [generationLogs, setGenerationLogs] = useState<LogEntry[]>([]);
  
  // Custom API Key State
  const [customApiKey, setCustomApiKey] = useState('');
  const [glmApiKey, setGlmApiKey] = useState('');
  const [cfAccountId, setCfAccountId] = useState('');
  const [cfApiToken, setCfApiToken] = useState('');
  const [showCfApiToken, setShowCfApiToken] = useState(false);
  const [showApiSettings, setShowApiSettings] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false); // Toggle visibility
  const [showGlmApiKey, setShowGlmApiKey] = useState(false);
  
  // Question Number State (For Line Mode mainly)
  const [questionNumber, setQuestionNumber] = useState('');
  
  // --- GLOBAL WATERMARK STATE ---
  const [globalLogo, setGlobalLogo] = useState<string | null>(null);
  const [globalLogoSettings, setGlobalLogoSettings] = useState({ opacity: 0.2, scale: 1, radius: 50 });
  const globalLogoInputRef = useRef<HTMLInputElement>(null);

  // Data State
  const [data, setData] = useState<FlashcardContent | null>(null);
  
  // Explanation Draft State (for Review Mode) - Supports Explanation, Explain Line, Grammar, Traditional, and Grammar Comparison
  const [explanationDraft, setExplanationDraft] = useState<ExplanationData | ExplainLineData | GrammarData | TraditionalData | GrammarComparisonData | null>(null);

  const [error, setError] = useState<string | null>(null);
  
  // Motivation History
  const [motivationHistory, setMotivationHistory] = useState<string[]>([]);

  // Navigation / Drawer State
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  
  // File Upload State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Ref for Traditional Image Replacement in Draft
  const draftImageInputRef = useRef<HTMLInputElement>(null);
  const draftLogoInputRef = useRef<HTMLInputElement>(null); // New ref for logo

  // Dynamic Scale State
  const [scale, setScale] = useState(0.2);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const [containerHeight, setContainerHeight] = useState(0);

  // Refs for CAPTURE
  const captureRef1 = useRef<HTMLDivElement>(null);

  // --- INIT: Load API Key ---
  useEffect(() => {
    const savedKey = localStorage.getItem('user_gemini_api_key');
    if (savedKey) {
        setCustomApiKey(savedKey);
    }
    const savedGlmKey = localStorage.getItem('user_glm_api_key');
    if (savedGlmKey) {
        setGlmApiKey(savedGlmKey);
    }
    const savedCfAcc = localStorage.getItem('user_cf_account_id');
    if (savedCfAcc) {
        setCfAccountId(savedCfAcc);
    }
    const savedCfTok = localStorage.getItem('user_cf_api_token');
    if (savedCfTok) {
        setCfApiToken(savedCfTok);
    }
  }, []);

  // --- EFFECT: Clear File on Mode Change ---
  useEffect(() => {
    setSelectedFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setQuestionNumber(''); 
  }, [mode]);

  // Update state on typing
  const handleApiKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setCustomApiKey(e.target.value);
  };
  const handleGlmApiKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setGlmApiKey(e.target.value);
  };

  // Save to storage on button click
  const saveApiKeyToStorage = () => {
      const trimmed = customApiKey.trim();
      setCustomApiKey(trimmed);
      localStorage.setItem('user_gemini_api_key', trimmed);
      const trimmedGlm = glmApiKey.trim();
      setGlmApiKey(trimmedGlm);
      localStorage.setItem('user_glm_api_key', trimmedGlm);
      
      const trimmedCfAcc = cfAccountId.trim();
      setCfAccountId(trimmedCfAcc);
      localStorage.setItem('user_cf_account_id', trimmedCfAcc);
      
      const trimmedCfTok = cfApiToken.trim();
      setCfApiToken(trimmedCfTok);
      localStorage.setItem('user_cf_api_token', trimmedCfTok);
      
      alert("API Keys Saved Successfully!");
  };
  
  // --- GLOBAL WATERMARK HANDLERS ---
  const handleGlobalLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files[0]) {
          const file = e.target.files[0];
          const reader = new FileReader();
          reader.onloadend = () => {
              const base64 = (reader.result as string).split(',')[1];
              setGlobalLogo(base64);
          };
          reader.readAsDataURL(file);
      }
  };

  // --- MENU / MODES CONFIG ---
  const modes = [
    { id: 'vocab', label: 'Vocabulary', icon: BookOpenIcon, desc: 'Word, meaning & example' },
    { id: 'grammar', label: 'Grammar', icon: AcademicCapIcon, desc: 'Structure & Usage' },
    { id: 'grammar_comparison', label: 'Grammar Comparison', icon: ScaleIcon, desc: 'Compare two grammar points' },
    { id: 'image_enhance', label: 'Image Remaster', icon: PaintBrushIcon, desc: 'Restore old textbook images' },
    { id: 'quiz_word', label: 'Visual Word Quiz', icon: PuzzlePieceIcon, desc: 'Image & Blank box puzzle' },
    { id: 'blank', label: 'Blank Q', icon: PencilSquareIcon, desc: 'Fill in the blank' },
    { id: 'reading', label: 'Reading Q', icon: DocumentTextIcon, desc: 'Passage & Question' },
    { id: 'line', label: 'Line Q (3D)', icon: Bars3CenterLeftIcon, desc: 'Underlined meaning (Poster)' },
    { id: 'simple_line', label: 'Google Form Line Q', icon: ListBulletIcon, desc: 'Clean 16:9 for Forms' },
    { id: 'explain_line', label: 'Explain Line Q', icon: MagnifyingGlassIcon, desc: 'Explain synonym/context' },
    { id: 'multi_meaning', label: 'Meanings', icon: SwatchIcon, desc: 'Multiple definitions' },
    { id: 'traditional', label: 'Traditional', icon: GlobeAsiaAustraliaIcon, desc: 'Proverbs & Culture' },
    { id: 'motivation', label: 'Motivation', icon: SparklesIcon, desc: 'Inspiring Korean quotes' },
  ];

  const currentModeInfo = modes.find(m => m.id === mode);

  // --- HELPERS ---
  const getCardDimensions = (type: string) => {
    let width = 1640;
    let height = 1900;
    if (type === 'vocab' || type === 'grammar' || type === 'multi_meaning' || type === 'motivation' || type === 'traditional' || type === 'grammar_comparison' || type === 'image_enhance') {
        height = 2048;
    } else if (type === 'explanation') {
        height = 2300;
    } else if (type === 'explain_line') {
        width = 1080;
        height = 1600; 
    } else if (type === 'line') {
        height = 1450;
    } else if (type === 'simple_line' || type === 'quiz_word') {
        width = 1920;
        height = 1080; // 16:9 Landscape
    }
    return { width, height };
  };

  const updateScale = () => {
    if (previewContainerRef.current && (data || explanationDraft)) {
         // Determine type for sizing
         const type = data ? data.type : (explanationDraft?.type || 'explanation');
         const { width: cardWidth, height: cardHeight } = getCardDimensions(type);
         const availableWidth = previewContainerRef.current.offsetWidth;
         const newScale = availableWidth / cardWidth;
         setScale(newScale);
         setContainerHeight(cardHeight * newScale);
    }
  };

  useLayoutEffect(() => {
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [data, explanationDraft]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };
  
  // Handler for replacing image in Traditional Draft
  const handleDraftImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files[0] && explanationDraft?.type === 'traditional') {
          const file = e.target.files[0];
          const reader = new FileReader();
          reader.onloadend = () => {
              const base64 = (reader.result as string).split(',')[1];
              setExplanationDraft({
                  ...explanationDraft,
                  image: base64,
                  image_settings: { x: 50, y: 50, scale: 1 } // Reset settings on new image
              } as TraditionalData);
          };
          reader.readAsDataURL(file);
      }
  };

  // Handler for Logo Upload in Traditional Draft
  const handleDraftLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files[0] && explanationDraft) {
          const file = e.target.files[0];
          const reader = new FileReader();
          reader.onloadend = () => {
              const base64 = (reader.result as string).split(',')[1];
              setExplanationDraft({
                  ...explanationDraft,
                  logo: base64,
                  logo_settings: { opacity: 0.2, scale: 1, radius: 50 } // Default to watermark style
              } as any);
          };
          reader.readAsDataURL(file);
      }
  };

  const clearFile = () => {
    setSelectedFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // --- GENERATE LOGIC ---
  const handleGenerate = async () => {
    if (!input.trim() && !selectedFile && mode !== 'motivation') return;
    
    setLoading(true);
    setGenerationLogs([]);
    setError(null);
    setData(null);
    setExplanationDraft(null);

    // Close menu if open
    setIsMenuOpen(false);

    try {
      let imageData = null;
      if (selectedFile) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve((reader.result as string).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(selectedFile);
        });
        imageData = { base64: base64, mimeType: selectedFile.type };
      }

      // Call Service with Custom Key
      // Trim inputs before sending
      const result = await generateFlashcardContent(
          input, mode, imageData, motivationHistory, 
          customApiKey.trim(), glmApiKey.trim(), cfAccountId.trim(), cfApiToken.trim(),
          (log) => {
              setGenerationLogs(prev => {
                  const existing = prev.findIndex(l => l.step === log.step);
                  if (existing >= 0) {
                      const newLogs = [...prev];
                      newLogs[existing] = log;
                      return newLogs;
                  }
                  return [...prev, log];
              });
          }
      );

      // Inject Question Number
      if ((mode === 'line' || mode === 'explain_line' || mode === 'simple_line') && questionNumber.trim()) {
           (result as any).question_number = questionNumber.trim();
      }
      
      // --- INJECT GLOBAL WATERMARK ---
      // If the user has set a global logo in the menu, apply it to the result
      if (globalLogo) {
          (result as any).logo = globalLogo;
          (result as any).logo_settings = globalLogoSettings;
      }

      // If Traditional mode specific logic
      if (mode === 'traditional') {
          // If we have an uploaded image (from initial generation), inject it
          if (imageData) {
              (result as any).image = imageData.base64;
          }
          // Initialize default image settings
          (result as any).image_settings = { x: 50, y: 50, scale: 1 };
      }

      // INTERCEPT LOGIC: Check for Grammar, Explain Line, Traditional, AND Grammar Comparison
      // ADDED 'grammar' back to intercept list
      if (mode === 'grammar' || mode === 'explain_line' || mode === 'traditional' || mode === 'grammar_comparison') {
          // Show draft for editing first
          setExplanationDraft(result as any);
          // Scroll to draft editor
          setTimeout(() => window.scrollTo({ top: 400, behavior: 'smooth' }), 100);
      } else {
          // DIRECT: Show Card
          setData(result);
          if (mode === 'motivation') {
             // Add quote to history
             setMotivationHistory(prev => [...prev, (result as any).korean_quote]);
          }
          setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 100);
      }

    } catch (e: any) {
      console.warn(e);
      let msg = "";
      
      // Extract error message safely
      if (typeof e === 'string') {
          msg = e;
      } else if (e instanceof Error) {
          msg = e.message;
      } else {
          // If e is an object but not an Error instance, inspect it
          try {
              if (typeof e === 'object' && e !== null) {
                  msg = (e as any).message || JSON.stringify(e);
                  if (msg === '{}') msg = "Unknown Error";
              } else {
                  msg = String(e);
              }
          } catch {
              msg = "Unknown Error";
          }
      }

      // Check for common specific error strings/codes
      if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota")) {
          if (customApiKey.trim().length > 0) {
              msg = "Your Custom API Key has reached its limit. Please try another key.";
          } else {
              msg = "Default API Limit Reached. Please use your own Gemini API Key in the Menu settings.";
          }
      } else if (msg.includes("403") || msg.includes("PERMISSION_DENIED")) {
          msg = "Access Denied. Image generation requires a Paid/Billing-enabled API Key now. Google has restricted free-tier keys from generating images. Text features will still work, but image cards require a paid key.";
      }

      setError("Failed. " + msg);
    } finally {
      setLoading(false);
    }
  };

  // --- EXPLANATION FLOW: FINAL RENDER ---
  const handleRenderFinalExplanation = () => {
      if (explanationDraft) {
          // Inject Question Number again if missing (in case draft logic overwrote it or state persisted)
          if ((explanationDraft.type === 'line' || explanationDraft.type === 'explain_line' || explanationDraft.type === 'simple_line') && questionNumber.trim()) {
               (explanationDraft as any).question_number = questionNumber.trim();
          }
          setData(explanationDraft);
          setExplanationDraft(null); // Clear draft, show final
          setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 100);
      }
  };

  // --- DOWNLOAD LOGIC ---
  const handleDownload = async (targetRef: React.RefObject<HTMLDivElement | null>) => {
    if (!targetRef.current || !window.html2canvas) return;
    try {
      // Determine explicit background color
      let captureBg = null;
      if (mode === 'reading' || mode === 'blank' || mode === 'grammar' || mode === 'traditional' || mode === 'grammar_comparison') {
          captureBg = '#cceac1'; // Standard BG for these posters
      } else if (mode === 'image_enhance') {
          captureBg = '#ffffff'; // Force WHITE background to prevent black borders from transparency
      } else if (mode === 'line') {
          captureBg = '#f1f5f9';
      } else if (mode === 'simple_line' || mode === 'quiz_word') {
          captureBg = '#ffffff';
      } else if (mode === 'vocab' || mode === 'multi_meaning' || mode === 'explain_line') {
          captureBg = '#ffffff'; 
      }
      
      // OPTIMIZATION for Image Remaster
      const isRemaster = mode === 'image_enhance';
      
      // UPDATED: Scale 1.0 (Native 1080p).
      // This combined with JPEG 0.7 quality ensures files are small (< 1MB) but sharp.
      const downloadScale = isRemaster ? 1.0 : 1.5; 
      
      // Use JPEG for Remaster to strictly reduce file size under 1MB
      const fileType = isRemaster ? 'image/jpeg' : 'image/png';
      const fileExt = isRemaster ? 'jpg' : 'png';

      const canvas = await window.html2canvas(targetRef.current, {
        scale: downloadScale, 
        backgroundColor: captureBg, 
        useCORS: true,
        allowTaint: true,
        logging: false
      });
      
      const link = document.createElement('a');
      link.download = `topik-card-${mode}-${Date.now()}.${fileExt}`;
      // Use lower quality 0.7 for JPEG to guarantee small size
      link.href = canvas.toDataURL(fileType, 0.7);
      link.click();
    } catch (err) {
      console.warn(err);
      alert("Save failed. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans relative">
      
      {/* 1. TOP BAR with Custom 5-Line Menu */}
      <div className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-200 px-4 py-3 flex items-center justify-between">
          <button 
             onClick={() => setIsMenuOpen(true)}
             className="p-2 hover:bg-gray-100 rounded-lg active:scale-95 transition-transform"
          >
             {/* 5-Line Custom Icon */}
             <div className="flex flex-col gap-[3px] w-6">
                <span className="h-[2px] bg-gray-800 w-full rounded-full"></span>
                <span className="h-[2px] bg-gray-800 w-full rounded-full"></span>
                <span className="h-[2px] bg-gray-800 w-full rounded-full"></span>
                <span className="h-[2px] bg-gray-800 w-full rounded-full"></span>
                <span className="h-[2px] bg-gray-800 w-full rounded-full"></span>
             </div>
          </button>
          
          <h1 className="text-lg font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-purple-600">
             {currentModeInfo?.label}
          </h1>

          <div className="w-8"></div> {/* Spacer for center alignment */}
      </div>

      {/* 2. SIDE DRAWER NAVIGATION (Smooth Transition) */}
      <div className={`fixed inset-0 z-50 flex ${isMenuOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}>
          {/* Overlay with Fade Transition */}
          <div 
            className={`absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-500 ease-in-out ${isMenuOpen ? 'opacity-100' : 'opacity-0'}`}
            onClick={() => setIsMenuOpen(false)}
          ></div>
          
          {/* Menu Panel with Smooth Slide Transition */}
          <div 
            className={`relative bg-white w-[85%] max-w-sm h-full shadow-2xl flex flex-col overflow-y-auto transform transition-transform duration-500 ease-[cubic-bezier(0.25,1,0.5,1)] ${isMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
          >
              <div className="p-6 flex justify-between items-center border-b border-gray-100 shrink-0">
                  <span className="text-2xl font-bold text-gray-900">Select Mode</span>
                  <button onClick={() => setIsMenuOpen(false)} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors">
                      <XMarkIcon className="w-6 h-6 text-gray-500" />
                  </button>
              </div>
              
              <div className="p-4 flex flex-col gap-2">
                  {modes.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                            setMode(m.id as FlashcardType);
                            setIsMenuOpen(false);
                            setData(null); // Clear previous card
                            setExplanationDraft(null);
                        }}
                        className={`text-left p-4 rounded-xl flex items-center gap-4 transition-all duration-300
                            ${mode === m.id 
                                ? 'bg-indigo-50 border-2 border-indigo-500 text-indigo-700 shadow-sm' 
                                : 'bg-gray-50 border border-transparent text-gray-600 hover:bg-gray-100'
                            }`}
                      >
                          <div className={`p-2 rounded-full transition-colors ${mode === m.id ? 'bg-white' : 'bg-gray-200'}`}>
                            <m.icon className={`w-6 h-6 ${mode === m.id ? 'text-indigo-600' : 'text-gray-500'}`} />
                          </div>
                          <div>
                              <div className="font-bold text-lg">{m.label}</div>
                              <div className="text-xs opacity-70">{m.desc}</div>
                          </div>
                      </button>
                  ))}
                  
                  {/* --- GLOBAL WATERMARK SETTINGS IN MENU --- */}
                  <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <label className="text-xs font-bold text-gray-500 uppercase mb-3 flex items-center justify-between">
                            <span>Global Watermark / Logo</span>
                            <button 
                                onClick={() => globalLogoInputRef.current?.click()}
                                className="text-indigo-600 flex items-center gap-1 hover:underline text-xs"
                            >
                                <FingerPrintIcon className="w-4 h-4" /> {globalLogo ? "Change Logo" : "Upload Logo"}
                            </button>
                            <input 
                                type="file" 
                                ref={globalLogoInputRef} 
                                className="hidden" 
                                accept="image/*" 
                                onChange={handleGlobalLogoChange}
                            />
                        </label>
                        
                        {/* Preview & Controls */}
                        {globalLogo && (
                            <div className="flex flex-col gap-3">
                                <div className="flex gap-4 items-center bg-white p-2 rounded-lg border border-slate-100">
                                    <div 
                                        className="w-12 h-12 border border-slate-200 overflow-hidden bg-slate-50 flex items-center justify-center"
                                        style={{ borderRadius: `${globalLogoSettings.radius}%` }}
                                    >
                                        <img src={`data:image/png;base64,${globalLogo}`} alt="Logo" className="w-full h-full object-cover" />
                                    </div>
                                    <button onClick={() => setGlobalLogo(null)} className="text-rose-500 text-xs font-bold hover:underline">Remove</button>
                                </div>
                                
                                {/* Sliders */}
                                <div className="space-y-2">
                                     <div>
                                        <div className="flex justify-between text-xs text-slate-500 mb-1">
                                            <span>Opacity</span>
                                            <span>{Math.round(globalLogoSettings.opacity * 100)}%</span>
                                        </div>
                                        <input 
                                            type="range" min="0.1" max="1" step="0.1"
                                            value={globalLogoSettings.opacity}
                                            onChange={(e) => setGlobalLogoSettings({ ...globalLogoSettings, opacity: parseFloat(e.target.value) })}
                                            className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                                        />
                                     </div>
                                     <div>
                                        <div className="flex justify-between text-xs text-slate-500 mb-1">
                                            <span>Size</span>
                                            <span>{globalLogoSettings.scale}x</span>
                                        </div>
                                        <input 
                                            type="range" min="0.5" max="2.0" step="0.1"
                                            value={globalLogoSettings.scale}
                                            onChange={(e) => setGlobalLogoSettings({ ...globalLogoSettings, scale: parseFloat(e.target.value) })}
                                            className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                                        />
                                     </div>
                                     <div>
                                        <div className="flex justify-between text-xs text-slate-500 mb-1">
                                            <span>Roundness (Radius)</span>
                                            <span>{Math.round(globalLogoSettings.radius * 2)}%</span>
                                        </div>
                                        <input 
                                            type="range" min="0" max="50" step="1"
                                            value={globalLogoSettings.radius}
                                            onChange={(e) => setGlobalLogoSettings({ ...globalLogoSettings, radius: parseFloat(e.target.value) })}
                                            className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                                        />
                                     </div>
                                </div>
                            </div>
                        )}
                        {!globalLogo && <div className="text-xs text-slate-400 italic text-center py-2">No watermark selected</div>}
                  </div>


              </div>
              {/* API Key Settings Area */}
              <div className="p-6 bg-slate-50 border-t border-slate-200 shrink-0">
                  <button 
                      onClick={() => setShowApiSettings(!showApiSettings)}
                      className="w-full flex items-center justify-between mb-3 text-slate-700 hover:text-indigo-600 transition-colors"
                  >
                      <div className="flex items-center gap-2">
                          <KeyIcon className="w-5 h-5" />
                          <span className="font-bold text-sm uppercase">API Settings & Keys</span>
                      </div>
                      <span className="text-xl leading-none">{showApiSettings ? '−' : '+'}</span>
                  </button>
                  
                  {showApiSettings && (
                  <div className="flex flex-col gap-4">
                      {/* Gemini */}
                      <div className="flex flex-col gap-1">
                          <label className="text-xs font-bold text-slate-600">Gemini API Key (Text & Logic)</label>
                          <div className="relative">
                              <input 
                                  type={showApiKey ? "text" : "password"}
                                  placeholder="Gemini API Key"
                                  value={customApiKey}
                                  onChange={handleApiKeyChange}
                                  className="w-full p-3 pr-10 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition-all font-mono"
                              />
                              <button 
                                onClick={() => setShowApiKey(!showApiKey)}
                                className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                              >
                                 {showApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                              </button>
                          </div>
                          <p className="text-[10px] text-slate-500">Required for text generation (vocab, grammar, translation).</p>
                      </div>

                      {/* GLM-5.2 */}
                      <div className="flex flex-col gap-1">
                          <label className="text-xs font-bold text-slate-600">Nvidia Key (z-ai/glm-5.2) [Optional]</label>
                          <div className="relative">
                              <input 
                                  type={showGlmApiKey ? "text" : "password"}
                                  placeholder="nvapi-..."
                                  value={glmApiKey}
                                  onChange={(e) => setGlmApiKey(e.target.value)}
                                  className="w-full p-3 pr-10 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition-all font-mono"
                              />
                              <button 
                                onClick={() => setShowGlmApiKey(!showGlmApiKey)}
                                className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                              >
                                 {showGlmApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                              </button>
                          </div>
                      </div>

                      {/* Cloudflare */}
                      <div className="flex flex-col gap-1 mt-2 border-t pt-3">
                          <label className="text-xs font-bold text-slate-600">Cloudflare Account ID (Image Gen)</label>
                          <input 
                              type="text"
                              value={cfAccountId}
                              onChange={(e) => setCfAccountId(e.target.value)}
                              placeholder="Account ID"
                              className="w-full p-3 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition-all font-mono"
                          />
                      </div>
                      <div className="flex flex-col gap-1">
                          <label className="text-xs font-bold text-slate-600">Cloudflare API Token (Image Gen)</label>
                          <div className="relative">
                              <input 
                                  type={showCfApiToken ? "text" : "password"}
                                  value={cfApiToken}
                                  onChange={(e) => setCfApiToken(e.target.value)}
                                  placeholder="API Token"
                                  className="w-full p-3 pr-10 rounded-xl border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 transition-all font-mono"
                              />
                              <button 
                                onClick={() => setShowCfApiToken(!showCfApiToken)}
                                className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                              >
                                 {showCfApiToken ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                              </button>
                          </div>
                          <p className="text-[10px] text-slate-500">Required for Visual Word Quiz & Image Remaster (Flux-2 model).</p>
                      </div>
                      
                      <button 
                          onClick={saveApiKeyToStorage}
                          className="mt-2 bg-indigo-600 text-white px-4 py-3 rounded-xl font-bold text-sm hover:bg-indigo-700 active:scale-95 transition-all shadow-md"
                      >
                          Save All Keys
                      </button>
                  </div>
                  )}
              </div>
          </div>
      </div>

      {/* 3. MAIN CONTENT */}
      <div className="max-w-md mx-auto px-4 py-6 flex flex-col gap-6">

            {/* INPUT SECTION */}
            <div className="flex flex-col gap-3">
                {/* QUESTION NUMBER INPUT (Line Mode AND Explain Line Mode AND Simple Line Mode) */}
                {(mode === 'line' || mode === 'explain_line' || mode === 'simple_line') && (
                    <div className="flex items-center gap-3 bg-white p-3 rounded-2xl border-2 border-gray-100 shadow-sm">
                        <span className="text-sm font-bold text-indigo-600 uppercase pl-1">Question No:</span>
                        <input 
                            type="text"
                            inputMode="numeric"
                            value={questionNumber}
                            onChange={(e) => setQuestionNumber(e.target.value)}
                            placeholder="#"
                            className="w-16 p-2 bg-indigo-50 border border-indigo-200 rounded-lg text-center font-bold text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                        />
                    </div>
                )}

                <div className="relative group">
                    <textarea 
                        className="w-full p-4 pr-12 rounded-2xl border-2 border-gray-100 bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all text-lg leading-relaxed shadow-sm font-noto"
                        rows={4}
                        placeholder={mode === 'motivation' ? "Leave empty for random, or type a topic..." : mode === 'image_enhance' ? "Describe desired style (Optional)..." : "Enter Korean text or Question..."}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                    />
                    
                    {/* File Input - Enabled for all except Motivation */}
                    {mode !== 'motivation' && (
                        <div className="absolute bottom-3 right-3">
                            <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
                            <button 
                                onClick={() => fileInputRef.current?.click()}
                                className={`p-2 rounded-full transition-all ${selectedFile ? 'bg-indigo-100 text-indigo-600' : 'bg-white text-gray-400 border border-gray-200'}`}
                            >
                                <PaperClipIcon className="w-6 h-6" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Image Preview */}
            {imagePreview && (
                <div className="relative rounded-2xl overflow-hidden border-2 border-indigo-100 h-40">
                    <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                    <button onClick={clearFile} className="absolute top-2 right-2 bg-black/50 text-white p-1 rounded-full">
                        <XMarkIcon className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* GENERATE BTN */}
            <button 
                onClick={handleGenerate}
                disabled={loading}
                className={`w-full py-4 rounded-2xl font-bold text-lg shadow-xl shadow-indigo-200 transition-all flex items-center justify-center gap-3
                    ${loading ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white active:scale-95'}`}
            >
                {loading ? "Thinking..." : (
                    <>
                       <SparklesIcon className="w-6 h-6" />
                       {mode === 'explanation' || mode === 'explain_line' || mode === 'traditional' || mode === 'grammar' || mode === 'grammar_comparison' ? "Analyze & Draft" : "Generate Card"}
                    </>
                )}
            </button>

            {/* Execution Logs */}
            {(loading || generationLogs.length > 0) && (
                <div className="mt-4 p-4 bg-slate-800 rounded-xl border border-slate-700 text-sm animate-in fade-in slide-in-from-top-2">
                    <h4 className="text-slate-300 font-bold mb-3 flex items-center gap-2">
                        <SparklesIcon className="w-4 h-4 text-indigo-400" /> 
                        AI Execution Log
                    </h4>
                    <div className="flex flex-col gap-2">
                        {generationLogs.map((log, idx) => (
                            <div key={idx} className="flex items-center justify-between bg-slate-900/50 p-2 rounded-lg border border-slate-700/50">
                                <div className="flex items-center gap-3">
                                    {log.status === 'running' ? (
                                        <div className="w-3 h-3 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin"></div>
                                    ) : log.status === 'done' ? (
                                        <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                                    ) : (
                                        <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                                    )}
                                    <span className="text-slate-200 font-medium">{log.step}</span>
                                </div>
                                <div className="flex items-center gap-2 text-xs">
                                    <span className="px-2 py-1 bg-slate-800 rounded text-slate-400 border border-slate-700">{log.model}</span>
                                    <span className="text-slate-500 font-mono">{log.time}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {error && (
                <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl flex flex-col gap-2 text-rose-700 animate-in fade-in slide-in-from-top-2">
                    <div className="flex gap-2">
                        <ExclamationTriangleIcon className="w-5 h-5 mt-0.5 shrink-0" />
                        <p className="text-sm font-bold text-wrap break-words">{error}</p>
                    </div>
                    {/* If error is about quota, show quick link to open menu */}
                    {error.includes("Menu") || error.includes("Access Denied") ? (
                         <button 
                            onClick={() => setIsMenuOpen(true)}
                            className="mt-1 text-xs bg-rose-100 hover:bg-rose-200 text-rose-800 py-2 px-4 rounded-lg font-bold w-fit transition-colors"
                         >
                            Open Settings to Check Key
                         </button>
                    ) : null}
                </div>
            )}
            
            {/* --- EXPLANATION / DRAFT EDITOR --- */}
            {explanationDraft && (
                <div className="w-full bg-white rounded-2xl shadow-xl p-6 border-2 border-indigo-100 mt-4 animate-in fade-in slide-in-from-bottom-4">
                     <div className="flex justify-between items-center mb-6">
                         <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                             <PencilSquareIcon className="w-6 h-6 text-indigo-600" />
                             Review & Edit
                         </h2>
                         <button onClick={() => setExplanationDraft(null)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors">
                             <XMarkIcon className="w-6 h-6" />
                         </button>
                     </div>

                     {/* DYNAMIC FORM FIELDS */}
                     <div className="flex flex-col gap-5 mb-8">
                        
                        {/* Title / Pattern */}
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Title / Pattern</label>
                            <input 
                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                value={(explanationDraft as any).pattern || (explanationDraft as any).title || (explanationDraft as any).grammar1 || ""}
                                onChange={(e) => {
                                    const key = explanationDraft.type === 'grammar' ? 'pattern' : explanationDraft.type === 'grammar_comparison' ? 'grammar1' : 'title';
                                    setExplanationDraft({ ...explanationDraft, [key]: e.target.value } as any);
                                }}
                            />
                        </div>

                         {/* Traditional Image Swap */}
                         {explanationDraft.type === 'traditional' && (
                             <div className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50">
                                 <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Change Image</label>
                                 <input type="file" onChange={handleDraftImageChange} accept="image/*" className="w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"/>
                             </div>
                         )}

                         {/* Structure Input (Grammar Only) */}
                         {explanationDraft.type === 'grammar' && (
                             <div>
                                 <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Structure</label>
                                 <input 
                                     className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:ring-2 focus:ring-indigo-500 outline-none"
                                     value={(explanationDraft as any).structure || ""}
                                     onChange={(e) => {
                                          setExplanationDraft({ ...explanationDraft, structure: e.target.value } as any);
                                     }}
                                 />
                             </div>
                         )}

                         {/* Content / Meaning / Usage */}
                         <div>
                             <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                                {explanationDraft.type === 'grammar' ? 'Definition / Meaning' : 'Content'}
                             </label>
                             <textarea 
                                 rows={3}
                                 className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:ring-2 focus:ring-indigo-500 outline-none"
                                 value={(explanationDraft as any).meaning_mm || (explanationDraft as any).korean_passage || (explanationDraft as any).context_mm || ""}
                                 onChange={(e) => {
                                      const key = explanationDraft.type === 'grammar' ? 'meaning_mm' : explanationDraft.type === 'traditional' ? 'korean_passage' : 'context_mm';
                                      setExplanationDraft({ ...explanationDraft, [key]: e.target.value } as any);
                                 }}
                             />
                         </div>

                         {/* Usage Explanation (Grammar Only) */}
                         {explanationDraft.type === 'grammar' && (
                             <div>
                                 <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Usage Explanation</label>
                                 <textarea 
                                     rows={4}
                                     className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:ring-2 focus:ring-indigo-500 outline-none"
                                     value={(explanationDraft as any).usage_mm || ""}
                                     onChange={(e) => {
                                          setExplanationDraft({ ...explanationDraft, usage_mm: e.target.value } as any);
                                     }}
                                 />
                             </div>
                         )}

                         {/* Examples Editor (Grammar Only) */}
                         {explanationDraft.type === 'grammar' && (explanationDraft as any).examples && (
                             <div className="space-y-3">
                                <label className="block text-xs font-bold text-slate-500 uppercase">Examples</label>
                                <div className="flex flex-col gap-4">
                                    {((explanationDraft as any).examples || []).map((ex: any, idx: number) => (
                                        <div key={idx} className="p-4 bg-slate-50 rounded-xl border border-slate-200 relative group">
                                            <div className="absolute -left-2 -top-2 w-6 h-6 bg-slate-800 text-white rounded-full flex items-center justify-center text-xs font-bold shadow-sm">
                                                {idx + 1}
                                            </div>
                                            
                                            {/* Korean Input */}
                                            <div className="mb-2">
                                                <label className="text-[10px] font-bold text-slate-400 uppercase">Korean</label>
                                                <input 
                                                    className="w-full p-2 bg-white border border-slate-200 rounded-lg font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                                    value={ex.kr || ""}
                                                    onChange={(e) => {
                                                        const newExamples = [...(explanationDraft as any).examples];
                                                        newExamples[idx] = { ...newExamples[idx], kr: e.target.value };
                                                        setExplanationDraft({ ...explanationDraft, examples: newExamples } as any);
                                                    }}
                                                />
                                            </div>

                                            {/* Myanmar Input */}
                                            <div>
                                                <label className="text-[10px] font-bold text-slate-400 uppercase">Myanmar</label>
                                                <input 
                                                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-slate-600 focus:ring-2 focus:ring-indigo-500 outline-none font-padauk"
                                                    value={ex.mm || ""}
                                                    onChange={(e) => {
                                                        const newExamples = [...(explanationDraft as any).examples];
                                                        newExamples[idx] = { ...newExamples[idx], mm: e.target.value };
                                                        setExplanationDraft({ ...explanationDraft, examples: newExamples } as any);
                                                    }}
                                                />
                                            </div>

                                            {/* Delete Button (Optional but helpful) */}
                                            <button 
                                                onClick={() => {
                                                    const newExamples = (explanationDraft as any).examples.filter((_: any, i: number) => i !== idx);
                                                    setExplanationDraft({ ...explanationDraft, examples: newExamples } as any);
                                                }}
                                                className="absolute top-2 right-2 text-slate-300 hover:text-rose-500 transition-colors"
                                            >
                                                <XMarkIcon className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))}

                                    {/* Add Example Button */}
                                    <button 
                                        onClick={() => {
                                            const newExamples = [...((explanationDraft as any).examples || []), { kr: "", mm: "" }];
                                            setExplanationDraft({ ...explanationDraft, examples: newExamples } as any);
                                        }}
                                        className="py-2 border-2 border-dashed border-slate-200 rounded-xl text-slate-400 font-bold text-sm hover:bg-slate-50 hover:text-indigo-500 hover:border-indigo-200 transition-all flex items-center justify-center gap-2"
                                    >
                                        <PlusIcon className="w-4 h-4" />
                                        Add Example
                                    </button>
                                </div>
                             </div>
                         )}

                     </div>

                     {/* ACTION BUTTON */}
                     <button 
                         onClick={handleRenderFinalExplanation}
                         className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl font-bold shadow-lg hover:shadow-xl active:scale-[0.98] transition-all flex justify-center items-center gap-2"
                     >
                         <SparklesIcon className="w-5 h-5" />
                         Render Final Card
                     </button>
                </div>
            )}

            {/* --- FINAL CARD PREVIEW --- */}
            {data && !explanationDraft && (
                <div className="mt-4 flex flex-col items-center animate-in fade-in zoom-in duration-500">
                    <div ref={previewContainerRef} style={{ height: containerHeight, width: '100%', position: 'relative' }} className="rounded-2xl shadow-lg overflow-hidden">
                        <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', top: 0, left: 0 }}>
                            <FlashcardCanvas data={data} />
                        </div>
                    </div>

                    <div className="w-full mt-6 flex gap-3">
                        <button
                            onClick={handleGenerate}
                            className="flex-1 flex items-center justify-center gap-2 bg-indigo-100 text-indigo-700 hover:bg-indigo-200 py-4 rounded-2xl font-bold shadow-sm active:scale-95 transition-all"
                        >
                            <ArrowPathIcon className="w-5 h-5" />
                            Regenerate
                        </button>
                        <button
                            onClick={() => handleDownload(captureRef1)}
                            className="flex-1 flex items-center justify-center gap-2 bg-slate-900 text-white py-4 rounded-2xl font-bold shadow-xl active:scale-95 transition-all"
                        >
                            <CloudArrowDownIcon className="w-5 h-5" />
                            Save Image
                        </button>
                    </div>
                </div>
            )}
      </div>

      {/* HIDDEN CAPTURE ZONE: OFF-SCREEN TO PREVENT WHITISH/FADED DOWNLOADS */}
      {data && (
        <div style={{ position: 'fixed', top: 0, left: '-5000px', pointerEvents: 'none' }}>
           <div ref={captureRef1}>
               <FlashcardCanvas data={data} />
           </div>
        </div>
      )}

    </div>
  );
};

export default App;
