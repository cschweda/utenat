import { describe, expect, it } from 'vitest'
import { redact } from '../../app/utils/debugLog.ts'

describe('the debug log never keeps a key', () => {
  it('removes anything shaped like an API key or bearer token', () => {
    expect(redact('Incorrect API key provided: sk-proj-abcDEF123456789')).toBe('Incorrect API key provided: [redacted]')
    expect(redact('Authorization: Bearer abcdefghijklmnop')).toBe('Authorization: [redacted]')
    expect(redact('sk-ant-api03-xyzXYZ0987654321')).toBe('[redacted]')
    expect(redact('invalid x-api-key')).toBe('invalid x-api-key')
    expect(redact('Incorrect API key provided: sk-proj-****abcd.')).toBe('Incorrect API key provided: [redacted].')
    expect(redact('key AIza****Xy9 rejected')).toBe('key [redacted] rejected')
  })
  it('removes the exact key in use, and pieces of it, whatever their shape', () => {
    const key = 'abc.def-ghijkl:mnopqr'
    expect(redact(`key was abc.def-ghijkl:mnopqr and def-ghijkl was seen`, [key])).toBe('key was [redacted] and [redacted] was seen')
    expect(redact('the key ends in jkl:mnopqr.', [key])).toBe('the key ends in [redacted].')
    expect(redact('masked AIza••••Xy9 and sk-**ab', [])).toBe('masked [redacted] and [redacted]')
    expect(redact('Retrying... the request', [])).toBe('Retrying... the request')
    expect(redact('key ending …wxyz was rejected', [])).toBe('key ending [redacted] was rejected')
    expect(redact('key starting ab12… was rejected', [])).toBe('key starting [redacted] was rejected')
  })
  it('removes a short start or end of the key in use beside a mask', () => {
    const key = 'qrst-0123456789-wxyz'
    expect(redact('Incorrect key: ****wxyz', [key])).toBe('Incorrect key: [redacted]')
    expect(redact('Incorrect key: qrst····', [key])).toBe('Incorrect key: [redacted]')
  })
})
