const fs = require('fs');
const path = './App.tsx';
let code = fs.readFileSync(path, 'utf8');

// Add glmApiKey state
code = code.replace(
  "const [customApiKey, setCustomApiKey] = useState('');",
  "const [customApiKey, setCustomApiKey] = useState('');\n  const [glmApiKey, setGlmApiKey] = useState('');"
);
code = code.replace(
  "const [showApiKey, setShowApiKey] = useState(false); // Toggle visibility",
  "const [showApiKey, setShowApiKey] = useState(false); // Toggle visibility\n  const [showGlmApiKey, setShowGlmApiKey] = useState(false);"
);

// Load on mount
code = code.replace(
  "setCustomApiKey(savedKey);\n    }",
  "setCustomApiKey(savedKey);\n    }\n    const savedGlmKey = localStorage.getItem('user_glm_api_key');\n    if (savedGlmKey) {\n        setGlmApiKey(savedGlmKey);\n    }"
);

// On change handler
code = code.replace(
  "const handleApiKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {\n      setCustomApiKey(e.target.value);\n  };",
  "const handleApiKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {\n      setCustomApiKey(e.target.value);\n  };\n  const handleGlmApiKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {\n      setGlmApiKey(e.target.value);\n  };"
);

// Save to storage
code = code.replace(
  "localStorage.setItem('user_gemini_api_key', trimmed);\n      alert(\"API Key Saved Successfully!\");",
  "localStorage.setItem('user_gemini_api_key', trimmed);\n      const trimmedGlm = glmApiKey.trim();\n      setGlmApiKey(trimmedGlm);\n      localStorage.setItem('user_glm_api_key', trimmedGlm);\n      alert(\"API Keys Saved Successfully!\");"
);

// Call to generateFlashcardContent
code = code.replace(
  "const result = await generateFlashcardContent(input, mode, imageData, motivationHistory, customApiKey.trim());",
  "const result = await generateFlashcardContent(input, mode, imageData, motivationHistory, customApiKey.trim(), glmApiKey.trim());"
);

// Update UI
const settingsUI = `
                      <div className="flex flex-col gap-2">
                          <label className="text-sm font-medium text-gray-700">Gemini API Key (Eyes/Judge)</label>
                          <div className="flex items-center gap-2">
                            <input 
                              type={showApiKey ? "text" : "password"}
                              className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border"
                              placeholder="AIzaSy..." 
                              value={customApiKey}
                              onChange={handleApiKeyChange}
                            />
                            <button 
                              onClick={() => setShowApiKey(!showApiKey)} 
                              className="p-2 bg-gray-200 rounded-md hover:bg-gray-300"
                            >
                              {showApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                            </button>
                          </div>
                          
                          <label className="text-sm font-medium text-gray-700 mt-2">GLM-5.2 API Key (Brain) - Zhipu</label>
                          <div className="flex items-center gap-2">
                            <input 
                              type={showGlmApiKey ? "text" : "password"}
                              className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border"
                              placeholder="Optional (Fallback to Gemini if empty)" 
                              value={glmApiKey}
                              onChange={handleGlmApiKeyChange}
                            />
                            <button 
                              onClick={() => setShowGlmApiKey(!showGlmApiKey)} 
                              className="p-2 bg-gray-200 rounded-md hover:bg-gray-300"
                            >
                              {showGlmApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                            </button>
                          </div>
                      </div>
`;

// Replace the old UI block. This is slightly tricky, I need to match the specific JSX block.
// The old block looks like:
/*
                      <div className="flex items-center gap-2">
                            <input 
                              type={showApiKey ? "text" : "password"}
                              className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border"
                              placeholder="Paste Custom Gemini API Key here..." 
                              value={customApiKey}
                              onChange={handleApiKeyChange}
                            />
                            <button 
                              onClick={() => setShowApiKey(!showApiKey)} 
                              className="p-2 bg-gray-200 rounded-md hover:bg-gray-300"
                            >
                              {showApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                            </button>
                      </div>
*/

const oldUi = `<div className="flex items-center gap-2">
                            <input 
                              type={showApiKey ? "text" : "password"}
                              className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border"
                              placeholder="Paste Custom Gemini API Key here..." 
                              value={customApiKey}
                              onChange={handleApiKeyChange}
                            />
                            <button 
                              onClick={() => setShowApiKey(!showApiKey)} 
                              className="p-2 bg-gray-200 rounded-md hover:bg-gray-300"
                            >
                              {showApiKey ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                            </button>
                      </div>`;

code = code.replace(oldUi, settingsUI);

fs.writeFileSync(path, code);
console.log("Updated App.tsx successfully.");
