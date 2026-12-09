import CompanyAvatar from '@/components/ui/CompanyAvatar';
import '@/assets/css/ChipList.css';

interface ChipListProps {
  items: string[];
  tone?: 'accent' | 'success' | 'danger' | 'neutral';
  avatar?: boolean;
}

export default function ChipList({ items, tone = 'accent', avatar = false }: ChipListProps) {
  const shown = items.map((item) => item.trim()).filter((item) => item !== '');
  if (shown.length === 0) return null;
  return (
    <ul className="chip-list" aria-hidden="true">
      {shown.map((item, index) => (
        <li className={`chip chip--${tone}`} key={`${item}-${index}`}>
          {avatar && <CompanyAvatar name={item} size="sm" />}
          <span className="chip__text">{item}</span>
        </li>
      ))}
    </ul>
  );
}
