
import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';
import html2canvas from 'html2canvas';
import { FlashcardCanvas } from './components/FlashcardCanvas';
import { generateFlashcardContent, LogEntry } from './services/geminiService';
import { getProviderSettings, getWatermarkSettings } from './services/appSettingsService';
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
    ArrowsPointingOutIcon,
    ListBulletIcon,
    PuzzlePieceIcon,
    ScaleIcon,
    TrashIcon,
    PlusIcon,
    PaintBrushIcon
} from '@heroicons/react/24/solid';

const App: React.FC = () => {
  // --- STATE ---
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<FlashcardType>('vocab');
  const [loading, setLoading] = useState(false);
  const [generationLogs, setGenerationLogs] = useState<LogEntry[]>([]);
  
  // Question Number State (For Line Mode mainly)
  const [questionNumber, setQuestionNumber] = useState('');
  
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

  // --- EFFECT: Clear File on Mode Change ---
  useEffect(() => {
    setSelectedFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setQuestionNumber(''); 
  }, [mode]);

  useEffect(() => {
    const loadGeneratedContent = (event: Event) => {
      const content = (event as CustomEvent<FlashcardContent>).detail;
      if (!content?.type) return;
      setMode(content.type);
      setData(content);
      setExplanationDraft(null);
      setIsMenuOpen(false);
      setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 100);
    };
    window.addEventListener('topik:load-generator-content', loadGeneratedContent as EventListener);
    return () => window.removeEventListener('topik:load-generator-content', loadGeneratedContent as EventListener);
  }, []);

  useEffect(() => {
    if (!isMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMenuOpen]);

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
    const providerSettings = getProviderSettings();
    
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
          providerSettings.geminiApiKey,
          providerSettings.glmApiKey,
          providerSettings.cloudflareAccountId,
          providerSettings.cloudflareApiToken,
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
      
      // Apply the single shared Settings watermark without changing card templates.
      const watermark = getWatermarkSettings();
      if (watermark.logo) {
          (result as any).logo = watermark.logo;
          (result as any).logo_settings = {
              opacity: watermark.opacity,
              scale: watermark.scale,
              radius: watermark.radius,
          };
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
          if (providerSettings.geminiApiKey.length > 0) {
              msg = "Your Custom API Key has reached its limit. Please try another key.";
          } else {
              msg = "Gemini API limit reached. Add or replace the key in Settings → API Keys.";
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
    if (!targetRef.current) return;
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

      const canvas = await html2canvas(targetRef.current, {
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
             aria-label="Choose card type"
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

      {/* Card type chooser: one centered layer above the app shell on every screen size. */}
      {isMenuOpen && (
        <div
          className="studio-modal-layer fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-md sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Choose a card type"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setIsMenuOpen(false); }}
        >
          <section className="studio-modal-panel max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl overflow-y-auto rounded-[26px] border border-white/80 bg-white shadow-[0_30px_100px_rgba(15,23,42,0.30)] sm:max-h-[calc(100dvh-3rem)]">
            <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 py-4 backdrop-blur-xl sm:px-6">
              <div>
                <h2 className="text-xl font-black text-slate-950">Choose card type</h2>
                <p className="mt-1 text-xs font-semibold text-slate-500">Select the output you want to generate. Card template designs remain unchanged.</p>
              </div>
              <button type="button" onClick={() => setIsMenuOpen(false)} className="shrink-0 rounded-full bg-slate-100 p-2.5 text-slate-600 transition hover:bg-slate-200" aria-label="Close card type chooser">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </header>

            <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2 sm:gap-3 sm:p-6 lg:grid-cols-3">
              {modes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMode(item.id as FlashcardType);
                    setIsMenuOpen(false);
                    setData(null);
                    setExplanationDraft(null);
                  }}
                  className={`flex min-h-24 items-center gap-3 rounded-2xl border p-4 text-left transition ${mode === item.id ? 'border-indigo-300 bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-800 shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-200 hover:bg-slate-50'}`}
                >
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${mode === item.id ? 'bg-white text-indigo-600 shadow-sm' : 'bg-slate-100 text-slate-500'}`}>
                    <item.icon className="h-6 w-6" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-extrabold">{item.label}</span>
                    <span className="mt-1 block text-[11px] font-semibold leading-snug text-slate-400">{item.desc}</span>
                  </span>
                </button>
              ))}
            </div>

            <footer className="sticky bottom-0 flex flex-col gap-3 border-t border-slate-200/80 bg-slate-50/95 px-4 py-3 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-xs font-semibold text-slate-500">API credentials and watermark are managed once in Settings.</p>
              <button type="button" onClick={() => { setIsMenuOpen(false); window.dispatchEvent(new CustomEvent('topik:open-settings', { detail: 'api' })); }} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold text-indigo-700 shadow-sm">
                Open API Settings
              </button>
            </footer>
          </section>
        </div>
      )}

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
                    {/* Provider errors always route to the one shared Settings panel. */}
                    {error.includes("API") || error.includes("Access Denied") || error.includes("quota") ? (
                         <button 
                            onClick={() => window.dispatchEvent(new CustomEvent('topik:open-settings', { detail: 'api' }))}
                            className="mt-1 text-xs bg-rose-100 hover:bg-rose-200 text-rose-800 py-2 px-4 rounded-lg font-bold w-fit transition-colors"
                         >
                            Open API Settings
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
