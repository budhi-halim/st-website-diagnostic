# Sweet Times performance diagnostic

This test site copies the approved minified release from `budhi-halim/st-website-temp` at commit `83b306cb7c9faf3567329cf96685de7425c825a6` and adds an observational performance recorder. Production JavaScript, stylesheets, images, fonts, effects, resolution, image-loading behavior, and scroll behavior are unchanged.

## Run a test

1. Open the GitHub Pages site in the browser you normally use. The diagnostic loads automatically on either language's landscape page.
2. Wait for the ordinary loading screen to finish. The one-minute countdown begins after the page is fully revealed.
3. Use the page normally. Scroll through image sections and reproduce the issue. On the laptop, include both normal wheel scrolling and native middle-button autoscrolling. The recorder labels middle-button autoscroll as an inference because the browser does not expose its state.
4. Use **Mark issue** when an image is late or motion feels choppy. This records the current time and scroll position without altering the page.
5. At 60 seconds the recorder stops and requests a JSON download. If the browser declines the automatic download, tap **Download report**. It downloads the same retained report. **Finish early** exports a clearly labelled partial run.
6. Keep the Android and Windows reports and share them for comparison. Reload for another run. The JSON filename includes the platform and time.

Try to use the same time-of-day setting, route, and general interaction sequence on both devices. Keep the page visible for the minute. A normal reload can be useful as a second, warm-cache comparison; the report includes available resource timing evidence rather than assuming the cache state.

## Recorded evidence

- Loading-phase resource requests and image state, before the timed minute.
- Per-requestAnimationFrame timestamps, callback intervals, callback lag, document position, scroll deltas, input correlation, and high-refresh cadence estimates.
- Passive pointer, wheel, touch, navigation-key, middle-button, scroll, focus, visibility, resize, orientation, and visual-viewport events.
- Event-loop timer delay; supported Long Tasks, Long Animation Frames with script/forced-layout attribution, Event Timing, layout shifts, paint and navigation timing.
- DOM image identity and native lazy-loading settings, detached preload identity, resource URLs, load/error and application decode timing, viewport arrival, CSS reveal state, visible-but-unready intervals, and supported native Element Timing.
- Toolkit texture readiness, existing effect/scene state, browser/device/network hints, and coarse JS heap estimates when the browser exposes them.
- Diagnostic observer support, sampling limits, dropped records, and measured callback overhead.

## Interpretation limits

The recorder measures main-thread animation-frame cadence, not definitive GPU-presented FPS. Input timestamp age is not input-to-photon latency. Resource transfer completion, decode completion, CSS visibility, and pixels actually reaching the display are distinct. A browser may discard decoded image bitmaps under memory pressure. JS heap counters and width × height × 4 estimates are not total tab/GPU resident memory.

The recorder uses supported browser APIs, reports unsupported fields, samples expensive appearance checks, and bounds retained records. It does not force additional image fetches/decodes, force eager loading, create a graphics context, change quality, intercept native scrolling, or automatically upload the report. Diagnostic capture itself has measurable overhead, which is included in the report.

The requested window is 60 seconds of wall time after loader completion. If the browser/OS suspends the tab, export can only run when it resumes; hidden intervals and deadline delay are reported. The report's timestamps use `performance.timeOrigin` and milliseconds relative to it.

All runtime code is minified. No local build step is needed to serve this repository. This is a diagnostic test repository and is excluded from indexing with `robots.txt` and page metadata.

## Release update — 6 December 2026

The paired production release preserves the approved visuals and actual DOM image preparation. It removes repeated full-resolution photograph decoding during scrolling, coordinates header/chapter measurements before foliage style commits, and avoids rewriting dragging classes when no scrollbar drag is active. The same minified production modules run in both repositories. Stylesheets and original processed images are unchanged.

Recorder 1.0.1 corrects a startup race: a first animation-frame timestamp earlier than capture start is skipped while the next callback remains scheduled. The capture still stops at the 60-second deadline. The observation scope and user controls are unchanged.

## Navigation persistence correction — 6 December 2026

Reading-position persistence now coalesces repeated scrollend events from animated anchor navigation. The existing 160 ms quiet-period scheduler produces one settled-position save instead of saving each animation step. Immediate captures before navigation, locale changes, pagehide and disposal remain. The application update changes no stylesheet or asset. Recorder behavior remains version 1.0.1; only its source-release metadata changes.

Temporary rendering experiment pages have been removed from this deployable tree. Their measurements did not establish a reliable additional optimization or a hardware limit. This update should not be read as a claim that all reported rendering stalls are resolved.
