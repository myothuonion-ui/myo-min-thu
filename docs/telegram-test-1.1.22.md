# MT EPS TOPIK 1.1.22-test

- Apply the selected C conversation/book logo to the app header, Android launcher, and Windows icon. Preserve the application name and 32 px header image. The Android adaptive layer retains its inset and uses the matching blue background.
- Connection → Test channel delivery accepts typed text and sends it directly with the saved bot/channel, independently of AI keys. Current channel admin/post rights are rechecked. A matching Telegram message ID confirms delivery; failures stay visible beside the button.
- Telegram generation and Create share the same Gemini model fallback list. Temporary model, quota and timeout failures try the next model; credential failures remain explicit.
- Android versionCode 13012; versionName 1.1.22-test; package com.mteps.topik.dev. Retain the existing development certificate for updates.

Validation: application build, TypeScript and 61 tests. External provider and Telegram test cases use mocked responses. Actual posting to the user channel still needs confirmation through the app Test button.

Logo preparation: the built-in image tool converted the selected C preview into a full-bleed mobile master while preserving the book/speech mark and mint page. Density sizes and ICO formats were packaged from that master.
