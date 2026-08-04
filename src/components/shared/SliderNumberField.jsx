import { useCallback, useEffect, useId, useRef, useState } from 'react'
import {
  clampNumericValue,
  formatNumericFieldValue,
  parseNumericFieldInput,
  valuesEqualForStep,
} from '../../lib/ui/numericField.js'
import './SliderNumberField.css'

export default function SliderNumberField({
  label,
  labelNode = null,
  value,
  min,
  max,
  step,
  unit = 'mm',
  disabled = false,
  onSliderChange,
  onNumberCommit,
  sliderInteractionHandlers = {},
  resetAction = null,
  inputId = null,
  ariaLabel = null,
}) {
  const generatedId = useId()
  const numberInputId = inputId ?? generatedId
  const sliderId = `${numberInputId}-slider`
  const [draft, setDraft] = useState(() => formatNumericFieldValue(value, step))
  const [isEditing, setIsEditing] = useState(false)
  const committedRef = useRef(value)
  const prevDisabledRef = useRef(disabled)

  useEffect(() => {
    committedRef.current = value
    if (!isEditing) {
      setDraft(formatNumericFieldValue(value, step))
    }
  }, [value, step, isEditing])

  useEffect(() => {
    if (prevDisabledRef.current && !disabled) {
      setIsEditing(false)
      committedRef.current = value
      setDraft(formatNumericFieldValue(value, step))
    }
    prevDisabledRef.current = disabled
  }, [disabled, value, step])

  const restoreDraft = useCallback(() => {
    setDraft(formatNumericFieldValue(committedRef.current, step))
    setIsEditing(false)
  }, [step])

  const commitDraft = useCallback(() => {
    const parsed = parseNumericFieldInput(draft, { min, max, step })
    if (!parsed.ok) {
      restoreDraft()
      return
    }

    const formatted = formatNumericFieldValue(parsed.value, step)
    setDraft(formatted)
    setIsEditing(false)

    if (!valuesEqualForStep(parsed.value, committedRef.current, step)) {
      onNumberCommit(parsed.value)
    }
  }, [draft, max, min, onNumberCommit, restoreDraft, step])

  const handleSliderChange = useCallback(
    (event) => {
      const nextValue = clampNumericValue(
        Number.parseFloat(event.target.value),
        min,
        max,
        step,
      )
      onSliderChange(nextValue)
    },
    [max, min, onSliderChange, step],
  )

  const handleNumberKeyDown = useCallback(
    (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        commitDraft()
        event.currentTarget.blur()
        return
      }

      if (event.key === 'Escape') {
        event.preventDefault()
        restoreDraft()
        event.currentTarget.blur()
        return
      }

      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        const parsed = parseNumericFieldInput(draft, { min, max, step })
        const base = parsed.ok ? parsed.value : committedRef.current
        const delta = event.key === 'ArrowUp' ? step : -step
        const nextValue = clampNumericValue(base + delta, min, max, step)
        setDraft(formatNumericFieldValue(nextValue, step))
      }
    },
    [commitDraft, draft, max, min, restoreDraft, step],
  )

  const sliderValue = clampNumericValue(value, min, max, step)
  const resolvedAriaLabel = ariaLabel ?? (typeof label === 'string' ? label : 'Value')

  return (
    <div className="slider-number-field">
      <div className="slider-number-field__header">
        {labelNode ?? (
          <label className="slider-number-field__label" htmlFor={numberInputId}>
            {label}
          </label>
        )}
      </div>
      <div className="slider-number-field__row">
        <input
          id={sliderId}
          className="slider-number-field__slider"
          type="range"
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          value={sliderValue}
          aria-label={`${resolvedAriaLabel} slider`}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={sliderValue}
          aria-valuetext={`${formatNumericFieldValue(sliderValue, step)} ${unit}`}
          onChange={handleSliderChange}
          {...sliderInteractionHandlers}
        />
        <div className="slider-number-field__number-wrap">
          <input
            id={numberInputId}
            className="slider-number-field__input"
            type="text"
            inputMode="decimal"
            disabled={disabled}
            value={draft}
            aria-label={`${resolvedAriaLabel} value`}
            onFocus={() => setIsEditing(true)}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitDraft}
            onKeyDown={handleNumberKeyDown}
          />
          <span className="slider-number-field__unit" aria-hidden="true">
            {unit}
          </span>
        </div>
      </div>
      {resetAction ? (
        <button
          type="button"
          className="slider-number-field__reset"
          disabled={disabled}
          onClick={resetAction.onClick}
        >
          {resetAction.label}
        </button>
      ) : null}
    </div>
  )
}
