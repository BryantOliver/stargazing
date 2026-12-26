import { useEffect, useRef } from 'react';
import type { Site } from '../shared/types';
import { SiteForm } from './SiteForm';

export function SiteDialog({ site, onSave, onClose }: { site: Site | null; onSave: (site: Site) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="site-title" onCancel={onClose}>
      <div className="dialog-head">
        <h2 id="site-title">Your observing spot</h2>
        <button type="button" className="quiet" onClick={onClose}>Close</button>
      </div>
      <SiteForm site={site} onSave={onSave} />
    </dialog>
  );
}
