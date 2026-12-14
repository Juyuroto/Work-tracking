import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import Button from './Button'
import '../styles/Dialog.css'

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

export default function Dialog({ title, onClose, children, footer, role = 'dialog', petite = false, large = false }) {
  const titleId = useId()
  const boxRef = useRef(null)
  const contentRef = useRef(null)

  useEffect(() => {
    const avant = document.activeElement
    const cible =
      boxRef.current.querySelector('[data-autofocus]') ||
      contentRef.current.querySelector(FOCUSABLE) ||
      boxRef.current
    cible.focus()
    return () => {
      if (avant && document.contains(avant)) avant.focus()
    }
  }, [])

  useEffect(() => {
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
    }
  }, [])

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab') return
    e.stopPropagation()
    const items = [...boxRef.current.querySelectorAll(FOCUSABLE)]
    if (!items.length) return e.preventDefault()
    const premier = items[0]
    const dernier = items[items.length - 1]
    const surBoite = document.activeElement === boxRef.current
    if (e.shiftKey && (document.activeElement === premier || surBoite)) {
      e.preventDefault()
      dernier.focus()
    } else if (!e.shiftKey && document.activeElement === dernier) {
      e.preventDefault()
      premier.focus()
    }
  }

  return createPortal(
    <div
      className="dialog__backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={boxRef}
        tabIndex={-1}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        className={`dialog${petite ? ' dialog--petite' : ''}${large ? ' dialog--large' : ''}`}
        onKeyDown={handleKeyDown}
      >
        <div className="dialog__header">
          <h2 id={titleId}>{title}</h2>
          <Button variant="tertiary" small icon="croix" aria-label="Fermer" onClick={onClose} />
        </div>
        <div className="dialog__content" ref={contentRef}>
          {children}
        </div>
        {footer && <div className="dialog__footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
