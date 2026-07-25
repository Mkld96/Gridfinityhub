import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { prepareLoadedGeometry } from './prepareLoadedGeometry.js'

export function loadStlFromFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file selected'))
      return
    }

    const extension = file.name.split('.').pop()?.toLowerCase()
    if (extension !== 'stl') {
      reject(new Error('Please choose an .stl file'))
      return
    }

    const reader = new FileReader()

    reader.onerror = () => {
      reject(reader.error ?? new Error('Could not read file'))
    }

    reader.onload = () => {
      const objectUrl = URL.createObjectURL(file)
      try {
        const loader = new STLLoader()
        const geometry = loader.parse(reader.result)
        prepareLoadedGeometry(geometry)
        resolve({
          geometry,
          objectUrl,
          fileName: file.name,
        })
      } catch (error) {
        URL.revokeObjectURL(objectUrl)
        reject(error instanceof Error ? error : new Error('Invalid STL file'))
      }
    }

    reader.readAsArrayBuffer(file)
  })
}
