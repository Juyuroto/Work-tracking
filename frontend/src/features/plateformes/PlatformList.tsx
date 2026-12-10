'use client';

import { useEffect, useRef, useState } from 'react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import Icon from '@/components/ui/Icon';
import Notice from '@/components/ui/Notice';
import { errorMessage } from '@/lib/api/errors';
import { safeHttpUrl } from '@/lib/url';
import { swapMoves } from './form';
import { useDeleteSource, useSwapSources, useUpdateSource } from './hooks';
import type { Source } from './hooks';
import PlatformForm from './PlatformForm';
import '@/assets/css/PlatformList.css';

interface PlatformCardProps {
  source: Source;
  index: number;
  count: number;
  moving: boolean;
  removing: boolean;
  removeError: unknown;
  onMove: (id: number, direction: -1 | 1) => void;
  onRemove: (id: number) => void;
  onAnnounce: (message: string) => void;
}

function PlatformCard({ source, index, count, moving, removing, removeError, onMove, onRemove, onAnnounce }: PlatformCardProps) {
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const update = useUpdateSource(source.id);
  const href = source.url ? safeHttpUrl(source.url) : undefined;

  useEffect(() => {
    if (editing || !wasEditing.current) return;
    wasEditing.current = false;
    editButton.current?.focus();
  }, [editing]);

  function startEditing() {
    update.reset();
    wasEditing.current = true;
    setEditing(true);
  }

  function toggle(enabled: boolean) {
    if (update.isPending) return;
    update.reset();
    update.mutate({ enabled }, { onSuccess: (saved) => onAnnounce(`« ${saved.name} » ${saved.enabled ? 'activée' : 'désactivée'}.`) });
  }

  if (editing) {
    return (
      <li className="platform-card" id={`plateforme-${source.id}`}>
        <PlatformForm
          source={source}
          onCancel={() => setEditing(false)}
          onSaved={(saved) => {
            setEditing(false);
            onAnnounce(`Plateforme « ${saved.name} » enregistrée.`);
          }}
        />
      </li>
    );
  }

  return (
    <li className={source.enabled ? 'platform-card card' : 'platform-card card platform-card--disabled'} id={`plateforme-${source.id}`} tabIndex={-1}>
      <div className="platform-card__head">
        <span className={`icon-pill ${source.enabled ? 'tone-success' : 'tone-neutral'}`}>
          <Icon name="Globe" />
        </span>
        <div className="platform-card__identity">
          <p className="platform-card__name">{source.name}</p>
          <code className="platform-card__slug">{source.slug}</code>
        </div>
        {!source.enabled && <Badge tone="neutral" icon="EyeOff">Désactivée</Badge>}
      </div>
      {source.url && (
        <p className="platform-card__url">
          {href ? (
            <a className="platform-card__link" href={href} target="_blank" rel="noopener noreferrer">
              <Icon name="ExternalLink" size="sm" />
              <span>{source.url}</span>
              <span className="visually-hidden"> (nouvel onglet)</span>
            </a>
          ) : (
            source.url
          )}
        </p>
      )}
      {source.notes && <p className="platform-card__notes">{source.notes}</p>}
      <div className="platform-card__actions">
        <Checkbox
          role="switch"
          label="Activée"
          checked={source.enabled}
          aria-disabled={update.isPending || undefined}
          onChange={(event) => toggle(event.target.checked)}
        />
        <div className="platform-card__buttons">
          <Button icon="ArrowUp" data-move="up" aria-label={`Monter ${source.name}`} disabled={index === 0 || moving} onClick={() => onMove(source.id, -1)}>
            Monter
          </Button>
          <Button icon="ArrowDown" data-move="down" aria-label={`Descendre ${source.name}`} disabled={index === count - 1 || moving} onClick={() => onMove(source.id, 1)}>
            Descendre
          </Button>
          <Button ref={editButton} icon="Pencil" aria-label={`Modifier ${source.name}`} onClick={startEditing}>
            Modifier
          </Button>
          <ConfirmDelete
            label="Supprimer"
            ariaLabel={`Supprimer la plateforme ${source.name}`}
            warning={`Supprimer « ${source.name} » : l’agent ne la consultera plus. Action irréversible.`}
            isPending={removing}
            error={removeError}
            onConfirm={() => onRemove(source.id)}
          />
        </div>
      </div>
      {update.isError && <Notice tone="danger">{errorMessage(update.error)}</Notice>}
    </li>
  );
}

export default function PlatformList({ sources, onAnnounce }: { sources: Source[]; onAnnounce: (message: string) => void }) {
  const swap = useSwapSources();
  const remove = useDeleteSource();
  const list = useRef<HTMLOListElement>(null);
  const focusAfterMove = useRef<{ id: number; direction: -1 | 1 } | null>(null);

  useEffect(() => {
    const target = focusAfterMove.current;
    if (swap.isPending || !target) return;
    focusAfterMove.current = null;
    const card = list.current?.querySelector(`#plateforme-${target.id}`);
    const wanted = card?.querySelector<HTMLButtonElement>(`[data-move="${target.direction < 0 ? 'up' : 'down'}"]`);
    const other = card?.querySelector<HTMLButtonElement>(`[data-move="${target.direction < 0 ? 'down' : 'up'}"]`);
    (wanted && !wanted.disabled ? wanted : other)?.focus();
  }, [swap.isPending]);

  function move(id: number, direction: -1 | 1) {
    const index = sources.findIndex((source) => source.id === id);
    const moves = swapMoves(sources, index, direction);
    if (!moves || swap.isPending) return;
    swap.reset();
    focusAfterMove.current = { id, direction };
    swap.mutate(moves, {
      onSuccess: () => onAnnounce(`« ${sources[index]?.name} » ${direction < 0 ? 'monte' : 'descend'} en position ${index + direction + 1} sur ${sources.length}.`),
    });
  }

  function removeSource(id: number) {
    const name = sources.find((source) => source.id === id)?.name;
    remove.reset();
    remove.mutate(id, {
      onSuccess: () => {
        onAnnounce(`Plateforme « ${name} » supprimée.`);
        list.current?.focus();
      },
    });
  }

  return (
    <>
      {swap.isError && <Notice tone="danger">{errorMessage(swap.error)}</Notice>}
      <ol className="platform-list" ref={list} tabIndex={-1} aria-label="Plateformes par ordre de priorité">
        {sources.map((source, index) => (
          <PlatformCard
            key={source.id}
            source={source}
            index={index}
            count={sources.length}
            moving={swap.isPending}
            removing={remove.isPending && remove.variables === source.id}
            removeError={remove.variables === source.id ? remove.error : null}
            onMove={move}
            onRemove={removeSource}
            onAnnounce={onAnnounce}
          />
        ))}
      </ol>
    </>
  );
}
