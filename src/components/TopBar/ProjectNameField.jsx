import { useCallback, useEffect, useRef, useState } from 'react'
import { commitProjectNameValue } from '../../lib/project/projectName.js'
import './ProjectNameField.css'

export default function ProjectNameField({
  projectName,
  onCommitProjectName,
  disabled = false,
}) {
  const [draftName, setDraftName] = useState(projectName)
  const [isEditing, setIsEditing] = useState(false)
  const inputRef = useRef(null)
  const committedRef = useRef(projectName)
  const prevDisabledRef = useRef(disabled)

  useEffect(() => {
    committedRef.current = projectName
    if (!isEditing) {
      setDraftName(projectName)
    }
  }, [projectName, isEditing])

  useEffect(() => {
    if (prevDisabledRef.current && !disabled) {
      setIsEditing(false)
      setDraftName(committedRef.current)
    }
    prevDisabledRef.current = disabled
  }, [disabled])

  const commitDraft = useCallback(() => {
    const nextName = commitProjectNameValue(draftName, committedRef.current)
    setDraftName(nextName)
    setIsEditing(false)
    if (nextName !== committedRef.current) {
      onCommitProjectName(nextName)
    }
  }, [draftName, onCommitProjectName])

  const cancelEdit = useCallback(() => {
    setDraftName(committedRef.current)
    setIsEditing(false)
  }, [])

  const handleBlur = useCallback(() => {
    commitDraft()
  }, [commitDraft])

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        commitDraft()
        inputRef.current?.blur()
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        cancelEdit()
        inputRef.current?.blur()
      }
    },
    [cancelEdit, commitDraft],
  )

  return (
    <input
      ref={inputRef}
      type="text"
      className={
        isEditing
          ? 'project-name-field__input project-name-field__input--editing'
          : 'project-name-field__input'
      }
      value={draftName}
      onChange={(event) => setDraftName(event.target.value)}
      onFocus={() => setIsEditing(true)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      disabled={disabled}
      spellCheck={false}
      autoComplete="off"
      aria-label="Project name"
      title={draftName}
      maxLength={120}
    />
  )
}
