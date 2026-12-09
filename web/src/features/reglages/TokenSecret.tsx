'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import LiveRegion from '@/components/ui/LiveRegion';
import Notice from '@/components/ui/Notice';
import '@/assets/css/TokenSecret.css';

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
  const inputId = useId();

  useEffect(() => {
    title.current?.focus();
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(secret);
      setFeedback((previous) => (previous === COPIED ? `${COPIED} ` : COPIED));
    } catch {
      input.current?.select();
      const copied = document.execCommand('copy');
      setFeedback(copied ? COPIED : 'Copie impossible : le jeton est sélectionné, copiez-le avec le clavier.');
    }
  }

  return (
    <section className="token-secret" aria-labelledby={`${inputId}-title`}>
      <h2 id={`${inputId}-title`} ref={title} tabIndex={-1}>Jeton « {name} » créé</h2>
      <Notice tone="info">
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
        <Button variant="primary" onClick={() => void handleCopy()}>
          Copier le jeton
        </Button>
        <Button onClick={onDismiss}>J’ai copié le jeton, fermer</Button>
      </div>
      <LiveRegion>{feedback}</LiveRegion>
    </section>
  );
}
