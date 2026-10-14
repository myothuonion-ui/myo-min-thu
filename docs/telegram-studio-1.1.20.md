# MT EPS TOPIK 1.1.20 — Telegram Studio

The app keeps its name, account, manual Create flow, existing manual card
themes, Library, Listen and Knowledge. The selected navy/turquoise MT icon
is used in the app shell, Android adaptive launcher and Windows icon.

## Getting started

1. Sign in through Settings and enter your Gemini and NVIDIA keys.
2. Open **Auto → Connection**. Enter your own Telegram bot token and channel
   ID. The bot must be an administrator of that channel.
3. In **Plans**, select chapter ranges, fixed counts or Smart Full Chapter,
   days, timezone, start times, gaps and the questions allowed per run.
4. Choose **Text**, **Built-in Image**, **By question type**, or the existing
   **Telegram Quiz**. Each type independently keeps Mint Studio, Exam Sheet
   or Soft Panels. Customize the logo image, logo text and footer.
5. Save the plan. New plans start with automation disabled. **Generate
   preview** generates drafts and does not publish anything.
6. In **Preview**, inspect each question or choose **Edit card**. Save changes
   to run NVIDIA and Gemini QA again. Image pages are also checked by Gemini;
   changing a listening transcript regenerates its audio.
7. After QA passes, choose a future time and interval, then **Publish to
   queue**. Queue lists the exact publication times in the selected timezone.
8. Enable a plan's automation explicitly to generate and publish future
   scheduled runs automatically while the app is closed.

## Output and editing

- Text posts include the complete passage, question and choices. Long text
  is split into messages without discarding content. Answers and Myanmar
  explanations use Telegram spoilers.
- Image posts use the chosen built-in Studio theme. Reading images grow up
  to 1200 × 2400 and split at paragraph/sentence boundaries when possible.
  The question and four choices stay on one final page. Two to ten images
  are sent as one album and count as one question in the daily cap.
- A passage requiring over ten images is rejected with a clear message;
  choose Text or edit the passage. Image overflow never silently changes
  a Studio question's selected output.
- Listening images/text attach Korean audio and hide the transcript. The
  transcript is editable only in the editor. Delivery failures after any
  partial send require channel inspection; they are never retried blindly.
- PNG/JPEG/WebP logos up to 250 KB are supported. The app logo can be used
  through **Use MT logo**. Header, footer, watermark, hidden and opacity
  options are separate from the editable logo text and footer text.

## Queue controls

- The daily cap applies across every plan owned by the account. It uses the
  daily-limit timezone. An atomic database reservation counts a complete
  album as one question and includes uncertain delivery reservations.
- Global Pause and per-plan Pause stop new generation claims and publication
  claims. A provider request already in flight may finish; its result waits
  for the pause gate. A Telegram HTTP request already accepted cannot be
  withdrawn by Pause.
- Post gaps are at least one minute. Posts over fifteen minutes late and
  questions above the daily cap become Held. They wait for an explicit new
  future time; Resume does not burst-send an overdue queue.
- Edits acquire a revision lease and hold a question before QA. Rejected or
  timed-out edits remain held. The edited text is retained for recovery.
- Preview runs do not advance chapter rotation. Publication promotes their
  drafts atomically and advances rotation. Published questions are preserved.

## Implementation and validation

Studio uses the existing per-account encrypted credentials, Supabase minute
cron and private prepared-media bucket. RLS and service-only RPC grants
protect the new controls table; user ownership is verified by Supabase Auth
before every dashboard, edit and publish action. No production API keys or
channel credentials are added to the source, app or public download.

The shared layout is independent of viewport width. Korean and Myanmar fonts
are bundled locally. HarfBuzz 0.4.13 shapes Myanmar into glyph paths before
resvg 2.6.2 rasterization to avoid overlapping marks in server PNGs. Their
WASM bytes and font files are pinned and included in the Edge deployment.

Validation: 43 application tests, 13 database transaction checks (rolled back,
zero external sends), 30 browser page checks across mobile/desktop and all
three themes, and 21 server-rendered PNG pages. A protected render probe in
the deployed Edge runtime also returned HTTP 200 with zero external sends.
Live Gemini/NVIDIA generation,
TTS and Telegram delivery require the account's configured provider keys and
channel; the validation session did not publish to a real channel.

Commands: `npm ci`, `npm run verify`,
`node --import tsx scripts/render-studio-qa.mjs`.
Android test package remains `com.mteps.topik.dev`, versionCode 13010,
versionName `1.1.20-test`, using the existing stable development certificate.
