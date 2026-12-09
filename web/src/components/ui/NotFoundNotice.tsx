import ButtonLink from './ButtonLink';
import EmptyState from './EmptyState';

interface NotFoundNoticeProps {
  what: string;
  backHref: string;
  backLabel: string;
}

export default function NotFoundNotice({ what, backHref, backLabel }: NotFoundNoticeProps) {
  return (
    <EmptyState icon="SearchX" headingLevel={1} title={`${what} introuvable`} description="Cet élément n’existe pas ou a été supprimé.">
      <ButtonLink href={backHref} icon="ArrowLeft">
        {backLabel}
      </ButtonLink>
    </EmptyState>
  );
}
