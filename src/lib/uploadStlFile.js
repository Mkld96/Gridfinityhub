import { loadStlFromFile } from './loadStlFromFile.js'

/**
 * Load one STL file and invoke the same handler used by the sidebar upload.
 */
export async function uploadStlFile(file, onStlLoaded) {
  const loadResult = await loadStlFromFile(file)
  onStlLoaded(loadResult)
  return loadResult
}
