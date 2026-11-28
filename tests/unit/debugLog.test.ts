import { describe, expect, it } from 'vitest'
import { redact } from '../../app/utils/debugLog.ts'

describe('the debug log never keeps a key', () => {
  it('removes anything shaped like an API key or bearer token', () => {
    expect(redact('Incorrect API key provided: sk-proj-abcDEF123456789')).toBe('Incorrect API key provided: [redacted]')
    expect(redact('Authorization: Bearer abcdefghijklmnop')).toBe('Authorization: [redacted]')
    expect(redact('sk-ant-api03-xyzXYZ0987654321')).toBe('[redacted]')
    expect(redact('invalid x-api-key')).toBe('invalid x-api-key')
  })
})
