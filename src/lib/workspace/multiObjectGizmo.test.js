import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const uploadedModelPath = fileURLToPath(
  new URL('../../components/Workspace/UploadedModel.jsx', import.meta.url),
)

describe('multi-object gizmo registration', () => {
  it('does not clear active TransformControls from non-selected UploadedModel instances', () => {
    const source = readFileSync(uploadedModelPath, 'utf8')
    assert.ok(
      !source.includes('if (!shouldShowGizmo) {\n        setActiveTransformControls(null)'),
      'non-selected models must not wipe the global TransformControls registry',
    )
    assert.ok(source.includes('setActiveTransformControls(transformControls, modelId)'))
  })
})
