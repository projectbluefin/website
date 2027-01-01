import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const packageJsonPath = join(__dirname, '..', '..', 'package.json')

const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8'))

describe('Security: Dependency Overrides for CVE Fixes', () => {
  it('should have ws override to fix CVE-2026-162251, CVE-2026-162250, CVE-2026-162253, CVE-2026-162252', () => {
    // GHSA-25qv-j4h4-x525, GHSA-8862-65x6-997w, GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr
    // Fixed in ws >= 8.23.4
    expect(packageJson.overrides).toBeDefined()
    expect(packageJson.overrides.ws).toBeDefined()
    expect(packageJson.overrides.ws).toMatch(/^\^?8\.23\.[4-9]|\^?8\.2[4-9]\.|\^?8\.[3-9]\d\.|\^?[9-9]\./)
  })

  it('should have katex override to fix CVE-2026-103923', () => {
    // GHSA-238p-pmpm-9mq7
    // Fixed in katex >= 0.18.2
    expect(packageJson.overrides).toBeDefined()
    expect(packageJson.overrides.katex).toBeDefined()
    expect(packageJson.overrides.katex).toMatch(/^\^?0\.18\.[2-9]|\^?0\.1[9-9]\.|\^?0\.[2-9]\d\.|\^?[1-9]\./)
  })
})
