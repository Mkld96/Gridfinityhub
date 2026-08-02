export const PROJECT_FORMAT_ID = 'gridfinity-hub-project'
export const PROJECT_FORMAT_VERSION = 1
export const PROJECT_FILE_EXTENSION = '.gfh.json'

/** Maximum decoded project JSON size (100 MB). */
export const MAX_PROJECT_FILE_BYTES = 100 * 1024 * 1024

export const SOURCE_GEOMETRY_ENCODING = 'base64-arraybuffer'
export const SOURCE_GEOMETRY_FILE_TYPE = 'stl'

export const PROJECT_PERSISTED_GRIDFINITY_KEYS = [
  'gridX',
  'gridY',
  'heightMm',
  'clearanceMm',
  'fingerClearanceMm',
  'previewWallHeightMm',
  'previewObjectRecessMm',
  'previewClearanceMm',
]

export const PROJECT_LOAD_PHASE = {
  VALIDATING: 'validating',
  RESTORING_BLANK: 'restoring-blank',
  LOADING_OBJECT: 'loading-object',
  RESTORING_TRANSFORMS: 'restoring-transforms',
  REBUILDING_EDITOR: 'rebuilding-editor',
  COMPLETE: 'complete',
  FAILED: 'failed',
}
