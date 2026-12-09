const AVATAR_COUNT = 8;
const INITIAL_PATTERN = /[\p{L}\p{N}]/u;

export function avatarIndex(name: string): number {
  const normalized = name.trim().toLowerCase();
  let sum = 0;
  for (let i = 0; i < normalized.length; i += 1) sum += normalized.charCodeAt(i);
  return sum % AVATAR_COUNT;
}

export function avatarInitial(name: string): string {
  const match = INITIAL_PATTERN.exec(name);
  return match ? match[0].toLocaleUpperCase('fr') : '?';
}
