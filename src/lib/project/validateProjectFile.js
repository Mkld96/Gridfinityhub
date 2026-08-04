import { DEFAULT_PROJECT_NAME, normalizeProjectName } from './projectName.js'
import {
  MAX_PROJECT_FILE_BYTES,
  PROJECT_FORMAT_ID,
  PROJECT_FORMAT_VERSION,
  PROJECT_PERSISTED_GRIDFINITY_KEYS,
  SOURCE_GEOMETRY_ENCODING,
  SOURCE_GEOMETRY_FILE_TYPE,
} from './projectFormat.js'
import { base64ToArrayBuffer } from './base64.js'

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function validateVector3(value, label) {
  if (!value || typeof value !== 'object') {
    throw new Error(`${label} is missing.`)
  }
  for (const axis of ['x', 'y', 'z']) {
    if (!isFiniteNumber(value[axis])) {
      throw new Error(`${label}.${axis} must be a finite number.`)
    }
  }
}

function validateQuaternion(value, label) {
  if (!value || typeof value !== 'object') {
    throw new Error(`${label} is missing.`)
  }
  for (const key of ['x', 'y', 'z', 'w']) {
    if (!isFiniteNumber(value[key])) {
      throw new Error(`${label}.${key} must be a finite number.`)
    }
  }
}

function validateBlankSettings(blankSettings) {
  if (!blankSettings || typeof blankSettings !== 'object') {
    throw new Error('Project is missing blank settings.')
  }

  for (const key of PROJECT_PERSISTED_GRIDFINITY_KEYS) {
    if (!isFiniteNumber(blankSettings[key])) {
      throw new Error(`Blank setting "${key}" must be a finite number.`)
    }
  }
}

function validateSourceGeometry(sourceGeometry, objectLabel) {
  if (!sourceGeometry || typeof sourceGeometry !== 'object') {
    throw new Error(`${objectLabel} is missing source geometry.`)
  }

  if (sourceGeometry.encoding !== SOURCE_GEOMETRY_ENCODING) {
    throw new Error(
      `${objectLabel} uses unsupported geometry encoding "${sourceGeometry.encoding}".`,
    )
  }

  if (sourceGeometry.fileType !== SOURCE_GEOMETRY_FILE_TYPE) {
    throw new Error(
      `${objectLabel} uses unsupported file type "${sourceGeometry.fileType}".`,
    )
  }

  if (typeof sourceGeometry.data !== 'string' || sourceGeometry.data.length === 0) {
    throw new Error(`${objectLabel} has empty geometry data.`)
  }

  try {
    const buffer = base64ToArrayBuffer(sourceGeometry.data)
    if (!buffer.byteLength) {
      throw new Error(`${objectLabel} geometry decoded to zero bytes.`)
    }
    return buffer
  } catch {
    throw new Error(`${objectLabel} geometry data is not valid base64.`)
  }
}

export function parseProjectJsonText(text) {
  if (typeof text !== 'string' || text.length === 0) {
    throw new Error('Project file is empty.')
  }

  if (text.length > MAX_PROJECT_FILE_BYTES) {
    throw new Error(
      `Project file is too large (max ${Math.round(MAX_PROJECT_FILE_BYTES / (1024 * 1024))} MB).`,
    )
  }

  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('Project file is not valid JSON.')
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Project file is malformed.')
  }

  if (parsed.format !== PROJECT_FORMAT_ID) {
    throw new Error(
      `Unsupported project format "${parsed.format ?? 'unknown'}". Expected "${PROJECT_FORMAT_ID}".`,
    )
  }

  if (parsed.version !== PROJECT_FORMAT_VERSION) {
    throw new Error(
      `Unsupported project version ${parsed.version}. This app supports version ${PROJECT_FORMAT_VERSION}.`,
    )
  }

  validateBlankSettings(parsed.blankSettings)

  if (!Array.isArray(parsed.objects)) {
    throw new Error('Project objects must be an array.')
  }

  const seenIds = new Set()
  const objects = []

  for (let index = 0; index < parsed.objects.length; index += 1) {
    const entry = parsed.objects[index]
    const label = `Object ${index + 1}${entry?.name ? ` (${entry.name})` : ''}`

    if (!entry || typeof entry !== 'object') {
      throw new Error(`${label} is malformed.`)
    }

    if (typeof entry.id !== 'string' || entry.id.trim() === '') {
      throw new Error(`${label} is missing a valid id.`)
    }

    if (seenIds.has(entry.id)) {
      throw new Error(`Duplicate object id "${entry.id}".`)
    }
    seenIds.add(entry.id)

    validateVector3(entry.position, `${label} position`)
    validateVector3(entry.scale, `${label} scale`)
    validateQuaternion(entry.autoOrientation, `${label} autoOrientation`)
    validateQuaternion(entry.userRotation, `${label} userRotation`)

    if (!isFiniteNumber(entry.clearanceMm) || !isFiniteNumber(entry.recessMm)) {
      throw new Error(`${label} clearance or recess is invalid.`)
    }

    const arrayBuffer = validateSourceGeometry(entry.sourceGeometry, label)

    objects.push({
      ...entry,
      enabled: entry.enabled !== false,
      visible: entry.visible !== false,
      decodedArrayBuffer: arrayBuffer,
    })
  }

  return {
    blankSettings: parsed.blankSettings,
    objects,
    uiState: parsed.uiState ?? {},
    projectName: normalizeProjectName(parsed.projectName, DEFAULT_PROJECT_NAME),
    savedAt: parsed.savedAt ?? null,
    version: parsed.version,
  }
}
