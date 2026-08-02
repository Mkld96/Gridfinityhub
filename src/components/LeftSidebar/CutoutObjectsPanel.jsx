import { useRef } from 'react'
import { uploadStlFile } from '../../lib/uploadStlFile.js'
import ArrangeObjectsPanel from './ArrangeObjectsPanel.jsx'
import './CutoutObjectsPanel.css'

export default function CutoutObjectsPanel({
  disabled,
  objects,
  selectedObjectId,
  selectedObjectIds = [],
  onSelectObject,
  onSelectAllObjects,
  onClearSelection,
  onToggleVisible,
  onToggleEnabled,
  onRenameObject,
  onDeleteObject,
  onAddModel,
  onCopySelectedModel,
  onPasteModel,
  canCopySelectedModel = false,
  canPasteModel = false,
  modelCopyPasteEnabled = false,
  arrangeMeasurements = null,
  snapAlignmentEnabled = true,
  onSnapAlignmentEnabledChange,
  moveSelectionTogether = false,
  onMoveSelectionTogetherChange,
  onAlignObjects,
  onDistributeEqualCenters,
  onDistributeEqualGaps,
  onApplyExactGap,
  instantPreviewStatusByObjectId = {},
}) {
  const addInputRef = useRef(null)
  const selectedIdSet = new Set(selectedObjectIds)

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

  function handleRowSelect(event, objectId) {
    const toggle = event.ctrlKey || event.metaKey || event.shiftKey
    onSelectObject?.(objectId, { toggle, source: 'object-list' })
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

      <div className="cutout-objects__selection-actions">
        <button
          type="button"
          className="cutout-objects__clipboard-btn"
          disabled={disabled || objects.length === 0}
          onClick={() => onSelectAllObjects?.()}
        >
          Select all
        </button>
        <button
          type="button"
          className="cutout-objects__clipboard-btn"
          disabled={disabled || selectedObjectIds.length === 0}
          onClick={() => onClearSelection?.()}
        >
          Clear selection
        </button>
      </div>

      {modelCopyPasteEnabled ? (
        <div className="cutout-objects__clipboard-actions">
          <button
            type="button"
            className="cutout-objects__clipboard-btn"
            disabled={disabled || !canCopySelectedModel}
            onClick={() => onCopySelectedModel?.()}
          >
            Copy selected
          </button>
          <button
            type="button"
            className="cutout-objects__clipboard-btn"
            disabled={disabled || !canPasteModel}
            onClick={() => onPasteModel?.()}
          >
            Paste copy
          </button>
        </div>
      ) : null}

      {objects.length <= 1 ? (
        <p className="cutout-objects__hint">
          Add another STL to combine multiple cutouts in one bin.
        </p>
      ) : null}

      <ul className="cutout-objects__list">
        {objects.map((object) => {
          const selected = selectedIdSet.has(object.id)
          const primary = object.id === selectedObjectId
          const instantPreviewStatus = instantPreviewStatusByObjectId[object.id]
          const showInstantPreviewWarning = Boolean(instantPreviewStatus?.unavailable)
          return (
            <li
              key={object.id}
              className={`cutout-objects__row${selected ? ' cutout-objects__row--selected' : ''}${primary ? ' cutout-objects__row--primary' : ''}`}
            >
              <button
                type="button"
                className="cutout-objects__select"
                disabled={disabled}
                onClick={(event) => handleRowSelect(event, object.id)}
              >
                <span className="cutout-objects__name">{object.name}</span>
                <span className="cutout-objects__badges">
                  {showInstantPreviewWarning ? (
                    <span
                      className="cutout-objects__warning-badge"
                      title="Instant preview unavailable for this mesh"
                    >
                      Instant preview unavailable for this mesh
                    </span>
                  ) : null}
                  {primary ? (
                    <span className="cutout-objects__selected-badge">Primary</span>
                  ) : null}
                  {selected && !primary ? (
                    <span className="cutout-objects__selected-badge cutout-objects__selected-badge--secondary">
                      Selected
                    </span>
                  ) : null}
                </span>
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

      <ArrangeObjectsPanel
        disabled={disabled}
        selectedCount={selectedObjectIds.length}
        measurements={arrangeMeasurements}
        snapAlignmentEnabled={snapAlignmentEnabled}
        onSnapAlignmentEnabledChange={onSnapAlignmentEnabledChange}
        moveSelectionTogether={moveSelectionTogether}
        onMoveSelectionTogetherChange={onMoveSelectionTogetherChange}
        onAlign={onAlignObjects}
        onDistributeEqualCenters={onDistributeEqualCenters}
        onDistributeEqualGaps={onDistributeEqualGaps}
        onApplyExactGap={onApplyExactGap}
      />
    </div>
  )
}
