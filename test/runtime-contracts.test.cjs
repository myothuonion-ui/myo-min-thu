const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const navigationOrder = (content) => [...content.matchAll(/\{ id: '([^']+)', label:/g)].map((match) => match[1]).join(',');

test('branding and core web assets are bundled locally', () => {
  const sourceHtml = read('index.html');
  const builtHtml = read('dist/index.html');
  assert.match(sourceHtml, /<title>MT EPS TOPIK<\/title>/);
  assert.doesNotMatch(sourceHtml, /TOPIK Flashcard Generator/i);
  assert.doesNotMatch(sourceHtml, /cdn\.tailwindcss|html2canvas\.hertzen|aistudiocdn/i);
  assert.doesNotMatch(builtHtml, /cdn\.tailwindcss|html2canvas\.hertzen|aistudiocdn/i);
  assert.match(builtHtml, /\.\/assets\/[^"']+\.css/);
  assert.match(builtHtml, /\.\/assets\/[^"']+\.js/);
});

test('Generator has no duplicate credential form and reads shared Settings', () => {
  const app = read('App.tsx');
  const settings = read('components/AppSettingsPanel.tsx');
  const service = read('services/appSettingsService.ts');
  assert.doesNotMatch(app, /user_gemini_api_key|Gemini API Key \(Text & Logic\)|Save All Keys/);
  assert.match(app, /getProviderSettings\(\)/);
  assert.match(settings, /saveProviderSettings/);
  assert.match(service, /user_gemini_api_key/);
});

test('primary navigation uses full-page workspaces and keeps only secondary dialogs modal', () => {
  for (const file of [
    'components/AppSettingsPanel.tsx',
    'components/KnowledgeImportPanel.tsx',
    'components/ListeningGeneratorPanel.tsx',
  ]) {
    const content = read(file);
    assert.match(content, /embedded/);
    assert.match(content, /studio-workspace-page/);
    assert.match(content, /role=\{embedded \? 'region' : 'dialog'\}/);
  }
  const generator = read('App.tsx');
  assert.doesNotMatch(generator, /studio-modal-layer|Choose a card type/);
  const updater = read('components/DesktopUpdatePanel.tsx');
  assert.match(updater, /studio-modal-layer/);
  assert.match(updater, /z-\[120\]/);
  assert.match(updater, /role="dialog"/);
  const shell = read('index.tsx');
  const library = read('components/LibraryWorkspace.tsx');
  const navigation = read('components/PremiumWorkspaceShell.tsx');
  assert.match(shell, /<LibraryWorkspace \/>/);
  assert.match(library, /<DatabaseSourcePanel embedded \/>/);
  assert.doesNotMatch(library, /KnowledgeImportPanel|LibraryTab/);
  assert.match(shell, /<KnowledgeImportPanel embedded \/>/);
  assert.match(shell, /<AppSettingsPanel embedded \/>/);
  assert.match(navigation, /data-ui-design="balance-studio"/);
  for (const label of ['Create', 'Library', 'Listen', 'Auto', 'Settings']) {
    assert.match(navigation, new RegExp(`label: '${label}'`));
  }
  assert.match(read('premium-shell.css'), /\.studio-workspace-page/);
});

test('approved Generator dropdown, centered Create navigation, and Library page scroll are retained', () => {
  const app = read('App.tsx');
  const db = read('components/DatabaseSourcePanel.tsx');
  const css = read('premium-shell.css');
  assert.match(app, /ink-generator-compose/);
  assert.match(app, /id="card-type-select"/);
  assert.match(app, /<select[\s\S]*\{modes\.map/);
  assert.doesNotMatch(app, /ink-quick-card-types|quickModeOrder|Choose card type/);
  assert.match(navigationOrder(read('components/PremiumWorkspaceShell.tsx')), /^library,listening,generator,auto,settings$/);
  assert.match(read('components/PremiumWorkspaceShell.tsx'), /aria-label="Knowledge"/);
  assert.match(css, /\.ink-nav-create/);
  assert.match(css, /--ink-paper: #f5f7f3/);
  assert.match(css, /--ink-red: #277b62/);
  assert.doesNotMatch(app, /5-Line Custom Icon/);
  assert.match(db, /library-page-scroll-content/);
  assert.match(db, /library-page-scroll-content/);
  assert.match(css, /\.ink-library/);
  assert.match(css, /overflow: visible !important/);
  assert.match(css, /padding: calc\(18px \+ env\(safe-area-inset-top\)\) 8px calc\(116px \+ env\(safe-area-inset-bottom\)\)/);
});

test('Library exposes only Generator Input while rollback question data stays untouched', () => {
  const panel = read('components/DatabaseSourcePanel.tsx');
  const service = read('services/chapterKnowledgeService.ts');
  const edge = read('supabase/functions/chapter-context/index.ts');
  assert.match(panel, /Generator Input/);
  assert.match(panel, /Chapter 1–60/);
  assert.match(panel, /title: 'Official textbook'/);
  assert.match(panel, /title: 'Verified knowledge'/);
  assert.doesNotMatch(panel, /getDatabaseQuestions|Official question list|Filter questions|Select & Load/);
  assert.match(service, /getContentAdminAccessToken/);
  assert.match(service, /view=questions/);
  assert.match(edge, /requireAdmin\(req\)/);
  assert.match(edge, /content_admins\?select=email/);
  assert.match(edge, /question_options/);
  assert.match(edge, /question_solutions/);
  assert.match(edge, /chapter_textbook_pages/);
  assert.match(edge, /textbookPageCount/);
  assert.match(panel, /official textbook text, verified knowledge, or both/);
  assert.doesNotMatch(panel, />Full chapter text</);
  assert.doesNotMatch(panel, />Supplementary atoms</);
});

test('NVIDIA endpoint is fixed while the selected model is shared by every generator', () => {
  const settingsService = read('services/appSettingsService.ts');
  const settingsPanel = read('components/AppSettingsPanel.tsx');
  const server = read('server.ts');
  const androidServer = read('android/app/src/main/java/com/mteps/topik/LocalAppServer.kt');
  const generator = read('services/geminiService.ts');
  const listening = read('services/listeningService.ts');
  const knowledge = read('services/knowledgeImportService.ts');
  const catalog = read('services/nvidiaModelCatalog.ts');
  assert.match(settingsService, /https:\/\/integrate\.api\.nvidia\.com\/v1/);
  assert.match(settingsService, /user_nvidia_model/);
  assert.match(settingsPanel, /Fixed NVIDIA endpoint/);
  assert.match(settingsPanel, /Refresh models/);
  assert.match(settingsPanel, /Recommended Models/);
  assert.match(settingsPanel, /All Compatible Chat Models/);
  assert.match(settingsPanel, /Vision Models/);
  assert.match(settingsPanel, /Advanced NVIDIA services/);
  assert.match(settingsPanel, /Test Model/);
  assert.match(catalog, /google\/gemma-4-31b-it/);
  assert.match(catalog, /deepseek-ai\/deepseek-v4-flash-0731/);
  assert.match(catalog, /z-ai\/glm-5\.2/);
  assert.match(catalog, /const recommended = RECOMMENDED_NVIDIA_MODELS/);
  assert.match(settingsPanel, /GLM 5\.2 stays in Recommended Models/);
  assert.match(server, /\/api\/nvidia-models/);
  assert.match(androidServer, /\/api\/nvidia-models/);
  for (const source of [generator, listening, knowledge]) {
    assert.match(source, /model: nvidiaModel/);
  }
});

test('card save offers quality choice and Android gallery persistence without fit-state blocking', () => {
  const app = read('App.tsx');
  const saver = read('components/DatabaseDraftSaver.tsx');
  const edge = read('supabase/functions/save-draft/index.ts');
  const bridge = read('services/androidNativeUpdater.ts');
  const native = read('android/app/src/main/java/com/mteps/topik/EpsAndroidNative.kt');
  assert.match(app, /Image resolution/);
  assert.match(app, /standard: \{ scale: 1/);
  assert.match(app, /maximum: \{ scale: 2/);
  assert.match(app, /saveAndroidCardImage/);
  assert.doesNotMatch(app, /disabled=\{finalFit === 'checking' \|\| finalFit === 'overflow'\}/);
  assert.match(bridge, /saveBase64File/);
  assert.match(native, /MediaStore\.Images\.Media\.EXTERNAL_CONTENT_URI/);
  assert.match(native, /Pictures\/MT EPS TOPIK|DIRECTORY_PICTURES/);
  assert.match(app, /<DatabaseDraftSaver content=\{data\} \/>/);
  for (const quality of ['Draft', 'Reviewed', 'Approved']) assert.match(saver, new RegExp(`label: '${quality}'`));
  assert.match(saver, /Nothing is saved until you press Save/);
  assert.match(edge, /status: 'review'/);
  assert.match(edge, /verificationStatus: 'human_approved'/);
});

test('Knowledge import requires an editable preview and explicit user approval before save', () => {
  const panel = read('components/KnowledgeImportPanel.tsx');
  assert.match(panel, /Attach image or document/);
  assert.match(panel, /AI extraction preview/);
  assert.match(panel, /I reviewed these items/);
  assert.match(panel, /Save Verified Knowledge/);
  assert.doesNotMatch(panel, /const extractAndSave/);
});

test('all generated and database cards enter the editable fit-checked working copy', () => {
  const app = read('App.tsx');
  const editor = read('components/UnifiedCardEditor.tsx');
  const fit = read('components/CardFitGuard.tsx');
  const source = read('components/DatabaseSourcePanel.tsx');
  assert.match(app, /setOriginalDraft/);
  assert.match(app, /<UnifiedCardEditor/);
  assert.match(app, /<CardFitGuard/);
  assert.doesNotMatch(source, /dispatchEvent\(new CustomEvent\('topik:generated-content'/);
  assert.match(editor, /official source remains unchanged/i);
  assert.match(editor, /Shorten text to continue/);
  assert.match(fit, /overflow/);
  assert.match(fit, /querySelectorAll\('\*'\)/);
  assert.match(fit, /node\.scrollWidth > node\.clientWidth/);
});

test('question quality gate and Listening approval flow are deterministic and recoverable', () => {
  const validation = read('services/generationValidationService.ts');
  const listeningService = read('services/listeningService.ts');
  const listeningPanel = read('components/ListeningGeneratorPanel.tsx');
  const settings = read('components/AppSettingsPanel.tsx');
  assert.match(validation, /Exactly four answer choices are required/);
  assert.match(validation, /Correct answer must match exactly one answer choice/);
  assert.match(listeningService, /options: \{ includeAudio\?: boolean \} = \{\}/);
  assert.match(listeningService, /generateListeningVoiceSample/);
  assert.match(listeningPanel, /Generate editable draft/);
  assert.match(listeningPanel, /Cancel generation/);
  assert.match(settings, /Generate voice sample/);
});

test('Android shell bundles web assets and keeps native runtime bridges intact', () => {
  const activity = read('android/app/src/main/java/com/mteps/topik/MainActivity.kt');
  const server = read('android/app/src/main/java/com/mteps/topik/LocalAppServer.kt');
  const updater = read('android/app/src/main/java/com/mteps/topik/EpsAndroidNative.kt');
  const network = read('android/app/src/main/res/xml/network_security_config.xml');
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  const gradle = read('android/app/build.gradle.kts');
  const workflow = read('.github/workflows/android-build.yml');
  assert.match(activity, /domStorageEnabled = true/);
  assert.match(activity, /WebChromeClient/);
  assert.match(activity, /onShowFileChooser/);
  assert.match(activity, /MIXED_CONTENT_NEVER_ALLOW/);
  assert.match(server, /assets\.open\(path\)/);
  assert.match(server, /\/api\/health/);
  assert.match(server, /\/api\/glm-chat/);
  assert.match(server, /\/api\/generate-image/);
  assert.match(updater, /MessageDigest\.getInstance\("SHA-256"\)/);
  assert.match(network, /cleartextTrafficPermitted="true"/);
  assert.match(network, />127\.0\.0\.1</);
  assert.match(manifest, /FileProvider/);
  assert.match(manifest, /REQUEST_INSTALL_PACKAGES/);
  assert.match(manifest, /android:icon="@mipmap\/ic_launcher"/);
  assert.match(manifest, /android:roundIcon="@mipmap\/ic_launcher"/);
  assert.match(gradle, /test-signing\.jks/);
  assert.match(gradle, /signingConfig = signingConfigs\.getByName\("debug"\)/);
  assert.match(updater, /raw\.githubusercontent\.com\/myothuonion-ui\/mt-eps-topik-releases\/main\/downloads/);
  assert.match(workflow, /5315a2e874836916956c0b15b8eb442e08c7bc1cea383a69945287f8b5e1dbd5/);
  assert.ok(fs.existsSync(path.join(root, 'android/app/test-signing.jks')), 'missing stable development signing key');
  assert.ok(fs.existsSync(path.join(root, 'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml')), 'missing adaptive MT icon');
  assert.ok(fs.existsSync(path.join(root, 'android/app/src/main/res/drawable-nodpi/mt_logo.png')), 'missing MT icon image');
});

test('Admin sessions remain refreshable and service-role secrets stay server-side', () => {
  const auth = read('services/supabaseAdminAuthService.ts');
  const saveDraft = read('supabase/functions/save-draft/index.ts');
  assert.match(auth, /refresh_token/);
  assert.match(auth, /refreshSession/);
  assert.doesNotMatch(auth, /service_role/i);
  assert.match(saveDraft, /SUPABASE_SECRET_KEYS/);
  assert.match(saveDraft, /requireContentAdmin/);
});

test('Telegram automation is multi-user, Vault-backed, chapter-aware, and server-scheduled', () => {
  const panel = read('components/TelegramAutomationPanel.tsx');
  const service = read('services/telegramAutomationService.ts');
  const settings = read('components/AppSettingsPanel.tsx');
  const api = read('supabase/functions/telegram-automation/index.ts');
  const scheduler = read('supabase/functions/telegram-scheduler/index.ts');
  const worker = read('supabase/functions/_shared/telegram-automation.ts');
  const baseMigration = read('supabase/migrations/20260923123000_add_telegram_automation.sql');
  const publicMigration = read('supabase/migrations/20260926003500_public_telegram_connections.sql');

  assert.match(settings, /TelegramAutomationPanel/);
  assert.match(panel, /Bot Token/);
  assert.match(panel, /Channel link or ID/);
  assert.match(service, /getSavedTelegramBotToken/);
  assert.doesNotMatch(service, /getContentAdminAccessToken/);
  assert.match(panel, /Sequential rotation/);
  assert.match(panel, /Random chapters/);
  assert.match(panel, /Apply template to all selected chapters/);
  assert.match(panel, /Use range/);
  assert.match(panel, /Unlimited · all planned/);
  assert.match(panel, /Gap between posts/);
  assert.match(panel, /no 60-question global cap/i);
  assert.match(panel, /Fixed counts/);
  assert.match(panel, /Smart full chapter/);
  for (const type of ['vocab', 'grammar', 'blank', 'reading', 'listening']) assert.match(service, new RegExp(`'${type}'`));

  assert.doesNotMatch(service, /bot\d+:[A-Za-z0-9_-]+/);
  assert.doesNotMatch(worker, /Deno\.env\.get\('TELEGRAM_BOT_TOKEN'\)/);
  assert.doesNotMatch(worker, /Deno\.env\.get\('GEMINI_API_KEY'\)/);
  assert.doesNotMatch(worker, /at most 60 questions per run/);
  assert.match(worker, /telegram_store_user_connection/);
  assert.match(worker, /telegram_get_user_connection_secret/);
  assert.match(worker, /plansForRun/);
  assert.match(worker, /GEMINI_TEXT_MODELS/);
  assert.match(read('services/geminiService.ts'), /GEMINI_TEXT_MODELS/);
  assert.match(worker, /processGenerationQueue/);
  assert.match(worker, /publishDuePosts/);
  assert.match(worker, /exact_hash/);
  assert.match(worker, /correct_option_ids/);
  assert.match(api, /requireUser\(req\)/);
  assert.match(api, /owner_id=eq/);
  assert.match(scheduler, /requireSchedulerSecret\(req\)/);
  assert.match(scheduler, /processGenerationQueue\(1\)/);
  assert.match(scheduler, /publishDuePosts\(20\)/);
  assert.match(baseMigration, /create extension if not exists pg_cron/);
  assert.match(baseMigration, /\* \* \* \* \*/);
  assert.match(publicMigration, /telegram_user_connections/);
  assert.match(publicMigration, /vault\.create_secret/);
  assert.match(publicMigration, /vault\.decrypted_secrets/);
  assert.match(publicMigration, /revoke all on function public\.telegram_get_user_connection_secret/);
});


