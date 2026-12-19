import { describe, it, expect } from 'vitest'
import { BASE_SCRIPTS } from './scriptImport'

describe('BASE_SCRIPTS', () => {
  it('lists the Town Crier on Sects & Violets', () => {
    expect(BASE_SCRIPTS.sv!.roles.map((r) => r.id)).toContain('towncrier')
  })
})
