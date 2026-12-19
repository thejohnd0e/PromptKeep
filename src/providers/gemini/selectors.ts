/**
 * Versioned DOM selectors for gemini.google.com conversation views.
 *
 * Gemini renders model turns with generated-image containers; every selector
 * is versioned so fixtures and tests pin the exact DOM shape they cover.
 */
export const GEMINI_SELECTORS_VERSION = 5

export const GEMINI_SELECTORS = {
  /** A single conversation turn container. */
  turn: "model-response, user-query, [data-test-id='model-response'], [data-test-id='user-query']",
  /** Model (assistant) turn container. */
  modelTurn: "model-response, [data-test-id='model-response']",
  /** User turn container. */
  userTurn: "user-query, [data-test-id='user-query']",
  userTurnText: ".query-text-line, [data-testid='user-prompt-content'] p",
  userTurnTextFallback: ".query-text, [data-testid='user-prompt-content']",
  /** Generated image inside a model turn. */
  generatedImage: "img.generated-image, img[src*='lh3.googleusercontent.com'], img[src^='blob:']",
  /** Generated image wrapper containers. */
  generatedImageContainer:
    "generated-image, single-image, image-card, attachment-card, generated-image-card, .generated-image-container, .image-container, [data-testid='image-media-container']",
  /** Provider-visible full-size download control. */
  downloadControl: "a[aria-label*='Download'], button[aria-label*='Download'], a[download]",
  /** Candidate elements that may represent a native download control. */
  downloadCandidate: "a, button, [role='button'], download-generated-image-button",
  /** Candidate elements that may represent an image overflow ("•••") menu trigger. */
  menuTriggerCandidate: "button, [role='button'], gem-icon-button",
  /** Overlay menu panels rendered when an image overflow menu is opened. */
  menuPanel: "[role='menu'], .mat-mdc-menu-panel, .cdk-overlay-pane",
  /** Candidate elements inside an open menu panel that may trigger download. */
  menuDownloadCandidate:
    "a, button, [role='menuitem'], [role='button'], gem-menu-item, .mat-mdc-menu-item, download-generated-image-button",
  /** Icon elements that may carry a download icon inside a native control. */
  downloadIcon:
    "mat-icon, .google-symbols, .material-symbols-outlined, .material-symbols-rounded, .material-symbols-sharp, .material-icons, [fonticon], [data-mat-icon-name], [svgicon]",
  regenerateTrigger: "gem-icon-button[data-test-id='regenerate-button']",
  directRegenerateTrigger: "[data-testid='response-regenerate-button']",
  regenerateOption: "gem-menu-item[data-test-id='regenerate-option']",
  /** Composer for provisional prompt capture. */
  composer:
    ".ql-editor[contenteditable='true'], rich-textarea .ql-editor, [data-test-id='prompt-input'][contenteditable='true'], [data-lexical-editor='true'][contenteditable='true']",
  modeButton: "button[data-test-id='bard-mode-menu-button']",
  selectedMode: "[data-test-id='gem-mode-menu'] gem-menu-item.selected .label",
  /** Images/Library unsupported state marker. */
  unsupportedState: "[data-test-id='unsupported-state'], .unsupported-state",
} as const

export type GeminiSelectorKey = keyof typeof GEMINI_SELECTORS
