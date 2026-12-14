import Button from './Button'
import Dialog from './Dialog'

export default function ConfirmDialog({ title, text, confirmLabel = 'Supprimer', danger = true, onConfirm, onCancel }) {
  return (
    <Dialog
      title={title}
      onClose={onCancel}
      role="alertdialog"
      petite
      footer={
        <>
          <Button variant="tertiary" onClick={onCancel} data-autofocus>
            Annuler
          </Button>
          <Button danger={danger} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {text && <p>{text}</p>}
    </Dialog>
  )
}
