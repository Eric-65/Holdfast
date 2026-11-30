import { ctx } from '../app'
import { header } from './common'

/**
 * #/feedback — the PleaseNoBugs board (bugs, ideas, reviews), inline on its own tab. It runs on
 * the builder's own PleaseNoBugs server, so nobody else holds the feedback.
 */
export const FEEDBACK = {
  /** From the server's start-up log. Empty: the Feedback tab stays hidden. (VITE_PNB_* override them for tests.) */
  project: (import.meta.env.VITE_PNB_PROJECT as string | undefined) || '',
  server: (import.meta.env.VITE_PNB_SERVER as string | undefined) || '',
  theme: 'light',
}

export const feedbackEnabled = (): boolean => !!FEEDBACK.project && !!FEEDBACK.server

/** The widget's element; only what Holdfast touches. */
interface BoardElement extends HTMLElement {
  appLogin: AppLogin | null
}
export interface AppLogin {
  address: string
  publicKey: string
  signature: string
  message: string
}

const LOGIN_PREFIX = 'holdfast.pnb.login.'
const compact = (address: string) => address.replace(/\s/g, '').toUpperCase()

/** Hex, whichever way the wallet encoded the bytes (hex or base64). */
export function toHex(value: string): string {
  const v = value.trim().replace(/^0x/i, '')
  if (/^[0-9a-f]+$/i.test(v) && v.length % 2 === 0) return v.toLowerCase()
  const bin = atob(v.replace(/-/g, '+').replace(/_/g, '/'))
  return Array.from(bin, (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')
}

/**
 * Keep the Holdfast sign-in signature on this device, so the board can reuse it and nobody signs
 * twice. The server accepts it because its login message is set to Holdfast's sign-in sentence.
 */
export function rememberAppLogin(login: AppLogin): void {
  try {
    localStorage.setItem(
      LOGIN_PREFIX + compact(login.address),
      JSON.stringify({ ...login, publicKey: toHex(login.publicKey), signature: toHex(login.signature) }),
    )
  } catch {
    /* no storage: the board asks the wallet once instead */
  }
  syncFeedbackLogin()
}

export function forgetAppLogin(address: string): void {
  try {
    localStorage.removeItem(LOGIN_PREFIX + compact(address))
  } catch {
    /* storage unavailable */
  }
  syncFeedbackLogin()
}

function storedLogin(): AppLogin | null {
  if (!ctx.address || ctx.profileStatus !== 'ready') return null
  try {
    const raw = localStorage.getItem(LOGIN_PREFIX + compact(ctx.address))
    const v = raw ? (JSON.parse(raw) as AppLogin) : null
    return v && v.signature && v.publicKey && v.message ? v : null
  } catch {
    return null
  }
}

let board: BoardElement | null = null

/** Hand the board the signed-in user's Holdfast login, or null once they sign out. */
export function syncFeedbackLogin(): void {
  // Before the element is defined, a property set on it would hide the widget's own setter.
  if (!board || !customElements.get('please-no-bugs')) return
  const login = storedLogin()
  if (board.appLogin?.signature !== login?.signature) board.appLogin = login
}

let loading: Promise<unknown> | null = null
/** The widget's code (pinned to 0.5.0) loads the first time Feedback is opened, not at start-up. */
function loadWidget(): void {
  loading ??= import('pleasenobugs')
    .then(() => customElements.whenDefined('please-no-bugs'))
    .then(() => syncFeedbackLogin())
    .catch(() => {
      loading = null
      const main = document.querySelector('.feedback-page')
      if (main && !customElements.get('please-no-bugs'))
        main.insertAdjacentHTML('beforeend', '<p class="muted center">The feedback board couldn\u2019t load. Check your connection and open Feedback again.</p>')
    })
}

/**
 * Draw the Feedback page. The board element is made once and kept: Holdfast redraws its screens
 * often, and a new element would reload the board and lose what someone is typing.
 */
export function renderFeedback(root: HTMLElement): void {
  loadWidget()
  if (!board) {
    board = document.createElement('please-no-bugs') as BoardElement
    board.setAttribute('project', FEEDBACK.project)
    board.setAttribute('server', FEEDBACK.server)
    board.setAttribute('mode', 'inline')
    board.setAttribute('theme', FEEDBACK.theme)
    board.className = 'feedback-board'
  }
  if (root.contains(board)) {
    syncFeedbackLogin()
    return
  }
  root.innerHTML = `${header().html}<main class="page feedback-page"><h1 class="sr-only">Feedback</h1></main>`
  root.querySelector('main')!.appendChild(board)
  syncFeedbackLogin()
}

/** True while the Feedback page is on screen with its board: redraws leave it alone. */
export const feedbackOnScreen = (root: HTMLElement): boolean => !!board && root.contains(board) && location.hash === '#/feedback'
