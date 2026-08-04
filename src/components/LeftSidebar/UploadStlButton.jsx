import { useId, useRef, useState } from 'react'
import { uploadStlFile } from '../../lib/uploadStlFile.js'
import { useTemporaryStatus } from '../../hooks/useTemporaryStatus.js'
import './UploadStlButton.css'

export default function UploadStlButton({ onStlLoaded }) {
  const inputId = useId()
  const inputRef = useRef(null)
  const [loading, setLoading] = useState(false)
  const { statusMessage, statusTone, showSuccess, showError } = useTemporaryStatus()

  async function handleFileChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''

    if (!file) {
      return
    }

    setLoading(true)
    try {
      await uploadStlFile(file, onStlLoaded)
      showSuccess('Model uploaded')
    } catch (error) {
      console.error(error)
      showError(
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
      {statusMessage ? (
        statusTone === 'error' ? (
          <p
            className="upload-stl__status upload-stl__status--error"
            role="alert"
          >
            {statusMessage}
          </p>
        ) : (
          <p className="upload-stl__status" aria-live="polite">
            {statusMessage}
          </p>
        )
      ) : null}
    </div>
  )
}
