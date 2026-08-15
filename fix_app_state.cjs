const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf8');

// 1. Add state for CF keys
code = code.replace(
    /const \[glmApiKey, setGlmApiKey\] = useState\(''\);/,
    `const [glmApiKey, setGlmApiKey] = useState('');
  const [cfAccountId, setCfAccountId] = useState('');
  const [cfApiToken, setCfApiToken] = useState('');
  const [showCfApiToken, setShowCfApiToken] = useState(false);`
);

// 2. Add local storage load
const oldLoad = `      const savedGlm = localStorage.getItem('user_glm_api_key');
      if (savedGlm) setGlmApiKey(savedGlm);`;
const newLoad = `      const savedGlm = localStorage.getItem('user_glm_api_key');
      if (savedGlm) setGlmApiKey(savedGlm);
      const savedCfAcc = localStorage.getItem('user_cf_account_id');
      if (savedCfAcc) setCfAccountId(savedCfAcc);
      const savedCfTok = localStorage.getItem('user_cf_api_token');
      if (savedCfTok) setCfApiToken(savedCfTok);`;
code = code.replace(oldLoad, newLoad);

// 3. Add to save function
const oldSave = `      localStorage.setItem('user_glm_api_key', trimmedGlm);
      alert("API Keys Saved Successfully!");`;
const newSave = `      localStorage.setItem('user_glm_api_key', trimmedGlm);
      
      const trimmedCfAcc = cfAccountId.trim();
      setCfAccountId(trimmedCfAcc);
      localStorage.setItem('user_cf_account_id', trimmedCfAcc);
      
      const trimmedCfTok = cfApiToken.trim();
      setCfApiToken(trimmedCfTok);
      localStorage.setItem('user_cf_api_token', trimmedCfTok);
      
      alert("API Keys Saved Successfully!");`;
code = code.replace(oldSave, newSave);

// 4. Update the generate call to include the Cloudflare keys
const oldGenCall = `const result = await generateFlashcardContent(input, mode, imageData, motivationHistory, customApiKey.trim(), glmApiKey.trim());`;
const newGenCall = `const result = await generateFlashcardContent(input, mode, imageData, motivationHistory, customApiKey.trim(), glmApiKey.trim(), cfAccountId.trim(), cfApiToken.trim());`;
code = code.replace(oldGenCall, newGenCall);

fs.writeFileSync('App.tsx', code);
console.log("Updated App.tsx state & functions");
