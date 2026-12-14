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

const workflow = load(
  readFileSync(resolve(process.cwd(), '.github/workflows/ci-alert.yml'), 'utf8'),
) as {
  jobs: {
    alert: {
      steps: WorkflowStep[]
    }
  }
}

describe('ci-alert existing alert lookup step', () => {
  it('delegates alert issue lookup to the creator-filtered shared action', () => {
    const step = workflow.jobs.alert.steps.find(s => s.id === 'find')
    expect(step, 'the find step must exist').toBeDefined()
    expect(step!.name).toBe('Check for existing alert issue')
    expect(step!.uses).toBe('projectbluefin/actions/actions/find-alert-issue@23cbbfe2854016228ed2e65731764ab8f3be228e')
    expect(step!.run).toBeUndefined()
    expect(step!.with).toEqual({
      title: `[CI] \${{ github.event.workflow_run.name }} failed on main`,
    })
  })
})
