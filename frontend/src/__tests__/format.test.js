import { describe, expect, it } from 'vitest'
import { compactINR, formatINR, initials, lastMonths, parseAmount, signedINR, txnTitle } from '../lib/format.js'
import { friendlyError } from '../lib/errors.js'
import { ApiError, buildQuery } from '../lib/api.js'
import { amountError } from '../pages/SendPage.jsx'
import { passwordStrength } from '../pages/AuthPages.jsx'

describe('money formatting', () => {
  it('uses Indian digit grouping and two decimals', () => {
    expect(formatINR(124860.5)).toBe('₹1,24,860.50')
    expect(formatINR(1000)).toBe('₹1,000.00')
    expect(formatINR(10000000)).toBe('₹1,00,00,000.00')
    expect(formatINR(0)).toBe('₹0.00')
    expect(formatINR(2500, { whole: true })).toBe('₹2,500')
  })

  it('signs amounts by direction and shortens chart labels', () => {
    expect(signedINR(450, 'IN')).toBe('+ ₹450.00')
    expect(signedINR(1240, 'OUT')).toBe('− ₹1,240.00')
    expect(compactINR(150000)).toBe('₹1.5L')
    expect(compactINR(45000)).toBe('₹45k')
    expect(compactINR(900)).toBe('₹900')
  })
})

describe('amount input', () => {
  it('parses what people type', () => {
    expect(parseAmount('1,250.5')).toBe(1250.5)
    expect(parseAmount('₹ 500')).toBe(500)
    expect(parseAmount('12.345')).toBeNaN()
    expect(parseAmount('abc')).toBeNaN()
  })

  it('checks min, max and balance', () => {
    expect(amountError('')).toBe('Enter an amount')
    expect(amountError('0.5')).toBe('Minimum is ₹1')
    expect(amountError('50001')).toBe('Maximum is ₹50,000 per transaction')
    expect(amountError('600', { balance: 500 })).toBe('Not enough balance')
    expect(amountError('500', { balance: 500 })).toBeNull()
  })
})

describe('helpers', () => {
  it('maps API error codes to friendly messages', () => {
    expect(friendlyError(new ApiError({ status: 400, code: 'INSUFFICIENT_FUNDS', message: 'x' }))).toBe('Not enough balance')
    expect(friendlyError(new ApiError({ status: 423, code: 'PIN_LOCKED', message: 'locked' }))).toBe('Too many wrong PINs. Try again in 15 minutes')
    expect(friendlyError(new ApiError({ status: 400, code: 'INVALID_PIN', message: 'Wrong PIN. 2 tries left' }))).toBe('Wrong PIN. 2 tries left')
    expect(friendlyError(new ApiError({ status: 400, code: 'SOMETHING_NEW', message: 'Server said so' }))).toBe('Server said so')
  })

  it('builds query strings without empty values', () => {
    expect(buildQuery({ q: 'neha', type: '', page: 0, size: 20, x: undefined })).toBe('?q=neha&page=0&size=20')
    expect(buildQuery({})).toBe('')
  })

  it('makes initials, month lists, titles and password strength', () => {
    expect(initials('Ayush Singh')).toBe('AS')
    expect(initials('neha')).toBe('NE')
    const months = lastMonths(12, new Date(2026, 0, 15))
    expect(months).toHaveLength(12)
    expect(months[0]).toBe('2026-01')
    expect(months[1]).toBe('2025-12')
    expect(txnTitle({ type: 'TOPUP', counterparty: null })).toBe('Added money')
    expect(passwordStrength('abc').label).toMatch(/Too weak/)
    expect(passwordStrength('Paylite@2026x').label).toBe('Strong')
  })
})
