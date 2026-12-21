import React from 'react';

export function KeepClicksInPopup({ children }: { children: React.ReactNode }) {
  return <div onClick={(event) => event.stopPropagation()}>{children}</div>;
}

export async function saveCommentEdit(
  comment: { update: (data: any) => Promise<unknown> },
  values: Record<string, any>,
  extra: { widgetId?: number | string; embeddedUrl: string }
): Promise<boolean> {
  const { sentiment, ...changes } = values;
  try {
    await comment.update({ ...changes, ...extra });
    return true;
  } catch (err: any) {
    console.error(
      `[document-map] comment update failed: commentId=${values.id} error=${err?.message}`
    );
    return false;
  }
}
