import { useCallback, useId, useRef, useState } from 'react'
import { uploadStlFile } from '../../lib/uploadStlFile.js'
import './WorkspaceUploadModal.css'

export default function WorkspaceUploadModal({ onStlLoaded }) {
  const inputId = useId()
  const inputRef = useRef(null)
  const [loading, setLoading] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  const processFile = useCallback(
    async (file) => {
      if (!file || loading) {
        return
      }

      setLoading(true)
      try {
        await uploadStlFile(file, onStlLoaded)
      } catch (error) {
        console.error(error)
        window.alert(
          error instanceof Error ? error.message : 'Failed to load STL file',
        )
      } finally {
        setLoading(false)
        setDragOver(false)
      }
    },
    [loading, onStlLoaded],
  )

  function handleFileChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    void processFile(file)
  }

  function handleDragOver(event) {
    event.preventDefault()
    setDragOver(true)
  }

  function handleDragLeave(event) {
    event.preventDefault()
    setDragOver(false)
  }

  function handleDrop(event) {
    event.preventDefault()
    setDragOver(false)
    const file = event.dataTransfer.files?.[0]
    void processFile(file)
  }

  return (
    <div
      className="workspace-modal-layer"
      aria-hidden={false}
    >
      <div className="workspace-modal-layer__scrim" />
      <div
        className={`workspace-modal workspace-upload${dragOver ? ' workspace-upload--drag-over' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={inputId + '-title'}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <h2 className="workspace-modal__title" id={inputId + '-title'}>
          Upload an STL to get started
        </h2>
        <p className="workspace-modal__lede">
          Drop a file here or choose one from your computer.
        </p>
        <input
          ref={inputRef}
          id={inputId}
          className="workspace-upload__input"
          type="file"
          accept=".stl,model/stl"
          onChange={handleFileChange}
        />
        <button
          type="button"
          className="workspace-modal__primary"
          disabled={loading}
          onClick={() => inputRef.current?.click()}
        >
          {loading ? 'Loading…' : 'Choose STL'}
        </button>
        <p className="workspace-modal__hint">
          You can also use Upload STL in the left panel.
        </p>
      </div>
    </div>
  )
}
