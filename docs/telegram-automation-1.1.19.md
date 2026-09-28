# Telegram automation 1.1.19

The schedule has three output choices: Telegram's native four-choice quiz, the app's green four-choice question card sent as a PNG, and Auto, which selects one output per question. The queue shows the selected design and lets an owner change a pending item. A card is an image with four choices; learners cannot tap its choices to vote. Use native quiz when voting matters. Listening is always an audio quiz; template-only schedules cannot include listening.

Generation runs on Supabase Edge Functions. Gemini creates questions, NVIDIA checks them against the source independently, and Gemini reviews the NVIDIA report and original material. A disagreement rejects the question. Template posts get a further Gemini review of the rendered PNG. A layout failure or unavailable provider blocks publishing and leaves an error in the run history. No provider credentials are committed: users save Gemini and NVIDIA keys in API Keys, then connect their Telegram bot once so the encrypted server copy can run while the app is closed.

## Rollout

1. Apply `supabase/migrations/20260928085741_telegram_design_and_review.sql` to the configured Supabase project using the existing migrations workflow.
2. Deploy `telegram-automation` and `telegram-scheduler` with `supabase/config.toml`, including the static font and WASM files under `functions/_shared/fonts`. The existing pg_cron job calls `telegram-scheduler` every minute with `x-scheduler-secret`; the function must have `verify_jwt = false` for that header-only request. The function still verifies the secret against the server-side database value.
3. Build and distribute the app after deploying the migration and both functions. Reconnect the bot from the app to save and verify the NVIDIA reviewer key. Confirm the bot remains a channel administrator.
4. Use a private test channel: generate a small chapter with Run now, check the three-stage QA and both post designs, then set a future minute, close the app, and verify the scheduler posts at the selected local time. Review the run log for rejections or delivery failures before enabling the production channel.

The renderer bundles Noto Sans KR and Noto Sans Myanmar under the SIL Open Font License (`functions/_shared/fonts/OFL.txt`), plus `resvg-wasm` 2.6.2 under MPL-2.0 ([upstream source](https://github.com/linebender/resvg)). The server card uses the built-in question card's palette and four numbered options; it is a separate rendering implementation. A rendered example was inspected locally. The Supabase runtime and external Gemini/NVIDIA/Telegram APIs need integration testing in the connected project before a live channel rollout.

## Verification

Run `npm run verify`. GitHub CI also bundles the Edge Functions with `esbuild`. The new tests cover scheduled minute rounding, chapter continuation under a per-run limit, output choice, listening safeguards, card text overflow, and token verification.
