import { useId, useRef, useState } from 'react'
import { uploadStlFile } from '../../lib/uploadStlFile.js'
import './UploadStlButton.css'

function formatLoadedModelStatus(loadedModelCount) {
  if (loadedModelCount <= 0) {
    return null
  }
  if (loadedModelCount === 1) {
    return '1 model loaded'
  }
  return `${loadedModelCount} models loaded`
}

export default function UploadStlButton({ onStlLoaded, loadedModelCount = 0 }) {
  const inputId = useId()
  const inputRef = useRef(null)
  const [fileName, setFileName] = useState(null)
  const [loading, setLoading] = useState(false)
  const loadedStatus = formatLoadedModelStatus(loadedModelCount)

  async function handleFileChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''

    if (!file) {
      return
    }

    setLoading(true)
    try {
      const loadResult = await uploadStlFile(file, onStlLoaded)
      setFileName(loadResult.fileName)
    } catch (error) {
      console.error(error)
      window.alert(
        error instanceof Error ? error.message : 'Failed to load STL file',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="upload-stl">
      <input
        ref={inputRef}
        id={inputId}
        className="upload-stl__input"
        type="file"
        accept=".stl,model/stl"
        onChange={handleFileChange}
      />
      <button
        type="button"
        className="upload-stl__button"
        disabled={loading}
        onClick={() => inputRef.current?.click()}
      >
        {loading ? 'Uploading…' : 'Upload model'}
      </button>
      {loadedStatus ? (
        <p className="upload-stl__status" aria-live="polite">
          {loadedStatus}
        </p>
      ) : null}
      {fileName ? (
        <p className="upload-stl__filename" title={fileName}>
          {fileName}
        </p>
      ) : null}
    </div>
  )
}
