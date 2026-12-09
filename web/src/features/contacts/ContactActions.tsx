import ButtonLink from '@/components/ui/ButtonLink';
import type { Contact } from '@/lib/api/types';
import { safeHttpUrl } from '@/lib/url';
import '@/assets/css/ContactActions.css';

export default function ContactActions({ contact }: { contact: Contact }) {
  const linkedin = contact.linkedin ? safeHttpUrl(contact.linkedin) : undefined;
  const phone = contact.phone?.replace(/[^\d+]/g, '');
  if (!contact.email && !phone && !linkedin) return null;
  return (
    <div className="contact-actions">
      {contact.email && (
        <ButtonLink href={`mailto:${contact.email}`} icon="Mail" iconOnly aria-label={`Écrire à ${contact.name}`} title="E-mail" />
      )}
      {phone && <ButtonLink href={`tel:${phone}`} icon="Phone" iconOnly aria-label={`Appeler ${contact.name}`} title="Téléphone" />}
      {linkedin && (
        <ButtonLink
          href={linkedin}
          icon="Link"
          iconOnly
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Profil LinkedIn de ${contact.name} (nouvel onglet)`}
          title="LinkedIn"
        />
      )}
    </div>
  );
}
