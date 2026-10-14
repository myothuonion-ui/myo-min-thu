# MT EPS TOPIK 1.1.21 — simpler Telegram connection

Settings → Database signs into the existing connected Content Bank for content administration. Its URL, credentials, refreshable session and admin authorization are preserved. It does not provide a Telegram account or require a new signup.

Auto → Connection needs only:

1. A bot token from BotFather.
2. A public channel link, @username, private message link (t.me/c/…) or -100… channel ID.

Add the bot as a channel admin with permission to post. Connect checks the bot and channel permission without generating AI content or sending a message. Use **Send test** explicitly to send a test. A private invite-only link cannot identify the channel through the Bot API; use its numeric ID or a private message link.

Gemini/NVIDIA keys belong to API Keys. They are synchronized for question generation and review after connection, and are not required to connect the bot or deliver a prepared, approved post. The Studio themes, preview/edit/publish flow and queue controls from 1.1.20 remain available.

The selected B palette is retained in a smaller, calm MT monogram. Android adaptive and legacy density icons are updated. The app header uses a 32 px contained icon.

## Implementation and validation

Bot ownership is separate from Supabase Auth accounts. The backend validates bot/channel proof before storing a connection and scopes subsequent requests using a private hash of the supplied bot token. Tokens and provider credentials remain encrypted in Vault. Reconnecting with a rotated token revokes the old token's access. Existing signed-in older clients retain their compatibility path; new clients never read the Content Bank login token.

The migration preserves existing Telegram ownership IDs and retargets only three Telegram ownership references. It does not create Auth users, change Auth settings or edit Content Bank tables. The bot-owner table and connection RPC are inaccessible to anon/authenticated database clients. The Edge function validates its own bot proof; scheduler authentication is unchanged.

Validation: 53 application tests include real UI interactions for two-field connection without AI keys, unchanged Content Bank session, separate database sign-in and functioning Telegram after database sign-out. Rolled-back database checks cover independent ownership, no Auth user creation, reconnect, token rotation and private grants. Original counts remained 2 Auth users, 60 chapters, 57 questions and 2 plans. Browser checks cover connection/settings at 360, 390 and 1100 pixels and launcher masks at 48/72 pixels. No real channel messages were sent during validation.

Android test package: com.mteps.topik.dev. VersionCode: 13011. VersionName: 1.1.21-test. Existing development signing certificate is retained.
