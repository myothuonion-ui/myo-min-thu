const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf8');

const oldEffect = `    const savedGlmKey = localStorage.getItem('user_glm_api_key');
    if (savedGlmKey) {
        setGlmApiKey(savedGlmKey);
    }
  }, []);`;

const newEffect = `    const savedGlmKey = localStorage.getItem('user_glm_api_key');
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
  }, []);`;

if (code.includes(oldEffect)) {
    code = code.replace(oldEffect, newEffect);
    fs.writeFileSync('App.tsx', code);
    console.log("Fixed useEffect for CF keys!");
} else {
    console.log("Could not find oldEffect");
}
