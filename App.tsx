
import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';
import html2canvas from 'html2canvas';
import { FlashcardCanvas } from './components/FlashcardCanvas';
import { UnifiedCardEditor } from './components/UnifiedCardEditor';
import { DatabaseDraftSaver } from './components/DatabaseDraftSaver';
import { CardFitGuard, type CardFitState } from './components/CardFitGuard';
import { generateFlashcardContent, LogEntry } from './services/geminiService';
import { getBrainLevel, getProviderSettings, getWatermarkSettings, onAppSettingsChanged, setBrainLevel, type BrainLevel } from './services/appSettingsService';
import { saveAndroidCardImage } from './services/androidNativeUpdater';
import { FlashcardContent, FlashcardType } from './types';
import { 
    CheckIcon,
    ChevronDownIcon,
    CloudArrowDownIcon,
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
    PaintBrushIcon,
    TrashIcon
} from '@heroicons/react/24/solid';

type SaveQuality = 'standard' | 'high' | 'maximum';

const SAVE_QUALITY: Record<SaveQuality, { scale: number; jpegQuality: number; label: string }> = {
  standard: { scale: 1, jpegQuality: 0.78, label: 'Standard · smaller file' },
  high: { scale: 1.5, jpegQuality: 0.88, label: 'High · recommended' },
  maximum: { scale: 2, jpegQuality: 0.96, label: 'Maximum · largest file' },
};

const App: React.FC = () => {
  // --- STATE ---
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<FlashcardType>('vocab');
  const [brainLevel, setBrainLevelState] = useState<BrainLevel>(() => getBrainLevel());
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [generationLogs, setGenerationLogs] = useState<LogEntry[]>([]);
  
  // Question Number State (For Line Mode mainly)
  const [questionNumber, setQuestionNumber] = useState('');
  
  // Data State
  const [data, setData] = useState<FlashcardContent | null>(null);
  
  // Explanation Draft State (for Review Mode) - Supports Explanation, Explain Line, Grammar, Traditional, and Grammar Comparison
  const [explanationDraft, setExplanationDraft] = useState<FlashcardContent | null>(null);
  const [originalDraft, setOriginalDraft] = useState<FlashcardContent | null>(null);
  const [finalFit, setFinalFit] = useState<CardFitState>('checking');
  const [saveQuality, setSaveQuality] = useState<SaveQuality>('high');
  const [savingImage, setSavingImage] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  
  // Motivation History
  const [motivationHistory, setMotivationHistory] = useState<string[]>([]);

  // File Upload State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Dynamic Scale State
  const [scale, setScale] = useState(0.2);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const [containerHeight, setContainerHeight] = useState(0);

  // Refs for CAPTURE
  const captureRef1 = useRef<HTMLDivElement>(null);
  const generationRunRef = useRef(0);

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
      setData(null);
      setOriginalDraft(JSON.parse(JSON.stringify(content)));
      setExplanationDraft(JSON.parse(JSON.stringify(content)));
      setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 100);
    };
    window.addEventListener('topik:load-generator-content', loadGeneratedContent as EventListener);
    return () => window.removeEventListener('topik:load-generator-content', loadGeneratedContent as EventListener);
  }, []);

  useEffect(() => onAppSettingsChanged(() => {
    setBrainLevelState(getBrainLevel());
  }), []);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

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

  const selectMode = (nextMode: FlashcardType) => {
    setMode(nextMode);
    setData(null);
    setExplanationDraft(null);
    setOriginalDraft(null);
    setError(null);
  };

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
  
  const clearFile = () => {
    setSelectedFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // --- GENERATE LOGIC ---
  const handleGenerate = async () => {
    if (!input.trim() && !selectedFile && mode !== 'motivation') return;
    const runId = ++generationRunRef.current;
    const providerSettings = getProviderSettings();
    
    setLoading(true);
    setGenerationLogs([]);
    setError(null);
    setData(null);
    setExplanationDraft(null);
    setOriginalDraft(null);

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
          providerSettings.nvidiaModel,
          providerSettings.cloudflareAccountId,
          providerSettings.cloudflareApiToken,
          (log) => {
              if (runId !== generationRunRef.current) return;
              setGenerationLogs(prev => {
                  const existing = prev.findIndex(l => l.step === log.step);
                  if (existing >= 0) {
                      const newLogs = [...prev];
                      newLogs[existing] = log;
                      return newLogs;
                  }
                  return [...prev, log];
              });
          },
          brainLevel,
      );

      if (runId !== generationRunRef.current) return;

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

      // Every source now enters the same editable working-copy flow. This keeps
      // official source records immutable while allowing the resulting card text
      // to be corrected before rendering.
      setOriginalDraft(JSON.parse(JSON.stringify(result)));
      setExplanationDraft(JSON.parse(JSON.stringify(result)));
      setTimeout(() => window.scrollTo({ top: 360, behavior: 'smooth' }), 100);

    } catch (e: any) {
      if (runId !== generationRunRef.current) return;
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
      if (runId === generationRunRef.current) setLoading(false);
    }
  };

  const cancelGeneration = () => {
    generationRunRef.current += 1;
    setLoading(false);
    setGenerationLogs([]);
    setError('Generation cancelled. Your input and attached image were kept.');
  };

  const clearGeneratedResult = () => {
    generationRunRef.current += 1;
    setLoading(false);
    setData(null);
    setExplanationDraft(null);
    setOriginalDraft(null);
    setGenerationLogs([]);
    setError(null);
    setFinalFit('checking');
    setSaveStatus(null);
  };

  // --- EXPLANATION FLOW: FINAL RENDER ---
  const handleRenderFinalExplanation = () => {
      if (explanationDraft) {
          // Inject Question Number again if missing (in case draft logic overwrote it or state persisted)
          if ((explanationDraft.type === 'line' || explanationDraft.type === 'explain_line' || explanationDraft.type === 'simple_line') && questionNumber.trim()) {
               (explanationDraft as any).question_number = questionNumber.trim();
          }
          setData(explanationDraft);
          if (explanationDraft.type === 'motivation') {
              setMotivationHistory(prev => [...prev, (explanationDraft as any).korean_quote]);
          }
          setExplanationDraft(null); // Clear draft, show final
          setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 100);
      }
  };

  // --- DOWNLOAD LOGIC ---
  const handleDownload = async (targetRef: React.RefObject<HTMLDivElement | null>) => {
    if (!targetRef.current) return;
    if (savingImage) return;
    setSavingImage(true);
    setSaveStatus('Preparing image…');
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
      
      const quality = SAVE_QUALITY[saveQuality];
      const downloadScale = isRemaster ? Math.max(1, quality.scale - 0.25) : quality.scale;
      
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
      
      const fileName = `mt-eps-topik-card-${mode}-${Date.now()}.${fileExt}`;
      const nativeSave = saveAndroidCardImage(
        fileName,
        fileType,
        canvas.toDataURL(fileType, quality.jpegQuality).split(',')[1] || '',
      );

      if (nativeSave) {
        await nativeSave;
        setSaveStatus(`Saved to Pictures / MT EPS TOPIK · ${quality.label}`);
      } else {
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Image encoding failed.')), fileType, quality.jpegQuality);
        });
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = fileName;
        link.href = objectUrl;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        setSaveStatus(`Download started · ${quality.label}`);
      }
    } catch (err: any) {
      console.warn(err);
      setSaveStatus(err?.message || 'Save failed. Please try again.');
    } finally {
      setSavingImage(false);
    }
  };

  return (
    <div className="ink-generator-page min-h-screen font-sans relative">
      {/* 3. MAIN CONTENT */}
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-2 py-2 sm:px-5 sm:py-5">

            {/* INPUT SECTION */}
            <div className="flex flex-col gap-3">
                <section className="ink-generator-compose" ref={dropdownRef}>
                  <label htmlFor="card-type-select" className="ink-field-label">Card type</label>
                  <select
                    id="card-type-select"
                    value={mode}
                    onChange={(event) => selectMode(event.target.value as FlashcardType)}
                    className="sr-only"
                    aria-describedby="card-type-description"
                  >
                    {modes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setDropdownOpen((open) => !open)}
                      aria-expanded={dropdownOpen}
                      aria-haspopup="listbox"
                      className="ink-card-type-select ink-dropdown-trigger flex w-full items-center justify-between gap-3 text-left"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {currentModeInfo && (
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#e3f1e7] text-[#1c604e]">
                            <currentModeInfo.icon className="h-4 w-4" />
                          </span>
                        )}
                        <span className="truncate">{currentModeInfo?.label}</span>
                      </span>
                      <ChevronDownIcon className={`h-4 w-4 shrink-0 text-[#647b72] transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {dropdownOpen && (
                      <div role="listbox" aria-label="Card types" className="ink-dropdown-menu">
                        {modes.map((item) => {
                          const Icon = item.icon;
                          const active = item.id === mode;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="option"
                              aria-selected={active}
                              onClick={() => {
                                selectMode(item.id as FlashcardType);
                                setDropdownOpen(false);
                              }}
                              className={`ink-dropdown-item ${active ? 'is-selected' : ''}`}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${active ? 'bg-[#277b62] text-white' : 'bg-[#f5f7f3] text-[#647b72]'}`}>
                                  <Icon className="h-3.5 w-3.5" />
                                </span>
                                <span className="truncate">{item.label}</span>
                              </span>
                              {active && <CheckIcon className="h-4 w-4 shrink-0 text-[#277b62]" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <p id="card-type-description" className="ink-card-type-description">{currentModeInfo?.desc}</p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e8efe9] pt-2.5">
                    <span className="text-xs font-bold text-[#647b72]">Brain Level</span>
                    <div className="ink-brain-pill" role="group" aria-label="Brain Level">
                      {(['normal', 'medium', 'hard'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setBrainLevelState(setBrainLevel(lvl))}
                          className={`ink-brain-btn ${brainLevel === lvl ? 'is-active' : ''}`}
                        >
                          {lvl === 'normal' ? 'Normal' : lvl === 'medium' ? 'Medium' : 'Hard'}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {/* QUESTION NUMBER INPUT (Line Mode AND Explain Line Mode AND Simple Line Mode) */}
                {(mode === 'line' || mode === 'explain_line' || mode === 'simple_line') && (
                    <div className="ink-question-number flex items-center gap-3 p-3">
                        <span className="pl-1 text-sm font-bold uppercase">Question No:</span>
                        <input 
                            type="text"
                            inputMode="numeric"
                            value={questionNumber}
                            onChange={(e) => setQuestionNumber(e.target.value)}
                            placeholder="#"
                            className="w-16 p-2 text-center font-bold focus:outline-none"
                        />
                    </div>
                )}

                <div className="relative group">
                    <textarea 
                        className="ink-generator-input w-full p-4 pr-14 text-lg leading-relaxed font-noto"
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
                                className={`ink-attach-button p-2 transition-all ${selectedFile ? 'is-selected' : ''}`}
                                aria-label="Attach source image"
                            >
                                <PaperClipIcon className="w-6 h-6" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Image Preview */}
            {imagePreview && (
                <div className="ink-image-preview relative overflow-hidden h-40">
                    <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                    <button onClick={clearFile} className="absolute top-2 right-2 bg-black/50 text-white p-1 rounded-full" aria-label="Remove attached image">
                        <XMarkIcon className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* GENERATE BTN */}
            <button 
                onClick={loading ? cancelGeneration : handleGenerate}
                className={`ink-generate-button w-full py-4 font-bold text-lg transition-all flex items-center justify-center gap-3 ${loading ? 'is-cancelling' : ''}`}
            >
                {loading ? "Cancel generation" : (
                    <>
                       <SparklesIcon className="w-6 h-6" />
                       Generate {currentModeInfo?.label || 'Card'}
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
            {explanationDraft && originalDraft && (
              <UnifiedCardEditor
                draft={explanationDraft}
                original={originalDraft}
                onChange={setExplanationDraft}
                onCancel={clearGeneratedResult}
                onFinalize={handleRenderFinalExplanation}
              />
            )}

            {/* --- FINAL CARD PREVIEW --- */}
            {data && !explanationDraft && (
                <div className="mt-4 flex flex-col items-center animate-in fade-in zoom-in duration-500">
                    <div className="mb-3 w-full"><CardFitGuard content={data} onChange={setFinalFit} compact /></div>
                    <div ref={previewContainerRef} style={{ height: containerHeight, width: '100%', position: 'relative' }} className="rounded-2xl shadow-lg overflow-hidden">
                        <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', top: 0, left: 0 }}>
                            <FlashcardCanvas data={data} />
                        </div>
                    </div>

                    <div className="mt-5 grid w-full gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
                      <label htmlFor="save-quality" className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Image resolution</label>
                      <select
                        id="save-quality"
                        aria-label="Save quality"
                        value={saveQuality}
                        onChange={(event) => { setSaveQuality(event.target.value as SaveQuality); setSaveStatus(null); }}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-extrabold text-slate-800 outline-none focus:border-indigo-500"
                      >
                        {Object.entries(SAVE_QUALITY).map(([value, option]) => <option key={value} value={value}>{option.label}</option>)}
                      </select>
                    </div>
                    {saveStatus && <div role="status" className="mt-2 w-full rounded-xl bg-slate-100 px-3 py-2 text-center text-xs font-bold text-slate-700">{saveStatus}</div>}

                    <DatabaseDraftSaver content={data} />

                    <div className="w-full mt-3 flex gap-3">
                        <button
                            onClick={() => {
                                if (!data) return;
                                if (!originalDraft) setOriginalDraft(JSON.parse(JSON.stringify(data)));
                                setExplanationDraft(JSON.parse(JSON.stringify(data)));
                            }}
                            className="flex-1 flex items-center justify-center gap-2 bg-indigo-100 text-indigo-700 hover:bg-indigo-200 py-4 rounded-2xl font-bold shadow-sm active:scale-95 transition-all"
                        >
                            <PencilSquareIcon className="w-5 h-5" />
                            Edit Card
                        </button>
                        <button
                            onClick={() => handleDownload(captureRef1)}
                            disabled={savingImage}
                            className="flex-1 flex items-center justify-center gap-2 bg-slate-900 text-white py-4 rounded-2xl font-bold shadow-xl active:scale-95 transition-all disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
                        >
                            <CloudArrowDownIcon className="w-5 h-5" />
                            {savingImage ? 'Exporting…' : 'Export Image'}
                        </button>
                        <button
                            onClick={clearGeneratedResult}
                            className="flex items-center justify-center gap-2 border-2 border-rose-600 bg-transparent px-4 py-4 font-bold text-rose-700 active:scale-95"
                            aria-label="Clear generated card"
                        >
                            <TrashIcon className="h-5 w-5" />
                            <span className="hidden sm:inline">Clear</span>
                        </button>
                    </div>
                </div>
            )}
      </div>

      {/* HIDDEN CAPTURE ZONE: OFF-SCREEN TO PREVENT WHITISH/FADED DOWNLOADS */}
      {data && (
        <div style={{ position: 'fixed', top: 0, left: '-5000px', pointerEvents: 'none' }}>
           <div ref={captureRef1}>
               <FlashcardCanvas data={data} broadcast={false} />
           </div>
        </div>
      )}

    </div>
  );
};

export default App;
