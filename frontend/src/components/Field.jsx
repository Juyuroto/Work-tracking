import { useId } from 'react'
import '../styles/Field.css'

export default function Field({ label, as: Tag = 'input', error, hint, id, className = '', children, ...props }) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const hintId = `${fieldId}-aide`
  const errorId = `${fieldId}-erreur`
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={`field ${className}`.trim()}>
      <label className="field__label" htmlFor={fieldId}>
        {label}
        {props.required && <span aria-hidden="true"> *</span>}
      </label>
      <Tag
        id={fieldId}
        className={`field__control field__control--${Tag}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      >
        {children}
      </Tag>
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
