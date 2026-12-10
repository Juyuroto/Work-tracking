import Link from 'next/link';
import CompanyAvatar from '@/components/ui/CompanyAvatar';
import Icon from '@/components/ui/Icon';
import type { Company } from '@/lib/api/types';
import '@/assets/css/CompanyCard.css';

interface CompanyCardProps {
  company: Company;
  applications: number | undefined;
  contacts: number | undefined;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count > 1 ? many : one}`;
}

export default function CompanyCard({ company, applications, contacts }: CompanyCardProps) {
  const details = [
    { icon: 'MapPin', value: company.city },
    { icon: 'Building2', value: company.sector },
    { icon: 'Users', value: company.size },
  ] as const;
  return (
    <li className="card card--interactive company-card">
      <div className="company-card__head">
        <CompanyAvatar name={company.name} size="md" />
        <h2 className="company-card__title clamp-2">
          <Link className="card__link" href={`/entreprises/${company.id}`}>
            {company.name}
          </Link>
        </h2>
        <Icon name="ChevronRight" className="company-card__chevron" />
      </div>
      <div className="company-card__foot">
      <ul className="meta-list">
        {details.map(({ icon, value }) =>
          value ? (
            <li key={icon} className="meta">
              <Icon name={icon} size="sm" />
              {value}
            </li>
          ) : null,
        )}
      </ul>
      {(applications !== undefined || contacts !== undefined) && (
        <ul className="company-card__counts">
          {applications !== undefined && (
            <li className={applications === 0 ? 'company-card__count company-card__count--zero' : 'company-card__count'} title={plural(applications, 'candidature', 'candidatures')}>
              <Icon name="Briefcase" size="sm" />
              <span aria-hidden="true">{applications}</span>
              <span className="sr-only">{plural(applications, 'candidature', 'candidatures')}</span>
            </li>
          )}
          {contacts !== undefined && (
            <li className={contacts === 0 ? 'company-card__count company-card__count--zero' : 'company-card__count'} title={plural(contacts, 'contact', 'contacts')}>
              <Icon name="Users" size="sm" />
              <span aria-hidden="true">{contacts}</span>
              <span className="sr-only">{plural(contacts, 'contact', 'contacts')}</span>
            </li>
          )}
        </ul>
      )}
      </div>
    </li>
  );
}
