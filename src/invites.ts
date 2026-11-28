const key = 'gestao-culto:convite-pendente';
type InviteStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function pendingInvite(href: string, storage: InviteStorage) {
  const current = new URL(href).searchParams.get('invite');
  return current || storage.getItem(key);
}

export function stashInviteForRedirect(href: string, storage: InviteStorage) {
  const current = new URL(href).searchParams.get('invite');
  if (current) storage.setItem(key, current);
}

export function clearInvite(href: string, storage: InviteStorage) {
  const current = new URL(href);
  current.searchParams.delete('invite');
  storage.removeItem(key);
  return current.pathname + current.search + current.hash;
}
