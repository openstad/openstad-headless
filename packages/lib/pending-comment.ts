import { hasRole } from './has-role';

// A project can let visitors comment without logging in
// (config.comments.requiredUserRole = 'anonymous'). The API still needs an
// account to attach the comment to, so the first comment sends the visitor
// through the anonymous login, which asks nothing unless the admin configured
// required fields. The comment waits in sessionStorage (this tab only) and is
// posted when the visitor comes back.

const STORAGE_KEY = 'osc-pending-comment';
const MAX_AGE_MS = 30 * 60 * 1000;

type Target = {
  // which form saved it: a document map also renders a comments list for the
  // same widget and resource, and must not have its comment taken by that list
  form: 'comments' | 'documentmap';
  projectId?: string | number;
  resourceId?: string | number;
  widgetId?: string | number;
};

type Stored = {
  target: string;
  data: Record<string, any>;
  savedAt: number;
};

const targetKey = ({ form, projectId, resourceId, widgetId }: Target) =>
  [form, projectId, resourceId, widgetId]
    .map((part) => `${part ?? ''}`)
    .join(':');

const session = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch (err) {
    return null;
  }
};

// Show the comment form to a visitor without an account?
export function canCommentWithoutLogin(requiredUserRole?: string): boolean {
  return requiredUserRole === 'anonymous';
}

// Must this visitor pass the anonymous login before the comment can be sent?
export function needsAnonymousLogin(
  currentUser: any,
  requiredUserRole?: string
): boolean {
  return (
    canCommentWithoutLogin(requiredUserRole) &&
    !hasRole(currentUser, 'anonymous')
  );
}

export function savePendingComment(
  target: Target,
  data: Record<string, any>
): boolean {
  const storage = session();
  if (!storage) return false;
  const entry: Stored = {
    target: targetKey(target),
    data,
    savedAt: Date.now(),
  };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(entry));
    return true;
  } catch (err) {
    return false;
  }
}

// Returns the comment saved for this widget and removes it, so it is sent once.
export function takePendingComment(target: Target): Record<string, any> | null {
  const storage = session();
  if (!storage) return null;
  let entry: Stored | null = null;
  try {
    entry = JSON.parse(storage.getItem(STORAGE_KEY) || 'null');
  } catch (err) {
    entry = null;
  }
  if (!entry || entry.target !== targetKey(target)) return null;
  storage.removeItem(STORAGE_KEY);
  if (!entry.savedAt || Date.now() - entry.savedAt > MAX_AGE_MS) return null;
  return entry.data || null;
}

// Liking comments without logging in works the same way, with its own
// setting (config.comments.likeRequiredUserRole): the like waits here while
// the visitor gets an anonymous account, and is placed on return.
const LIKE_STORAGE_KEY = 'osc-pending-like';

export type Opinion = 'yes' | 'no';

type LikeTarget = {
  projectId?: string | number;
  commentId?: string | number;
};

const likeKey = ({ projectId, commentId }: LikeTarget) =>
  `${projectId ?? ''}:${commentId ?? ''}`;

export function savePendingLike(target: LikeTarget, opinion: Opinion): boolean {
  const storage = session();
  if (!storage || !target.commentId) return false;
  try {
    storage.setItem(
      LIKE_STORAGE_KEY,
      JSON.stringify({ target: likeKey(target), opinion, savedAt: Date.now() })
    );
    return true;
  } catch (err) {
    return false;
  }
}

// The like saved for this comment, removed so it is placed once.
export function takePendingLike(target: LikeTarget): Opinion | null {
  const storage = session();
  if (!storage || !target.commentId) return null;
  let entry: any = null;
  try {
    entry = JSON.parse(storage.getItem(LIKE_STORAGE_KEY) || 'null');
  } catch (err) {
    entry = null;
  }
  if (!entry || entry.target !== likeKey(target)) return null;
  storage.removeItem(LIKE_STORAGE_KEY);
  if (!entry.savedAt || Date.now() - entry.savedAt > MAX_AGE_MS) return null;
  return entry.opinion === 'no' ? 'no' : entry.opinion === 'yes' ? 'yes' : null;
}

// The widget loader already filled in the current page as the redirect.
export function anonymousLoginUrl(login: any): string {
  return login?.anonymous?.url || '';
}
