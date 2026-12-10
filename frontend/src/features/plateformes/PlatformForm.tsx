'use client';

import Button from '@/components/ui/Button';
import FormFeedback from '@/components/ui/FormFeedback';
import TextField from '@/components/ui/TextField';
import { useEntityForm } from '@/hooks/useEntityForm';
import { platformToValues, validatePlatform, valuesToCreate, valuesToUpdate } from './form';
import { useCreateSource, useUpdateSource } from './hooks';
import type { Source } from './hooks';
import '@/assets/css/PlatformForm.css';

interface PlatformFormProps {
  source?: Source;
  onSaved: (source: Source) => void;
  onCancel: () => void;
}

export default function PlatformForm({ source, onSaved, onCancel }: PlatformFormProps) {
  const create = useCreateSource();
  const update = useUpdateSource(source?.id ?? 0);
  const form = useEntityForm({
    initial: platformToValues(source),
    validate: validatePlatform,
    toBody: source ? valuesToUpdate : valuesToCreate,
    mutation: source ? update : create,
    onSaved: (saved: Source) => {
      onSaved(saved);
      if (!source) form.reset();
    },
    conflictField: 'name',
  });
  const { values, setField, errors } = form;

  return (
    <form className="platform-form card" onSubmit={form.handleSubmit} noValidate>
      <TextField label="Nom" icon="Globe" required value={values.name} onChange={setField('name')} error={errors.name} />
      <TextField label="Adresse" icon="Link" type="url" value={values.url} onChange={setField('url')} error={errors.url} hint="Adresse complète, avec https://" />
      <TextField label="Notes" multiline value={values.notes} onChange={setField('notes')} error={errors.notes} hint="Par exemple « API publique, sinon le site »." />
      <FormFeedback errors={errors} unplaced={form.unplaced} error={form.error} isSaved={false} savedMessage="" />
      <div className="form-actions">
        <Button icon="X" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" variant="primary" icon="Save" pending={form.isPending} pendingLabel="Enregistrement…">
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
