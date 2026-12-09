import { SessionContext } from '@/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ArrowLeft, Search, Undo2, User, UserPlus } from 'lucide-react';
import React, { useContext, useEffect, useId, useState } from 'react';

export type SubmitterUser = {
  id: number;
  name?: string | null;
  displayName?: string | null;
  email?: string | null;
};

type Props = {
  projectId: string;
  // The userId the form will send; undefined means "the logged in admin".
  value?: number;
  onChange: (userId: number | undefined) => void;
  // The user the saved resource belongs to, when editing.
  originalUser?: SubmitterUser | null;
  // A new resource without a chosen user goes on the name of the logged in
  // admin; an existing one without a user stays as it is.
  isNew: boolean;
};

const SEARCH_DEBOUNCE_MS = 300;
const MIN_SEARCH_LENGTH = 2;

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export function submitterName(user?: SubmitterUser | null) {
  return user?.displayName || user?.name || user?.email || 'Naam onbekend';
}

// A dedicated search: the general user list is for admins only, and moderators and
// editors add submissions on behalf of others too.
function usersUrl(projectId: string, q: string) {
  const params = new URLSearchParams({ q });
  return `/api/openstad/api/project/${projectId}/user/submitter-search?${params.toString()}`;
}

async function searchUsers(
  projectId: string,
  q: string
): Promise<SubmitterUser[]> {
  const res = await fetch(usersUrl(projectId, q));
  if (!res.ok) throw new Error('Zoeken is niet gelukt');
  const json = await res.json();
  return json?.records ?? json ?? [];
}

function Initials({ user }: { user?: SubmitterUser | null }) {
  const letters = submitterName(user)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-200 text-sm font-semibold text-gray-700">
      {letters || <User className="h-5 w-5" />}
    </span>
  );
}

export function ResourceSubmitterField({
  projectId,
  value,
  onChange,
  originalUser,
  isNew,
}: Props) {
  const session = useContext(SessionContext);
  const fieldId = useId();

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'search' | 'create'>('search');

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SubmitterUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // The form only holds an id; remember who that id is so it can be shown.
  const [picked, setPicked] = useState<SubmitterUser | null>(null);

  const hasOriginal = !!originalUser?.id;
  const isChanged = hasOriginal ? value !== originalUser?.id : !!value;

  let shownUser: SubmitterUser | null = null;
  if (value && picked?.id === value) shownUser = picked;
  else if (value && originalUser?.id === value) shownUser = originalUser;

  // A value without a known user (a form reset, a stale id): look it up.
  useEffect(() => {
    if (!value || !projectId) return;
    if (picked?.id === value || originalUser?.id === value) return;
    let cancelled = false;
    fetch(`/api/openstad/api/project/${projectId}/user/${value}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((user) => {
        if (!cancelled && user?.id) setPicked(user);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [value, projectId, picked?.id, originalUser?.id]);

  useEffect(() => {
    const term = query.trim();
    if (!open || term.length < MIN_SEARCH_LENGTH) {
      setResults([]);
      setSearchError('');
      setIsSearching(false);
      return;
    }
    let cancelled = false;
    setIsSearching(true);
    const timeoutId = setTimeout(async () => {
      try {
        const found = await searchUsers(projectId, term);
        if (cancelled) return;
        setResults(found);
        setSearchError('');
      } catch {
        if (cancelled) return;
        setResults([]);
        setSearchError('Zoeken is niet gelukt. Probeer het opnieuw.');
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [query, open, projectId]);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setView('search');
      setQuery('');
      setCreateError('');
    }
  }

  function select(user: SubmitterUser) {
    setPicked(user);
    onChange(user.id);
    setOpen(false);
  }

  function showCreate() {
    const term = query.trim();
    setNewEmail(isEmail(term) ? term : '');
    setNewName(isEmail(term) ? '' : term);
    setCreateError('');
    setView('create');
  }

  async function createAndSelect() {
    if (isCreating) return;
    const name = newName.trim();
    const email = newEmail.trim().toLowerCase();
    if (!name) return setCreateError('Vul een naam in.');
    if (!isEmail(email))
      return setCreateError('Vul een geldig e-mailadres in.');

    setIsCreating(true);
    setCreateError('');
    try {
      // Someone with this address may already take part in the project.
      const existing = (await searchUsers(projectId, email)).find(
        (user) => user.email?.toLowerCase() === email
      );
      if (existing) return select(existing);

      const res = await fetch(`/api/openstad/api/project/${projectId}/user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email }),
      });
      if (res.status === 401) {
        // The project does not allow new users, e.g. because it has ended.
        return setCreateError(
          'In dit project kunnen geen nieuwe gebruikers worden aangemaakt.'
        );
      }
      if (!res.ok) throw new Error('create failed');
      const user = await res.json();
      select({
        id: user.id,
        name: user.name || name,
        displayName: user.displayName,
        email: user.email || email,
      });
    } catch {
      setCreateError(
        'Deze persoon kon niet worden toegevoegd. Bestaat er al een gebruiker met dit e-mailadres? Zoek die dan op.'
      );
    } finally {
      setIsCreating(false);
    }
  }

  // The popover is rendered in a portal, but React still bubbles its events
  // to the resource form; Enter must not save the whole resource.
  function onEnter(action: () => void) {
    return (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      action();
    };
  }

  const term = query.trim();
  const canSearch = term.length >= MIN_SEARCH_LENGTH;

  return (
    <div className="rounded-md border border-gray-200 bg-gray-50 p-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Initials
            user={
              shownUser ||
              (value || !isNew ? null : { id: 0, name: session.name })
            }
          />
          <div className="min-w-0">
            <p
              className="truncate font-semibold text-gray-900"
              data-testid="submitter-name">
              {value
                ? shownUser
                  ? submitterName(shownUser)
                  : `Gebruiker ${value}`
                : !isNew
                  ? 'Geen indiener'
                  : session.name
                    ? `${session.name} (jij)`
                    : 'Jij'}
            </p>
            <p className="truncate text-sm text-gray-600">
              {value
                ? shownUser?.email || 'Geen e-mailadres bekend'
                : isNew
                  ? 'De inzending komt op je eigen naam te staan.'
                  : 'Deze inzending is aan niemand gekoppeld.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isChanged && (
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                onChange(hasOriginal ? originalUser?.id : undefined)
              }>
              <Undo2 className="mr-2 h-4 w-4" />
              {hasOriginal ? 'Herstellen' : 'Toch op eigen naam'}
            </Button>
          )}
          <Popover open={open} onOpenChange={onOpenChange}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline">
                <User className="mr-2 h-4 w-4" />
                {hasOriginal || value
                  ? 'Andere indiener kiezen'
                  : 'Namens iemand anders indienen'}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-96 max-w-[90vw] p-0">
              {view === 'search' ? (
                <div>
                  <div className="relative border-b p-3">
                    <label htmlFor={`${fieldId}-search`} className="sr-only">
                      Zoek op naam of e-mailadres
                    </label>
                    <Search className="pointer-events-none absolute left-6 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <Input
                      id={`${fieldId}-search`}
                      autoFocus
                      autoComplete="off"
                      className="pl-9"
                      placeholder="Zoek op naam of e-mailadres"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={onEnter(() => {
                        // Results of an earlier term may still be shown.
                        if (!isSearching && results.length === 1)
                          select(results[0]);
                      })}
                    />
                  </div>

                  <div
                    className="max-h-72 overflow-y-auto"
                    aria-live="polite"
                    aria-busy={isSearching}>
                    {!canSearch && (
                      <p className="px-4 py-6 text-sm text-gray-600">
                        Typ minimaal {MIN_SEARCH_LENGTH} tekens om te zoeken
                        tussen de gebruikers van dit project.
                      </p>
                    )}
                    {canSearch && searchError && (
                      <p className="px-4 py-6 text-sm text-red-700">
                        {searchError}
                      </p>
                    )}
                    {canSearch &&
                      !searchError &&
                      !isSearching &&
                      results.length === 0 && (
                        <p className="px-4 py-6 text-sm text-gray-600">
                          Niemand gevonden voor “{term}”.
                        </p>
                      )}
                    {results.length > 0 && (
                      <ul>
                        {results.map((user) => (
                          <li key={user.id}>
                            <button
                              type="button"
                              className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-gray-100 focus:bg-gray-100 focus:outline-none"
                              onClick={() => select(user)}>
                              <Initials user={user} />
                              <span className="min-w-0">
                                <span className="block truncate font-medium text-gray-900">
                                  {submitterName(user)}
                                </span>
                                {user.email && (
                                  <span className="block truncate text-sm text-gray-600">
                                    {user.email}
                                  </span>
                                )}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="border-t p-2">
                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full justify-start"
                      onClick={showCreate}>
                      <UserPlus className="mr-2 h-4 w-4" />
                      Nieuwe persoon toevoegen
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 p-4">
                  <div>
                    <p className="font-semibold text-gray-900">
                      Nieuwe persoon toevoegen
                    </p>
                    <p className="mt-1 text-sm text-gray-600">
                      Deze persoon wordt gebruiker van dit project. Er wordt nu
                      geen e-mail verstuurd.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`${fieldId}-name`}
                      className="text-sm font-medium">
                      Naam
                    </label>
                    <Input
                      id={`${fieldId}-name`}
                      autoFocus
                      autoComplete="off"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      onKeyDown={onEnter(createAndSelect)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`${fieldId}-email`}
                      className="text-sm font-medium">
                      E-mailadres
                    </label>
                    <Input
                      id={`${fieldId}-email`}
                      type="email"
                      autoComplete="off"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      onKeyDown={onEnter(createAndSelect)}
                    />
                  </div>
                  {createError && (
                    <p role="alert" className="text-sm text-red-700">
                      {createError}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setView('search')}>
                      <ArrowLeft className="mr-2 h-4 w-4" />
                      Terug
                    </Button>
                    <Button
                      type="button"
                      disabled={isCreating}
                      onClick={createAndSelect}>
                      {isCreating ? 'Bezig...' : 'Toevoegen en kiezen'}
                    </Button>
                  </div>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </div>
  );
}

export default ResourceSubmitterField;
