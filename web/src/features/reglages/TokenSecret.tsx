'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import Icon from '@/components/ui/Icon';
import LiveRegion from '@/components/ui/LiveRegion';
import Notice from '@/components/ui/Notice';
import '@/assets/css/TokenSecret.css';

const COPIED_RESET_MS = 2000;
const COPIED = 'Jeton copié dans le presse-papiers.';

interface TokenSecretProps {
  name: string;
  secret: string;
  onDismiss: () => void;
}

export default function TokenSecret({ name, secret, onDismiss }: TokenSecretProps) {
  const input = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const [justCopied, setJustCopied] = useState(false);
  const inputId = useId();

  useEffect(() => {
    title.current?.focus();
  }, []);

  useEffect(() => {
    if (!justCopied) return;
    const timer = setTimeout(() => setJustCopied(false), COPIED_RESET_MS);
    return () => clearTimeout(timer);
  }, [justCopied]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(secret);
      setFeedback((previous) => (previous === COPIED ? `${COPIED} ` : COPIED));
      setJustCopied(true);
    } catch {
      input.current?.select();
      const copied = document.execCommand('copy');
      setJustCopied(copied);
      setFeedback(copied ? COPIED : 'Copie impossible : le jeton est sélectionné, copiez-le avec le clavier.');
    }
  }

  return (
    <section className="token-secret" aria-labelledby={`${inputId}-title`}>
      <div className="token-secret__head">
        <span className="icon-pill tone-warning">
          <Icon name="KeyRound" />
        </span>
        <h2 className="token-secret__title" id={`${inputId}-title`} ref={title} tabIndex={-1}>Jeton « {name} » créé</h2>
      </div>
      <Notice tone="warning">
        <p>Copiez ce jeton maintenant : il ne sera plus jamais affiché. En cas de perte, révoquez-le et créez-en un autre.</p>
      </Notice>
      <label className="token-secret__label" htmlFor={inputId}>
        Jeton (secret)
      </label>
      <input
        ref={input}
        id={inputId}
        className="control token-secret__input"
        value={secret}
        readOnly
        autoComplete="off"
        spellCheck={false}
        onFocus={(event) => event.currentTarget.select()}
      />
      <div className="token-secret__actions">
        <Button variant="primary" large icon={justCopied ? 'Check' : 'Copy'} onClick={() => void handleCopy()}>
          {justCopied ? 'Copié' : 'Copier le jeton'}
        </Button>
        <Button icon="X" onClick={onDismiss}>J’ai copié le jeton, fermer</Button>
      </div>
      <LiveRegion>{feedback}</LiveRegion>
    </section>
  );
}
