import { useRef } from 'react'
import { uploadStlFile } from '../../lib/uploadStlFile.js'
import './CutoutObjectsPanel.css'

export default function CutoutObjectsPanel({
  disabled,
  objects,
  selectedObjectId,
  onSelectObject,
  onToggleVisible,
  onToggleEnabled,
  onRenameObject,
  onDeleteObject,
  onAddModel,
}) {
  const addInputRef = useRef(null)

  function handleAddClick() {
    addInputRef.current?.click()
  }

  async function handleAddFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) {
      return
    }
    await uploadStlFile(file, onAddModel)
  }

  return (
    <div className="cutout-objects">
      <div className="cutout-objects__header">
        <span className="cutout-objects__title">Multiple objects</span>
        <button
          type="button"
          className="cutout-objects__add"
          disabled={disabled}
          onClick={handleAddClick}
        >
          Add model
        </button>
        <input
          ref={addInputRef}
          type="file"
          accept=".stl"
          className="cutout-objects__file-input"
          onChange={handleAddFile}
        />
      </div>

      {objects.length <= 1 ? (
        <p className="cutout-objects__hint">
          Add another STL to combine multiple cutouts in one bin.
        </p>
      ) : null}

      <ul className="cutout-objects__list">
        {objects.map((object) => {
          const selected = object.id === selectedObjectId
          return (
            <li
              key={object.id}
              className={`cutout-objects__row${selected ? ' cutout-objects__row--selected' : ''}`}
            >
              <button
                type="button"
                className="cutout-objects__select"
                disabled={disabled}
                onClick={() => onSelectObject(object.id)}
              >
                <span className="cutout-objects__name">{object.name}</span>
                {selected ? (
                  <span className="cutout-objects__selected-badge">Selected</span>
                ) : null}
              </button>
              <div className="cutout-objects__actions">
                <label className="cutout-objects__toggle" title="Show guide">
                  <input
                    type="checkbox"
                    checked={object.visible !== false}
                    disabled={disabled}
                    onChange={() => onToggleVisible(object.id)}
                  />
                  <span>Guide</span>
                </label>
                <label className="cutout-objects__toggle" title="Include in cutout">
                  <input
                    type="checkbox"
                    checked={object.enabled !== false}
                    disabled={disabled}
                    onChange={() => onToggleEnabled(object.id)}
                  />
                  <span>Cutout</span>
                </label>
                <button
                  type="button"
                  className="cutout-objects__delete"
                  disabled={disabled}
                  aria-label={`Delete ${object.name}`}
                  onClick={() => onDeleteObject(object.id)}
                >
                  Delete
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
