import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

interface WorkflowStep {
  id?: string
  name?: string
  uses?: string
  run?: string
  with?: Record<string, string>
}

const workflowRaw = readFileSync(
  resolve(process.cwd(), '.github/workflows/ci-alert.yml'),
  'utf8',
)

const workflow = load(workflowRaw) as {
  jobs: {
    alert: {
      steps: WorkflowStep[]
    }
  }
}

describe('ci-alert existing alert lookup step', () => {
  it('delegates alert issue lookup to the SHA-pinned creator-filtered shared action', () => {
    const step = workflow.jobs.alert.steps.find(s => s.id === 'find')
    expect(step, 'the find step must exist').toBeDefined()
    expect(step!.name).toBe('Check for existing alert issue')
    expect(step!.uses).toMatch(
      /^projectbluefin\/actions\/actions\/find-alert-issue@[0-9a-f]{40}$/,
    )
    expect(workflowRaw).toMatch(
      /uses:\s+projectbluefin\/actions\/actions\/find-alert-issue@[0-9a-f]{40}\s+#\s+v\d+\s+#\s+zizmor:\s+ignore\[ref-version-mismatch\]/,
    )
    expect(workflowRaw).not.toContain('zizmor: ignore[unpinned-uses]')
    expect(step!.run).toBeUndefined()
    expect(step!.with).toEqual({
      title: `[CI] \${{ github.event.workflow_run.name }} failed on main`,
    })
  })
})
