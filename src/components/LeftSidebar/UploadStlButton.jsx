import { useId, useRef, useState } from 'react'
import { loadStlFromFile } from '../../lib/loadStlFromFile.js'
import './UploadStlButton.css'

export default function UploadStlButton({ onStlLoaded }) {
  const inputId = useId()
  const inputRef = useRef(null)
  const [fileName, setFileName] = useState(null)
  const [loading, setLoading] = useState(false)

  async function handleFileChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''

    if (!file) {
      return
    }

    setLoading(true)
    try {
      const geometry = await loadStlFromFile(file)
      onStlLoaded(geometry, file.name)
      setFileName(file.name)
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
        {loading ? 'Loading…' : 'Upload STL'}
      </button>
      {fileName ? (
        <p className="upload-stl__filename">{fileName}</p>
      ) : null}
    </div>
  )
}
