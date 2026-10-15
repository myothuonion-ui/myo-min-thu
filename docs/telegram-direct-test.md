# Telegram delivery test and Gemini fallback

The Create generator and Telegram worker previously used different text-model lists. Create tried its next model on failure; the Telegram worker stopped on an exhausted model after one short repeat. Telegram now uses the same text-model fallback list, with an optional server model override tried first. Quota, temporary model errors and timeouts continue to the next model; invalid credentials still stop immediately. Key normalization matches the existing Create sanitizer.

The connection panel now distinguishes a saved connection from confirmed delivery. After saving a bot token and channel, users can type a test message and choose **Send test**. The test rechecks bot identity, channel type and current admin/post permission, then sends the typed text directly. It requires no Gemini or NVIDIA credentials and does not create question-generation or publication jobs. It reports success only when Telegram returns a message ID for the intended channel. The UI shows that ID, the bot/channel and a link to the delivered message. Telegram errors and uncertain delivery outcomes remain visible beside the test action. Unsent connection edits must be saved before testing.

The API keeps the original message string for installed clients and adds receipt fields for the updated UI. No connection auto-send is introduced.

Validation: npm run verify passed (build, TypeScript, 61 tests). Added cases cover delivery without AI keys, typed Myanmar/Korean text, revoked admin rights, upstream send errors, missing receipts, quota/model fallback, timeout fallback, credential failures, and receipt/error UI behavior. Network integration in these tests is mocked; actual delivery to the user channel has not been exercised.

The user selected logo C (book/conversation mark). Version 1.1.22-test includes its mobile/header/desktop assets, Android adaptive and round icons, and versionCode 13012. The application name and development signing identity are retained.
