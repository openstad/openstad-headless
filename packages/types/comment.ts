// This should be typed from the datastore, not here.
export type Comment = {
  id: number;
  delete: (arg: number) => void;
  submitLike: () => Comment;
  submitDislike: () => Comment;
} & Partial<{
  parentId: number;
  resourceId: number;
  userId: number;
  sentiment: string;
  description: string;
  label: string;
  images: Array<{ url: string; name?: string }> | null;
  yes: number;
  no: number;
  netVotes: number;
  hasUserLiked: boolean;
  hasUserDisliked: boolean;
  authorStaffRole: 'admin' | 'editor' | null;
  createDateHumanized: string;

  replies: Array<Comment>;

  user?: { displayName: string; role?: string };

  tags?: Array<{
    id: string;
    name: string;
    type: string;
  }>;

  can?: {
    reply: boolean;
    delete: boolean;
    edit: boolean;
  };
}>;
