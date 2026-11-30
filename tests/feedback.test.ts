import { beforeEach, describe, expect, it } from 'vitest'
import { ctx } from '../src/app'
import { forgetAppLogin, rememberAppLogin, toHex } from '../src/views/feedback'

const ADDRESS = 'NQ07 0000 0000 0000 0000 0000 0000 0000 0000'
const KEY = 'holdfast.pnb.login.' + ADDRESS.replace(/\s/g, '')

beforeEach(() => {
  localStorage.clear()
  ctx.address = ADDRESS
})

describe('feedback board login', () => {
  it('turns the wallet output into hex, whichever encoding it used', () => {
    expect(toHex('0xABcd')).toBe('abcd')
    expect(toHex('q80=')).toBe('abcd')
    const bytes = Uint8Array.from({ length: 64 }, (_, i) => i)
    const b64 = btoa(String.fromCharCode(...bytes))
    expect(toHex(b64)).toBe(Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''))
  })

  it('keeps the Holdfast sign-in signature for the board, and forgets it on sign-out', () => {
    const message = 'Holdfast sign-in. Free: moves no NIM.\nWallet: x\nNonce: 1\nTime: 2026-11-30T12:00:00Z'
    rememberAppLogin({ address: ADDRESS, publicKey: 'AB'.repeat(32), signature: 'q80=', message })
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ address: ADDRESS, publicKey: 'ab'.repeat(32), signature: 'abcd', message })
    forgetAppLogin(ADDRESS)
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it("the server's login message covers Holdfast's sign-in message", async () => {
    const { challengeMessage } = await import('../api/_lib/core')
    const LOGIN_MESSAGE = 'Holdfast sign-in. Free: moves no NIM.*'
    const prefix = LOGIN_MESSAGE.slice(0, -1)
    expect(prefix.length).toBeGreaterThanOrEqual(12)
    expect(challengeMessage(ADDRESS, 'ab'.repeat(16), Date.now()).startsWith(prefix)).toBe(true)
  })
})
