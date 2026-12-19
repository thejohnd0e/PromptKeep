import type { ProviderImage } from "../types"
import {
  findMenuDownloadControl,
  isControlDisabled,
  nearbyDownloadControl,
  nearbyImageMenuTrigger,
} from "./adapter"
import { GEMINI_SELECTORS } from "./selectors"

class GeminiDownloadError extends Error {
  override readonly name = "GeminiDownloadError"
}

const HTTP_URL_PATTERN = /^https?:\/\//iu
const CONTROL_WAIT_TIMEOUT_MS = 2000
const CONTROL_POLL_INTERVAL_MS = 100
const MENU_POLL_INTERVAL_MS = 50
const MENU_WAIT_TIMEOUT_MS = 1000
const MENU_CLOSE_ANIMATION_MS = 300
const MENU_CONCEAL_LIMIT_MS = 3000

function isHttpUrl(value: string | null): boolean {
  return HTTP_URL_PATTERN.test(value ?? "")
}

function safeClosest(element: Element, selector: string): Element | null {
  if (typeof element.closest !== "function") return null
  try {
    return element.closest(selector)
  } catch {
    return null
  }
}

function resolveFullSizeControl(image: ProviderImage): Element | undefined {
  if (
    image.fullSizeElement !== undefined &&
    image.fullSizeElement.isConnected !== false &&
    !isControlDisabled(image.fullSizeElement)
  ) {
    return image.fullSizeElement
  }
  const live = nearbyDownloadControl(image.element)
  if (live !== null && !isHttpUrl(live.getAttribute("href"))) {
    return live
  }
  return undefined
}

function dispatchHoverSignals(element: Element): void {
  const rawTargets: Array<Element | null | undefined> = [
    element,
    element.parentElement,
    element.parentElement?.parentElement,
    safeClosest(element, "single-image"),
    safeClosest(element, "generated-image"),
    safeClosest(element, "figure"),
  ]
  const seen = new Set<Element>()
  for (const target of rawTargets) {
    if (target === null || target === undefined || seen.has(target)) continue
    seen.add(target)
    if (typeof target.dispatchEvent !== "function") continue
    if (typeof PointerEvent === "function") {
      target.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }))
      target.dispatchEvent(new PointerEvent("pointerenter", { bubbles: true }))
    }
    if (typeof MouseEvent === "function") {
      target.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))
      target.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }))
    }
  }
}

/**
 * Keeps the overflow menu invisible while the extension drives it. The
 * returned callback reveals menus again once `until` leaves the DOM; a hard
 * limit guarantees that a failure can never leave Gemini's menus hidden.
 */
function concealMenus(doc: Document): (until?: Element) => void {
  if (typeof doc.createElement !== "function" || !doc.documentElement) return () => undefined
  const style = doc.createElement("style")
  style.textContent = `${GEMINI_SELECTORS.menuPanel} { opacity: 0 !important; transition: none !important; animation: none !important; }`
  doc.documentElement.appendChild(style)
  const limit = setTimeout(() => style.remove(), MENU_CONCEAL_LIMIT_MS)
  const reveal = (): void => {
    clearTimeout(limit)
    style.remove()
  }
  return (until) => {
    if (until === undefined) {
      setTimeout(reveal, MENU_CLOSE_ANIMATION_MS)
      return
    }
    const check = (): void => {
      if (!style.isConnected) return
      if (until.isConnected) setTimeout(check, MENU_POLL_INTERVAL_MS)
      else reveal()
    }
    check()
  }
}

async function openMenuAndFindDownloadControl(
  trigger: Element,
  doc: Document,
): Promise<Element | undefined> {
  const wasExpanded = trigger.getAttribute("aria-expanded") === "true"
  const revealMenus = wasExpanded ? undefined : concealMenus(doc)
  if (!wasExpanded && typeof (trigger as HTMLElement).click === "function") {
    ;(trigger as HTMLElement).click()
  }
  const deadline = Date.now() + MENU_WAIT_TIMEOUT_MS
  for (;;) {
    const control = findMenuDownloadControl(trigger, doc)
    if (control !== null && !isControlDisabled(control) && !isHttpUrl(control.getAttribute("href"))) {
      revealMenus?.(control)
      return control
    }
    if (Date.now() >= deadline) break
    await new Promise((resolve) => setTimeout(resolve, MENU_POLL_INTERVAL_MS))
  }
  if (
    !wasExpanded &&
    trigger.getAttribute("aria-expanded") === "true" &&
    typeof (trigger as HTMLElement).click === "function"
  ) {
    ;(trigger as HTMLElement).click()
  }
  revealMenus?.()
  return undefined
}

async function waitForFullSizeControl(image: ProviderImage): Promise<Element | undefined> {
  const initial = resolveFullSizeControl(image)
  if (initial !== undefined && !isControlDisabled(initial)) {
    return initial
  }
  const doc = image.element.ownerDocument ?? (typeof document !== "undefined" ? document : undefined)
  if (image.element.isConnected !== true) {
    if (doc !== undefined) {
      const trigger = nearbyImageMenuTrigger(image.element)
      if (trigger !== null && !isControlDisabled(trigger)) {
        return openMenuAndFindDownloadControl(trigger, doc)
      }
    }
    return undefined
  }
  dispatchHoverSignals(image.element)
  const triedTriggers = new Set<Element>()
  const deadline = Date.now() + CONTROL_WAIT_TIMEOUT_MS
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, CONTROL_POLL_INTERVAL_MS))
    const next = resolveFullSizeControl(image)
    if (next !== undefined && !isControlDisabled(next)) {
      return next
    }
    if (doc !== undefined) {
      const trigger = nearbyImageMenuTrigger(image.element)
      if (trigger !== null && !isControlDisabled(trigger) && !triedTriggers.has(trigger)) {
        triedTriggers.add(trigger)
        const menuControl = await openMenuAndFindDownloadControl(trigger, doc)
        if (menuControl !== undefined) {
          return menuControl
        }
      }
    }
  }
  return undefined
}

function isByteArray(value: unknown): value is readonly number[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (entry: unknown) =>
        typeof entry === "number" && Number.isInteger(entry) && entry >= 0 && entry <= 255,
    )
  )
}

let fullSizeCaptureActive = false

async function captureFullSizeImageBytes(element: Element): Promise<readonly number[] | undefined> {
  if (fullSizeCaptureActive || !(element instanceof HTMLElement)) return undefined
  fullSizeCaptureActive = true
  try {
    return await new Promise<readonly number[] | undefined>((resolve) => {
      const eventId = crypto.randomUUID()
      const script = document.createElement("script")
      let settled = false
      const timeoutId = setTimeout(() => finish(undefined), 30_000)
      const finish = (bytes: readonly number[] | undefined): void => {
        if (settled) return
        settled = true
        window.removeEventListener(eventId, handleBytes)
        clearTimeout(timeoutId)
        script.remove()
        resolve(bytes)
      }
      const handleBytes = (event: Event): void => {
        const detail: unknown = event instanceof CustomEvent ? event.detail : undefined
        if (detail === null) {
          finish(undefined)
          return
        }
        if (isByteArray(detail)) finish(detail)
      }
      script.addEventListener(
        "load",
        () => {
          if (!settled) element.click()
        },
        { once: true },
      )
      script.addEventListener("error", () => finish(undefined), { once: true })
      script.src = chrome.runtime.getURL("page-download-capture.js")
      script.dataset["aip2eEventId"] = eventId
      window.addEventListener(eventId, handleBytes)
      document.documentElement.appendChild(script)
    })
  } finally {
    fullSizeCaptureActive = false
  }
}

export async function readGeminiImageBytes(
  image: ProviderImage,
): Promise<readonly number[] | undefined> {
  const control = await waitForFullSizeControl(image)
  if (control === undefined) {
    if (image.candidate.sourceUrl.startsWith("blob:")) {
      throw new GeminiDownloadError(
        "Gemini's full-size download control is not available. Refresh the tab and try again.",
      )
    }
    return undefined
  }
  const bytes = await captureFullSizeImageBytes(control)
  if (bytes === undefined) {
    throw new GeminiDownloadError(
      "Could not capture the full-size Gemini image. Please try Download with prompt again.",
    )
  }
  return bytes
}
