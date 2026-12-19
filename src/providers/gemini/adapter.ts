import { normalizePromptText } from "../../shared/association"
import {
  type ImageCandidate,
  imageCandidateId,
  imageUrl,
  type PromptCapture,
  type PromptCaptureId,
  type ProviderTurnId,
  promptCaptureId,
  providerTurnId,
  type UnixMilliseconds,
  unixMilliseconds,
} from "../../shared/contracts"
import { GEMINI_SELECTORS } from "./selectors"
import { geminiActions } from "./actions"
import type { ProviderAction } from "../types"

export type GeminiImageDescriptor = {
  readonly candidate: ImageCandidate
  readonly turnId: ProviderTurnId
  readonly proven: boolean
  readonly element: Element
  readonly fullSizeElement?: Element
}

export type GeminiScanResult = {
  readonly prompt: string
  readonly turnId: ProviderTurnId
  readonly model?: string
  readonly images: readonly GeminiImageDescriptor[]
  readonly association: "provider_identity" | "confirmation_required"
  readonly actions: readonly ProviderAction[]
}

export type GeminiCaptureResult =
  | {
      readonly kind: "ok"
      readonly promptCapture: PromptCapture
      readonly images: readonly GeminiImageDescriptor[]
      readonly association: "provider_identity" | "confirmation_required"
      readonly candidateCount: number
    }
  | {
      readonly kind: "rejected"
      readonly reason:
        | "prompt_missing"
        | "no_model_turn"
        | "no_images"
        | "unsupported_library_state"
    }

function turnKey(turn: Element, index: number): ProviderTurnId {
  const nestedTurnId =
    typeof turn.querySelector === "function"
      ? turn
          .querySelector("[data-model-response-turn-id]")
          ?.getAttribute("data-model-response-turn-id")
      : null
  const stable = turn.getAttribute("data-turn-id") ?? nestedTurnId ?? `turn-${index}`
  return providerTurnId(`gemini:${stable}`)
}

function isModelTurn(turn: Element): boolean {
  return (
    turn.tagName.toLowerCase() === "model-response" ||
    turn.getAttribute("data-test-id") === "model-response" ||
    turn.querySelector(GEMINI_SELECTORS.modelTurn) !== null
  )
}

function isUserTurn(turn: Element): boolean {
  return (
    turn.tagName.toLowerCase() === "user-query" ||
    turn.getAttribute("data-test-id") === "user-query" ||
    turn.querySelector(GEMINI_SELECTORS.userTurn) !== null
  )
}

const HIDDEN_OR_ICON_SELECTOR =
  ".cdk-visually-hidden, .sr-only, mat-icon, .google-symbols, .material-symbols-outlined, .material-symbols-rounded, .material-symbols-sharp, .material-icons, [data-testid='user-turn-actions'], [aria-hidden='true']"
const GENERIC_IMAGE_ALTS = new Set([
  "uploaded image",
  "image",
  "user uploaded image",
  "изображение",
  "загруженное изображение",
])

function fallbackUserTurnText(turn: Element): string {
  let raw = turn.textContent ?? ""
  if (typeof turn.querySelectorAll === "function") {
    for (const ignored of turn.querySelectorAll(HIDDEN_OR_ICON_SELECTOR)) {
      const ignoredText = ignored.textContent ?? ""
      if (ignoredText !== "") {
        raw = raw.replace(ignoredText, " ")
      }
    }
  }
  const cleaned = normalizePromptText(raw)
  if (cleaned !== "") return cleaned

  if (typeof turn.querySelectorAll === "function") {
    const images = [...turn.querySelectorAll("img")]
    for (const image of images) {
      const alt = normalizePromptText(image.getAttribute("alt") ?? "")
      if (alt !== "" && !GENERIC_IMAGE_ALTS.has(alt.toLowerCase())) {
        return alt
      }
    }
    if (images.length > 0) return "[Image prompt]"
  }
  return ""
}

function userTurnText(turn: Element): string {
  const visibleLines = [...turn.querySelectorAll(GEMINI_SELECTORS.userTurnText)]
  if (visibleLines.length > 0) {
    const joined = visibleLines.map((line) => line.textContent ?? "").join("\n")
    if (normalizePromptText(joined) !== "") return joined
  }
  const fallback = turn.querySelector(GEMINI_SELECTORS.userTurnTextFallback)?.textContent ?? ""
  if (normalizePromptText(fallback) !== "") return fallback
  return fallbackUserTurnText(turn)
}

/** Reads the user-visible Gemini model without calling its private APIs. */
export function readGeminiModel(document_like: Document): string | undefined {
  const selected = document_like.querySelector(GEMINI_SELECTORS.selectedMode)?.textContent?.trim()
  if (selected !== undefined && selected !== "") return selected

  const button = document_like.querySelector(GEMINI_SELECTORS.modeButton)
  const label = button?.getAttribute("aria-label") ?? button?.textContent ?? ""
  const current = /(?:currently|selected\s+model:)\s+(.+)$/iu.exec(label)?.[1]?.trim() ?? label.trim()
  if (/flash-lite/iu.test(current)) return "3.5 Flash-Lite"
  if (/\bpro\b/iu.test(current)) return "3.1 Pro"
  if (/\bflash\b/iu.test(current)) return "3.6 Flash"
  return undefined
}

const DOWNLOAD_ICON_NAMES = new Set([
  "download",
  "file_download",
  "save_alt",
  "download_for_offline",
  "arrow_downward_alt",
  "cloud_download",
  "sim_card_download",
])
const MORE_ICON_NAMES = new Set(["more_horiz", "more_vert", "more"])
const DOWNLOAD_LABEL_PATTERN =
  /\bdownload\b|скачать|загрузить|сохранить\s+изображение|herunterladen|télécharger|telecharger|descargar|scarica|baixar|ダウンロード|下载|다운로드/iu
const MORE_LABEL_PATTERN = /\bmore\b|options|ещ[её]|дополнительно|действия/iu
const UPLOAD_LABEL_PATTERN = /\bupload\b|прикрепить|добавить\s+файл|загрузить\s+файл/iu
const HTTP_URL_PATTERN = /^https?:\/\//iu
const LABEL_ATTRIBUTES = ["aria-label", "title", "mattooltip", "data-tooltip"] as const

export function isControlDisabled(element: Element): boolean {
  return (
    (typeof HTMLButtonElement !== "undefined" &&
      element instanceof HTMLButtonElement &&
      element.disabled) ||
    element.getAttribute("disabled") !== null ||
    element.getAttribute("aria-disabled") === "true"
  )
}

function safeClosest(element: Element, selector: string): Element | null {
  if (typeof element.closest !== "function") return null
  try {
    return element.closest(selector)
  } catch {
    return null
  }
}

function querySelectorAllDeep(root: Element | ShadowRoot, selector: string): Element[] {
  const results: Element[] = []
  const seen = new Set<Element>()
  const visitedRoots = new Set<Element | ShadowRoot>()
  const add = (element: Element): void => {
    if (seen.has(element)) return
    seen.add(element)
    results.push(element)
  }
  const visit = (node: Element | ShadowRoot): void => {
    if (visitedRoots.has(node)) return
    visitedRoots.add(node)
    const ownShadow = (node as Element & { shadowRoot?: ShadowRoot | null }).shadowRoot
    if (ownShadow !== null && ownShadow !== undefined) {
      visit(ownShadow)
    }
    if (typeof node.querySelectorAll !== "function") return
    try {
      for (const match of node.querySelectorAll(selector)) {
        add(match)
      }
      for (const descendant of node.querySelectorAll("*")) {
        const shadow = (descendant as Element & { shadowRoot?: ShadowRoot | null }).shadowRoot
        if (shadow !== null && shadow !== undefined) {
          visit(shadow)
        }
      }
    } catch {
      // Ignore selector errors on minimal DOM shims.
    }
  }
  visit(root)
  return results
}

function isExtensionControl(element: Element): boolean {
  const classes = (element.getAttribute("class") ?? "").split(/\s+/u)
  return (
    classes.includes("aip2e-download-button") ||
    classes.includes("aip2e-action-button") ||
    safeClosest(element, ".aip2e-control") !== null
  )
}

function hasUploadLabel(element: Element): boolean {
  for (const attr of LABEL_ATTRIBUTES) {
    const value = element.getAttribute(attr)
    if (value !== null && UPLOAD_LABEL_PATTERN.test(value)) return true
  }
  return false
}

function hasDownloadLabel(element: Element): boolean {
  for (const attr of LABEL_ATTRIBUTES) {
    const value = element.getAttribute(attr)
    if (value !== null && !UPLOAD_LABEL_PATTERN.test(value) && DOWNLOAD_LABEL_PATTERN.test(value)) {
      return true
    }
  }
  return false
}

function isGeneratedImage(image: Element): boolean {
  const cls = image.getAttribute("class") ?? ""
  if (cls.includes("generated-image")) return true
  const src = image.getAttribute("src") ?? ""
  const alt = image.getAttribute("alt") ?? ""
  if (src.startsWith("blob:") && alt.includes("AI generated")) return true
  if (src.startsWith("blob:") && safeClosest(image, GEMINI_SELECTORS.generatedImageContainer) !== null) {
    return true
  }
  if (
    src.startsWith("blob:") &&
    (nearbyDownloadControl(image) !== null || nearbyImageMenuTrigger(image) !== null)
  ) {
    return true
  }
  if (
    src !== "" &&
    (safeClosest(image, "[data-testid='image-media-container']") !== null ||
      alt.includes("AI generated"))
  ) {
    return true
  }
  return src.includes("lh3.googleusercontent.com")
}

function readIconNames(element: Element): string[] {
  const names: string[] = []
  for (const icon of querySelectorAllDeep(element, GEMINI_SELECTORS.downloadIcon)) {
    const iconName = (
      icon.getAttribute("data-mat-icon-name") ??
      icon.getAttribute("fonticon") ??
      icon.getAttribute("svgicon") ??
      icon.textContent ??
      ""
    )
      .trim()
      .toLowerCase()
    if (iconName !== "") names.push(iconName)
  }
  return names
}

/**
 * Matches the visible label. Icon fonts render their ligature as text, so an
 * English item reads "downloadDownload" in textContent and has no word
 * boundary to match; each descendant is therefore also tested on its own.
 */
function hasDownloadText(candidate: Element): boolean {
  const fullText = (candidate.textContent ?? "").trim()
  if (fullText === "" || fullText.length > 64 || UPLOAD_LABEL_PATTERN.test(fullText)) return false
  if (DOWNLOAD_LABEL_PATTERN.test(fullText)) return true
  return querySelectorAllDeep(candidate, "*").some((element) => {
    const text = (element.textContent ?? "").trim()
    return DOWNLOAD_ICON_NAMES.has(text.toLowerCase()) || DOWNLOAD_LABEL_PATTERN.test(text)
  })
}

export function isNativeDownloadControl(candidate: Element): boolean {
  if (isExtensionControl(candidate) || hasUploadLabel(candidate)) {
    return false
  }
  const tag = candidate.tagName.toLowerCase()
  if (tag === "download-generated-image-button" || safeClosest(candidate, "download-generated-image-button") !== null) {
    return true
  }
  if (tag === "a" && candidate.getAttribute("download") !== null) {
    return true
  }
  if (
    (candidate.getAttribute("data-test-id") ?? "").toLowerCase().includes("download") ||
    (candidate.parentElement?.getAttribute("data-test-id") ?? "").toLowerCase().includes("download")
  ) {
    return true
  }
  if (hasDownloadLabel(candidate)) return true
  if (
    candidate.parentElement !== null &&
    !hasUploadLabel(candidate.parentElement) &&
    hasDownloadLabel(candidate.parentElement)
  ) {
    return true
  }
  if (hasDownloadText(candidate)) return true
  for (const iconName of readIconNames(candidate)) {
    if (DOWNLOAD_ICON_NAMES.has(iconName)) return true
  }
  return false
}

export function resolveClickableControl(candidate: Element): Element {
  if (candidate.tagName.toLowerCase() !== "download-generated-image-button") {
    return candidate
  }
  const innerControls = querySelectorAllDeep(candidate, "a, button, [role='button']").filter(
    (el) => el !== candidate && !isExtensionControl(el) && !hasUploadLabel(el),
  )
  const enabled = innerControls.find((el) => !isControlDisabled(el))
  return enabled ?? innerControls[0] ?? candidate
}

function isRegenerateControl(element: Element): boolean {
  let current: Element | null = element
  for (let depth = 0; depth < 3 && current !== null; depth += 1) {
    if ((current.getAttribute("data-test-id") ?? "").toLowerCase().includes("regenerate")) {
      return true
    }
    current = current.parentElement
  }
  return false
}

function isImageMenuTrigger(candidate: Element): boolean {
  if (
    isExtensionControl(candidate) ||
    isRegenerateControl(candidate) ||
    (candidate.getAttribute("data-testid") ?? "").toLowerCase() === "response-more-button" ||
    safeClosest(candidate, "message-actions, .response-footer, [data-testid='chat-response-action-bar']") !== null
  ) {
    return false
  }
  const hasPopup = candidate.getAttribute("aria-haspopup")
  if (hasPopup === "menu" || hasPopup === "true") return true
  const classes = (candidate.getAttribute("class") ?? "").split(/\s+/u)
  if (classes.includes("mat-mdc-menu-trigger") || classes.includes("mat-menu-trigger")) {
    return true
  }
  const testId = (candidate.getAttribute("data-test-id") ?? "").toLowerCase()
  if (testId.includes("more") || testId.includes("overflow")) {
    return true
  }
  for (const attr of LABEL_ATTRIBUTES) {
    const value = candidate.getAttribute(attr)
    if (value !== null && MORE_LABEL_PATTERN.test(value)) return true
  }
  for (const iconName of readIconNames(candidate)) {
    if (MORE_ICON_NAMES.has(iconName)) return true
  }
  return false
}

function resolveMenuTrigger(candidate: Element): Element {
  if (candidate.tagName.toLowerCase() !== "gem-icon-button") {
    return candidate
  }
  const innerControls = querySelectorAllDeep(candidate, "button, [role='button']").filter(
    (el) => el !== candidate && !isExtensionControl(el),
  )
  const enabled = innerControls.find((el) => !isControlDisabled(el))
  return enabled ?? innerControls[0] ?? candidate
}

function imageContainers(image: Element, includeSelf: boolean): Element[] {
  const parent = image.parentElement
  const rawContainers: Array<Element | null | undefined> = [
    safeClosest(image, "[data-testid='image-media-container']"),
    safeClosest(image, "figure"),
    safeClosest(image, "single-image"),
    safeClosest(image, "generated-image"),
    safeClosest(
      image,
      "image-card, attachment-card, generated-image-card, .generated-image-container, .image-container, response-element",
    ),
    parent,
    parent?.parentElement,
    parent?.parentElement?.parentElement,
    parent?.parentElement?.parentElement?.parentElement,
    safeClosest(image, "model-response"),
    safeClosest(image, "[data-test-id='model-response']"),
    safeClosest(image, "response-container"),
    safeClosest(image, "[role='dialog'], mat-dialog-container, generated-image-expansion-dialog"),
    ...(includeSelf ? [image] : []),
  ]
  const seen = new Set<Element>()
  const unique: Element[] = []
  for (const container of rawContainers) {
    if (container === null || container === undefined || seen.has(container)) continue
    seen.add(container)
    unique.push(container)
  }
  return unique
}

function findFirstControlInContainers(
  containers: readonly Element[],
  selector: string,
  predicate: (candidate: Element) => boolean,
  resolve: (candidate: Element) => Element,
): Element | null {
  let disabledFallback: Element | null = null
  for (const container of containers) {
    const controls = querySelectorAllDeep(container, selector).filter(predicate).map(resolve)
    const enabled = controls.find((control) => !isControlDisabled(control))
    if (enabled !== undefined) return enabled
    if (disabledFallback === null && controls[0] !== undefined) {
      disabledFallback = controls[0]
    }
  }
  return disabledFallback
}

export function nearbyDownloadControl(image: Element): Element | null {
  return findFirstControlInContainers(
    imageContainers(image, true),
    GEMINI_SELECTORS.downloadCandidate,
    isNativeDownloadControl,
    resolveClickableControl,
  )
}

export function nearbyImageMenuTrigger(image: Element): Element | null {
  return findFirstControlInContainers(
    imageContainers(image, false),
    GEMINI_SELECTORS.menuTriggerCandidate,
    isImageMenuTrigger,
    resolveMenuTrigger,
  )
}

export function findMenuDownloadControl(trigger: Element, document_like: Document): Element | null {
  const findEnabledInPanel = (panel: Element): Element | undefined =>
    querySelectorAllDeep(panel, GEMINI_SELECTORS.menuDownloadCandidate)
      .filter(isNativeDownloadControl)
      .map(resolveClickableControl)
      .find((control) => !isControlDisabled(control))

  const menuId = trigger.getAttribute("aria-controls")
  if (menuId !== null && menuId !== "" && typeof document_like.getElementById === "function") {
    const controlled = document_like.getElementById(menuId)
    if (controlled !== null) {
      const match = findEnabledInPanel(controlled)
      if (match !== undefined) return match
    }
  }

  if (typeof document_like.querySelectorAll !== "function") return null
  const panels = [...document_like.querySelectorAll(GEMINI_SELECTORS.menuPanel)]
  for (let index = panels.length - 1; index >= 0; index -= 1) {
    const panel = panels[index]
    if (panel === undefined) continue
    const match = findEnabledInPanel(panel)
    if (match !== undefined) return match
  }
  return null
}

function imageDescriptor(
  image: Element,
  turnId: ProviderTurnId,
  now: UnixMilliseconds,
  index: number,
): GeminiImageDescriptor {
  const src = image.getAttribute("src") ?? ""
  const downloadControl = nearbyDownloadControl(image)
  const rawHref = downloadControl?.getAttribute("href") ?? null
  const fullSizeHref = rawHref !== null && HTTP_URL_PATTERN.test(rawHref) ? rawHref : null
  const sourceUrl = fullSizeHref ?? src
  const candidate: ImageCandidate = {
    id: imageCandidateId(`gemini:${turnId}:${index}`),
    provider: "gemini",
    sourceUrl: imageUrl(sourceUrl),
    observedAt: now,
    providerTurnId: turnId,
  }
  const proven = downloadControl !== null && src !== ""
  const descriptor = {
    candidate,
    turnId,
    proven,
    element: image,
  }
  if (downloadControl === null || fullSizeHref !== null) return descriptor
  return { ...descriptor, fullSizeElement: downloadControl }
}

export function captureProvisionalPrompt(document_like: Document): PromptCapture | undefined {
  const composer = document_like.querySelector(GEMINI_SELECTORS.composer)
  const text = composer?.textContent ?? ""
  if (normalizePromptText(text) === "") return undefined
  return {
    id: promptCaptureId(`gemini:provisional:${Date.now()}`),
    provider: "gemini",
    originalPrompt: normalizePromptText(text),
    capturedAt: unixMilliseconds(Date.now()),
  }
}

export function reconcileUserTurn(
  document_like: Document,
  prompt: string,
): { turn: Element; index: number } | undefined {
  const turns = [...document_like.querySelectorAll(GEMINI_SELECTORS.turn)]
  const normalized = normalizePromptText(prompt)
  if (normalized === "") return undefined
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index]
    if (turn === undefined || !isUserTurn(turn)) continue
    if (normalizePromptText(userTurnText(turn)) === normalized) {
      return { turn, index }
    }
  }
  return undefined
}

export function classifyModelImages(
  document_like: Document,
  userTurnIndex: number,
  now: UnixMilliseconds,
): {
  images: readonly GeminiImageDescriptor[]
  modelTurnId: ProviderTurnId | undefined
  model: Element | undefined
  association: "provider_identity" | "confirmation_required"
  candidateCount: number
  unsupportedState: boolean
} {
  const turns = [...document_like.querySelectorAll(GEMINI_SELECTORS.turn)]
  const model = turns[userTurnIndex + 1]
  if (model === undefined || !isModelTurn(model)) {
    return {
      images: [],
      modelTurnId: undefined,
      model: undefined,
      association: "confirmation_required",
      candidateCount: 0,
      unsupportedState: false,
    }
  }
  const turnId = turnKey(model, userTurnIndex + 1)
  const unsupported = model.querySelector(GEMINI_SELECTORS.unsupportedState) !== null
  const images = [...model.querySelectorAll("img")].filter(isGeneratedImage)
  const descriptors = images.map((image, index) => imageDescriptor(image, turnId, now, index))
  const allProven = descriptors.length > 0 && descriptors.every((d) => d.proven)
  return {
    images: descriptors,
    modelTurnId: turnId,
    model,
    association: allProven ? "provider_identity" : "confirmation_required",
    candidateCount: descriptors.length,
    unsupportedState: unsupported,
  }
}

export function captureGeminiTurn(
  document_like: Document,
  prompt: string,
  now: UnixMilliseconds,
  captureId: PromptCaptureId,
): GeminiCaptureResult {
  const normalized = normalizePromptText(prompt)
  if (normalized === "") {
    return { kind: "rejected", reason: "prompt_missing" }
  }
  const reconciled = reconcileUserTurn(document_like, normalized)
  if (reconciled === undefined) {
    return { kind: "rejected", reason: "prompt_missing" }
  }
  const classified = classifyModelImages(document_like, reconciled.index, now)
  if (classified.unsupportedState) {
    return { kind: "rejected", reason: "unsupported_library_state" }
  }
  if (classified.images.length === 0) {
    return { kind: "rejected", reason: "no_images" }
  }
  const model = readGeminiModel(document_like)
  const promptCapture: PromptCapture = {
    id: captureId,
    provider: "gemini",
    originalPrompt: normalized,
    capturedAt: now,
    ...(classified.modelTurnId === undefined ? {} : { providerTurnId: classified.modelTurnId }),
    ...(model === undefined ? {} : { model }),
  }
  return {
    kind: "ok",
    promptCapture,
    images: classified.images,
    association: classified.association,
    candidateCount: classified.candidateCount,
  }
}

/**
 * Content-script scan: pairs every rendered user turn with the model turn
 * that follows it and classifies the generated images found there. The
 * prompt comes from the rendered user turn itself (deterministic turn
 * containment); duplicate prompts stay bound to the latest match.
 */
export function scanGeminiTurns(
  document_like: Document,
  now: UnixMilliseconds,
): readonly GeminiScanResult[] {
  const turns = [...document_like.querySelectorAll(GEMINI_SELECTORS.turn)]
  const results: GeminiScanResult[] = []
  for (let index = 0; index < turns.length - 1; index += 1) {
    const turn = turns[index]
    if (turn === undefined || !isUserTurn(turn)) continue
    const prompt = normalizePromptText(userTurnText(turn))
    if (prompt === "") continue
    const classified = classifyModelImages(document_like, index, now)
    if (
      classified.images.length === 0 ||
      classified.modelTurnId === undefined ||
      classified.model === undefined
    )
      continue
    const model = readGeminiModel(document_like)
    results.push({
      prompt,
      turnId: classified.modelTurnId,
      images: classified.images,
      ...(model === undefined ? {} : { model }),
      association: classified.association,
      actions: geminiActions(classified.model),
    })
  }
  return results
}
