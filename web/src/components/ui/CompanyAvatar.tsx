import { avatarIndex, avatarInitial } from '@/lib/avatar.ts';
import '@/assets/css/CompanyAvatar.css';

export type AvatarSize = 'sm' | 'md' | 'lg';

export default function CompanyAvatar({ name, size = 'md' }: { name: string; size?: AvatarSize }) {
  return (
    <span className={`avatar avatar--${size} avatar--${avatarIndex(name)}`} aria-hidden="true">
      {avatarInitial(name)}
    </span>
  );
}
