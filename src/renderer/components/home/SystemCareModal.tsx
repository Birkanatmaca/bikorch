import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ScanSearch, X } from 'lucide-react'
import { SystemCare } from './SystemCare'

/**
 * The Home card only carries a small Analyze button, so the card never grows or
 * shifts. The scan, Claude's read and the cleanup all happen in this modal.
 */
export function SystemCareButton({ onCleaned }: { onCleaned?: () => void }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="home-care-launch" onClick={() => setOpen(true)}>
        <ScanSearch className="h-3.5 w-3.5" aria-hidden />
        <span>Analyze</span>
      </button>
      {open && <SystemCareModal onClose={() => setOpen(false)} onCleaned={onCleaned} />}
    </>
  )
}

function SystemCareModal({ onClose, onCleaned }: { onClose: () => void; onCleaned?: () => void }): React.JSX.Element {
  const panelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    panelRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div className="care-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div ref={panelRef} className="care-modal" role="dialog" aria-modal="true" aria-label="System care" tabIndex={-1}>
        <header className="care-modal-head">
          <ScanSearch className="h-4 w-4" aria-hidden />
          <strong>System care</strong>
          <button type="button" className="care-modal-close" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </header>
        <div className="care-modal-body">
          <SystemCare onCleaned={onCleaned} />
        </div>
      </div>
    </div>,
    document.body
  )
}
