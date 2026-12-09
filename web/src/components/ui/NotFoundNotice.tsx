import Link from 'next/link';

interface NotFoundNoticeProps {
  what: string;
  backHref: string;
  backLabel: string;
}

export default function NotFoundNotice({ what, backHref, backLabel }: NotFoundNoticeProps) {
  return (
    <section>
      <h1>{what} introuvable</h1>
      <p>Cet élément n’existe pas ou a été supprimé.</p>
      <p>
        <Link href={backHref}>{backLabel}</Link>
      </p>
    </section>
  );
}
