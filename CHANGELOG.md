# Changelog

All notable project changes are documented in this file.

## [1.34] - 2026-12-20

### Fixed

- Restored the ChatGPT button after ChatGPT moved prompts and generated images into separate transcript items. Each image is paired with the nearest preceding prompt, and skipped when its own prompt is not rendered.
- Preserved line breaks in ChatGPT prompts.

## [1.33] - 2026-12-19

### Changed

- Kept Gemini's image overflow menu invisible while the extension opens it to trigger `Download`, removing the brief menu flash. Menus opened by the user are unaffected.

## [1.32] - 2026-12-19

### Fixed

- Recognized Gemini's `Download` menu item when the icon ligature and an English label are joined as `downloadDownload`, which left the image menu open without downloading.
- Captured full-size Gemini files named `Gemini_Generated_Image.<ext>` without the trailing identifier.

## [1.31] - 2026-12-19

### Fixed

- Added support for Google Gemini's new React / Base UI conversation DOM (`<section data-test-id="user-query">`, `<section data-test-id="model-response">`, `[data-testid="user-prompt-content"]`, `[data-testid="image-media-container"]`, `[data-model-response-turn-id]`, lexical composer, and `Selected model:` label) while keeping legacy DOM compatibility.
- Added direct `Try again` action support for Gemini's new `[data-testid="response-regenerate-button"]` control and excluded response-level `response-more-button` from image overflow menu matching.
- Mounted the overlay control on the outer image card wrapper when Gemini wraps `<img>` inside a `<button>` element.

## [1.30] - 2026-12-09

### Fixed

- Added fallback prompt extraction for Gemini template and image-only user turns that do not contain typed `.query-text` / `.query-text-line` text.
- Recognized `blob:` generated images inside custom Gemini Images/Hydrogen wrappers when a native download control or overflow menu trigger is nearby.

## [1.29] - 2026-12-09

### Fixed

- Added support for Gemini's updated image card overflow menu (`•••` next to `Edit`), automatically opening the menu and triggering its `Download` item to capture full-size images.
- Expanded Gemini native download control detection to cover open Shadow DOM roots, `.google-symbols` / `.material-symbols-*` icons, localized download labels, `download-generated-image-button`, and additional image/response containers.
- Added live re-resolution and hover signals when a cached full-size download control is missing, disconnected, or initially disabled.

## [1.28] - 2026-11-04

### Fixed

- Removed invalid top-level `"offscreen"` key from `manifest.json` that caused `Unrecognized manifest key 'offscreen'` error in Chrome. Manifest V3 configures offscreen documents programmatically via `chrome.offscreen.createDocument()`.
- Updated manifest verification scripts to align with Chrome Manifest V3 specification.

## [1.27] - 2026-09-25

### Changed

- Rebranded the extension as PromptKeep.
- Replaced the extension and in-page download button artwork with the PromptKeep `P` mark.
- Updated the public repository and release naming.

## [1.26] - 2026-09-25

### Fixed

- Fixed Gemini rescans selecting the extension's own download button instead of
  the native full-size download control.

## [1.25] - 2026-09-25

### Added

- Added dedicated Grok Imagine support for `grok.com/imagine/post/*`.
- Added authenticated Grok CDN image reads while keeping the existing PNG metadata
  enrichment pipeline.

### Changed

- Grok Imagine downloads are saved with the `Grok_imagine_` filename prefix.
- Grok image and prompt associations are restricted to the active Imagine post image;
  unrelated thumbnails and template images are ignored.
- Updated stale-image handling when Imagine reuses an image DOM node while switching
  thumbnails.

## [1.24] - 2026-09-25

### Fixed

- Fixed Gemini prompt extraction for prompts split across multiple visible lines.
- Preserved line breaks and the complete prompt in generated image metadata.

## [1.23] - 2026-09-25

### Fixed

- Updated ChatGPT image scanning for the current gallery and message DOM.
- Restored the ChatGPT `Regenerate image` action through native `Edit` and `Send` controls.
- Fixed ChatGPT blob-image downloads and allowed ChatGPT blob message payloads.
- Added missing `fast-check` and `vitest` development dependencies.

## [1.21] - 2026-09-21

### Added

- Added Gemini quick actions below generated-image downloads:
  - `Try again`
  - `Personalize`
- Added ChatGPT `Edit and resend`, which opens the matching user-message editor
  and submits the unchanged prompt through the native `Send` control.
- Added provider-native action buttons with tooltips, keyboard support, and
  accessible labels.
- Added busy-state protection against repeated quick-action clicks.

### Changed

- Scoped provider actions to the specific response associated with the image.
- Added fail-closed handling when provider controls are missing or ambiguous.
- Documented quick actions and their provider-DOM limitations in `README.md`.

## [1.20] - 2026-09-20

### Changed

- Replaced the extension and image download button artwork.
- Increased the in-page download control to 63 x 63 pixels.
- Enlarged the visible toolbar icon by removing transparent padding.
- Moved the ChatGPT and Gemini controls to avoid overlapping native image
  actions.
- Preserved the one-click 360-degree button animation.

## [1.19] - 2026-09-16

### Changed

- Added provider-prefixed filenames for ChatGPT and Gemini downloads.
- Enlarged the download control to 42 x 42 pixels and added a solid black
  border.

## [1.18] - 2026-09-15

### Changed

- Updated Gemini prompt extraction for the current duplicated accessibility
  markup.
- Prefer the visible Gemini prompt line and avoid duplicating the `You said`
  screen-reader prefix.
- Updated the Gemini selector schema to version 2.

## Initial Implementation

### Added

- Created a local-only Chrome Manifest V3 extension for ChatGPT, Google Gemini,
  and Grok.
- Added provider adapters that pair rendered prompts with generated images and
  fail closed when the association cannot be proven.
- Added safe full-size image download handling, including Gemini's native
  downloader and sandbox message flow.
- Added byte-preserving PNG enrichment without re-encoding image pixels.
- Added XMP/IPTC AI metadata, PNG `parameters`, `Source`, and EXIF fields.
- Preserved unrelated PNG chunks and C2PA `caBX` payloads byte-for-byte.
- Added the extension shell, secure message validation, download coordination,
  offscreen PNG processing, and session operation state.
- Added tests, fixtures, and build output for the Chrome extension.
