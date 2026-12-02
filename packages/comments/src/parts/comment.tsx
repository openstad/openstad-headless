import DataStore from '@openstad-headless/data-store/src';
import { Spacer } from '@openstad-headless/ui/src';
import '@utrecht/component-library-css';
import {
  Button,
  ButtonGroup,
  Heading,
  Paragraph,
} from '@utrecht/component-library-react';
import '@utrecht/design-tokens/dist/root.css';
import React, { useContext, useEffect, useRef } from 'react';
import { useState } from 'react';

import hasRole from '../../../lib/has-role';
import {
  anonymousLoginUrl,
  canCommentWithoutLogin,
  needsAnonymousLogin,
  savePendingLike,
  takePendingLike,
} from '../../../lib/pending-comment';
import type { Opinion } from '../../../lib/pending-comment';
import { CommentWidgetContext } from '../comments';
import '../index.css';
import type { CommentProps } from '../types/comment-props';
import { AuthorBadge } from './author-badge';
import CommentForm from './comment-form.js';

// comments placed without logging in come from an account without a name
const anonymousAuthorName = 'Anonieme deelnemer';

function Comment({
  comment = {
    id: 0,
    delete(arg) {
      throw new Error('Not implemented');
    },
    submitLike() {
      throw new Error('Not implemented');
    },
    submitDislike() {
      throw new Error('Not implemented');
    },
  },
  showDateSeperately = false,
  selected,
  disableReplyFeatures = false,
  disableLocationLink = false,
  keepMenuIconStatic = false,
  type,
  index,
  adminLabel,
  editorLabel,
  disableSubmit = false,
  extraReplyButton = false,
  setRefreshComments,
  variant = 'medium',
  ...props
}: CommentProps) {
  const widgetContext = useContext(CommentWidgetContext);

  const args = {
    comment,
    selected,
    adminLabel,
    editorLabel,
    ...props,
  } as CommentProps;

  const datastore = new DataStore(args);
  const { data: currentUser } = datastore.useCurrentUser({ ...args });
  const articleRef = useRef<HTMLElement>(null);
  const [isReplyFormActive, setIsReplyFormActive] = useState<boolean>(false);
  const [editMode, setEditMode] = useState<boolean>(false);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [yesVotes, setYesVotes] = useState<number>(args.comment.yes || 0);
  const [noVotes, setNoVotes] = useState<number>(args.comment.no || 0);
  const [netVotes, setNetVotes] = useState<number>(args.comment.netVotes || 0);
  const [hasUserLiked, setHasUserLiked] = useState<boolean>(
    args.comment.hasUserLiked || false
  );
  const [hasUserDisliked, setHasUserDisliked] = useState<boolean>(
    args.comment.hasUserDisliked || false
  );

  useEffect(() => {
    setYesVotes(args.comment.yes || 0);
    setNoVotes(args.comment.no || 0);
    setNetVotes(args.comment.netVotes || 0);
    setHasUserLiked(args.comment.hasUserLiked || false);
    setHasUserDisliked(args.comment.hasUserDisliked || false);
  }, [
    args.comment.yes,
    args.comment.no,
    args.comment.netVotes,
    args.comment.hasUserLiked,
    args.comment.hasUserDisliked,
  ]);

  function toggleReplyForm() {
    // todo: scrollto
    setIsReplyFormActive(!isReplyFormActive);
  }

  function toggleEditForm() {
    setEditMode(!editMode);
  }

  function canReply() {
    if (!widgetContext || !widgetContext.canComment) return false;
    if (!widgetContext.canReply) return false; // widget setting
    return args.comment.can && args.comment.can.reply;
  }

  // liking has its own setting, apart from commenting
  const likeRole = widgetContext?.likeRequiredUserRole || 'member';

  function canLike() {
    if (!widgetContext || !widgetContext.canComment) return false;
    if (hasRole(currentUser, 'moderator')) return true;
    return hasRole(currentUser, likeRole) || canCommentWithoutLogin(likeRole);
  }

  // liking without logging in: get an anonymous account first and place the
  // like when the visitor is back on this page
  function likeAfterAnonymousLogin(opinion: Opinion) {
    if (!needsAnonymousLogin(currentUser, likeRole)) return false;
    const loginUrl = anonymousLoginUrl(widgetContext?.login);
    const target = {
      projectId: widgetContext?.projectId,
      commentId: args.comment.id,
    };
    if (loginUrl && savePendingLike(target, opinion)) {
      document.location.href = loginUrl;
    }
    return true;
  }

  function canEdit() {
    if (!widgetContext || !widgetContext.canComment) return false;
    if (hasRole(currentUser, 'moderator')) return true;
    return args.comment.can && args.comment.can.edit;
  }

  function canDelete() {
    if (!widgetContext || !widgetContext.canComment) return false;
    if (hasRole(currentUser, 'moderator')) return true;
    return args.comment.can && args.comment.can.delete;
  }

  // back from the anonymous login: place the like made before it
  useEffect(() => {
    if (!currentUser?.id || !hasRole(currentUser, likeRole)) return;
    const opinion = takePendingLike({
      projectId: widgetContext?.projectId,
      commentId: args.comment?.id,
    });
    if (opinion === 'yes' && !hasUserLiked) handleLike();
    if (opinion === 'no' && !hasUserDisliked) handleDislike();
  }, [currentUser?.id, args.comment?.id]);

  if (!widgetContext) {
    return null;
  }

  const findLocation = (index: number) => () => {
    const scope: ParentNode =
      articleRef.current?.closest('.openstad') ?? document;

    const markerIcons = Array.from(
      scope.querySelectorAll('.leaflet-marker-icon')
    );
    const comments = Array.from(scope.querySelectorAll('.comment-item'));
    const markersForComment = markerIcons.filter((markerIcon) =>
      markerIcon.classList.contains(`id-${index}`)
    );
    const isAlreadySelected = markersForComment.some((markerIcon) =>
      markerIcon.classList.contains('--highlightedIcon')
    );

    markerIcons.forEach((markerIcon) =>
      markerIcon.classList.remove('--highlightedIcon')
    );
    comments.forEach((comment) => comment.classList.remove('selected'));

    if (!isAlreadySelected) {
      markersForComment.forEach((markerIcon) =>
        markerIcon.classList.add('--highlightedIcon')
      );
      scope.querySelector(`#comment-${index}`)?.classList.toggle('selected');
    }
  };

  async function handleLike() {
    if (likeAfterAnonymousLogin('yes')) return;
    const newData =
      (await args.comment.submitLike()) as CommentProps['comment'];

    setHasUserLiked(newData.hasUserLiked || false);
    setHasUserDisliked(newData.hasUserDisliked || false);
    setYesVotes(newData.yes || 0);
    setNoVotes(newData.no || 0);
    setNetVotes(newData.netVotes || 0);
  }

  async function handleDislike() {
    if (likeAfterAnonymousLogin('no')) return;
    const newData =
      (await args.comment.submitDislike()) as CommentProps['comment'];

    setHasUserLiked(newData.hasUserLiked || false);
    setHasUserDisliked(newData.hasUserDisliked || false);
    setYesVotes(newData.yes || 0);
    setNoVotes(newData.no || 0);
    setNetVotes(newData.netVotes || 0);
  }

  return (
    <article
      ref={articleRef}
      className={`comment-item ${selected ? 'selected' : ''}`}
      id={`comment-${comment?.id}`}
      onClick={
        disableLocationLink ? undefined : findLocation(comment?.id || 0)
      }>
      <section className="comment-item-header">
        <Heading
          level={4}
          appearance="utrecht-heading-6"
          className={`reaction-name`}>
          {args.comment.user &&
            (args.comment.user.displayName || anonymousAuthorName)}{' '}
          <AuthorBadge
            staffRole={args.comment.authorStaffRole}
            adminLabel={adminLabel}
            editorLabel={editorLabel}
          />
        </Heading>
        {canEdit() || canDelete() ? (
          <div className="edit-delete-button-group">
            <Button
              appearance="subtle-button"
              onClick={() => setIsOpen(!isOpen)}>
              <div>
                <i
                  className={
                    isOpen && !keepMenuIconStatic
                      ? 'ri-close-fill'
                      : 'ri-more-fill'
                  }></i>
                <span className="sr-only">Bewerken</span>
              </div>
            </Button>

            {isOpen && (
              <div className="DropdownMenuContent">
                <ButtonGroup direction="column">
                  <Button
                    appearance="secondary-action-button"
                    className="DropdownMenuItem"
                    onClick={() => {
                      setIsOpen(false);
                      toggleEditForm();
                    }}>
                    Bewerken
                  </Button>
                  <Button
                    appearance="secondary-action-button"
                    className="DropdownMenuItem"
                    onClick={() => {
                      if (args.comment && confirm('Weet u het zeker?'))
                        args.comment.delete(args.comment.id);
                    }}>
                    Verwijderen
                  </Button>
                </ButtonGroup>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {editMode ? (
        <CommentForm
          {...args}
          activeMode="edit"
          comment={args.comment}
          disableSubmit={disableSubmit}
          placeholder={widgetContext.placeholder}
          submitComment={(e) => {
            if (props.submitComment) {
              props.submitComment(e);
            }
            toggleEditForm();
          }}
        />
      ) : (
        <>
          <Spacer size={0.25} />
          <Paragraph className="comment-reaction-text">
            {args.comment.description}
          </Paragraph>
          <Spacer size={0.25} />
          {showDateSeperately && (
            <Paragraph className="comment-reaction-strong-text">
              {args.comment.createDateHumanized}
            </Paragraph>
          )}
        </>
      )}
      {!args.comment.parentId && (
        <section className="comment-item-footer">
          <Paragraph className="comment-reaction-strong-text">
            {args.comment.createDateHumanized}
          </Paragraph>
          <ButtonGroup className={`variant-${variant}`}>
            <div>
              {widgetContext.canLike &&
                (canLike() ? (
                  <Button
                    appearance="secondary-action-button"
                    className={hasUserLiked ? `active` : ''}
                    onClick={handleLike}>
                    <i
                      className={
                        hasUserLiked ? 'ri-thumb-up-fill' : 'ri-thumb-up-line'
                      }></i>
                    {variant != 'micro-score' && (
                      <>
                        Mee eens (<span>{yesVotes}</span>)
                      </>
                    )}
                    {variant == 'micro-score' && (
                      <span className="sr-only">Mee eens</span>
                    )}
                  </Button>
                ) : (
                  <Button disabled>
                    <i className="ri-thumb-up-line"></i>
                    {variant != 'micro-score' && (
                      <>
                        Mee eens (<span>{yesVotes}</span>)
                      </>
                    )}
                    {variant == 'micro-score' && (
                      <span className="sr-only">Mee eens</span>
                    )}
                  </Button>
                ))}
              {variant == 'micro-score' && (
                <Paragraph className="comment-reaction-score">
                  <span className="sr-only">Score</span> {netVotes}
                </Paragraph>
              )}
              {widgetContext.canDislike &&
                (canLike() ? (
                  <Button
                    appearance="secondary-action-button"
                    className={hasUserDisliked ? `active` : ''}
                    onClick={handleDislike}>
                    <i
                      className={
                        hasUserDisliked
                          ? 'ri-thumb-down-fill'
                          : 'ri-thumb-down-line'
                      }></i>
                    {variant != 'micro-score' && (
                      <>
                        Mee oneens (<span>{noVotes}</span>)
                      </>
                    )}
                    {variant == 'micro-score' && (
                      <span className="sr-only">Mee oneens</span>
                    )}
                  </Button>
                ) : (
                  <Button disabled>
                    <i className="ri-thumb-down-line" aria-hidden="true"></i>
                    {variant != 'micro-score' && (
                      <>
                        Mee oneens (<span>{noVotes}</span>)
                      </>
                    )}
                    {/* ponytail: ook de disabled dislike-knop een naam geven in micro-variant (1.1.1) */}
                    {variant == 'micro-score' && (
                      <span className="sr-only">Mee oneens</span>
                    )}
                  </Button>
                ))}
            </div>
            {canReply() ? (
              <Button
                appearance="primary-action-button"
                onClick={() => toggleReplyForm()}>
                Reageren
              </Button>
            ) : null}
          </ButtonGroup>
        </section>
      )}

      {args.comment.parentId && (
        <>
          <section className="comment-item-footer">
            <Paragraph className="comment-reaction-strong-text">
              {args.comment.createDateHumanized}
            </Paragraph>
            <ButtonGroup className={`variant-${variant}`}>
              <div>
                {widgetContext.canLike &&
                  (canLike() ? (
                    <Button
                      appearance="secondary-action-button"
                      className={hasUserLiked ? `active` : ''}
                      onClick={handleLike}>
                      <i
                        className={
                          hasUserLiked ? 'ri-thumb-up-fill' : 'ri-thumb-up-line'
                        }></i>
                      {variant != 'micro-score' && (
                        <>
                          Mee eens (<span>{yesVotes}</span>)
                        </>
                      )}
                      {variant == 'micro-score' && (
                        <span className="sr-only">Mee eens</span>
                      )}
                    </Button>
                  ) : (
                    <Button disabled>
                      <i className="ri-thumb-up-line"></i>
                      {variant != 'micro-score' && (
                        <>
                          Mee eens (<span>{yesVotes}</span>)
                        </>
                      )}
                      {variant == 'micro-score' && (
                        <span className="sr-only">Mee eens</span>
                      )}
                    </Button>
                  ))}
                {variant == 'micro-score' && (
                  <Paragraph className="comment-reaction-score">
                    <span className="sr-only">Score</span> {netVotes}
                  </Paragraph>
                )}
                {widgetContext.canDislike &&
                  (canLike() ? (
                    <Button
                      appearance="secondary-action-button"
                      className={hasUserDisliked ? `active` : ''}
                      onClick={handleDislike}>
                      <i
                        className={
                          hasUserDisliked
                            ? 'ri-thumb-down-fill'
                            : 'ri-thumb-down-line'
                        }></i>
                      {variant != 'micro-score' && (
                        <>
                          Mee oneens (<span>{noVotes}</span>)
                        </>
                      )}
                      {variant == 'micro-score' && (
                        <span className="sr-only">Mee oneens</span>
                      )}
                    </Button>
                  ) : (
                    <Button disabled>
                      <i className="ri-thumb-down-line"></i>
                      {variant != 'micro-score' && (
                        <>
                          Mee oneens (<span>{noVotes}</span>)
                        </>
                      )}
                      {variant == 'micro-score' && (
                        <span className="sr-only">Mee oneens</span>
                      )}
                    </Button>
                  ))}
              </div>
            </ButtonGroup>
          </section>
        </>
      )}

      <Spacer size={1} />

      {!disableReplyFeatures &&
        args.comment.replies &&
        args.comment.replies.map((reply, index) => {
          return (
            <div className="reaction-container" key={index}>
              <Comment
                {...args}
                variant={variant}
                comment={reply}
                disableSubmit={disableSubmit}
                showDateSeperately={false}
              />
            </div>
          );
        })}

      {!disableReplyFeatures &&
        extraReplyButton &&
        !args.comment.parentId &&
        args.comment.replies &&
        args.comment.replies.length > 0 &&
        canReply() &&
        !isReplyFormActive && (
          <Button
            appearance="secondary-action-button"
            className="reply-container-button"
            onClick={() => toggleReplyForm()}>
            Reageren
          </Button>
        )}

      {!disableReplyFeatures && isReplyFormActive ? (
        <div className="reaction-container">
          <div className="input-container">
            <CommentForm
              {...args}
              activeMode="reply"
              disableSubmit={disableSubmit}
              formIntro="Reageer op deze reactie"
              parentId={args.comment.id}
              placeholder={widgetContext.placeholder}
              // hideReplyAsAdmin={true}
              submitComment={(e) => {
                if (props.submitComment) {
                  props.submitComment(e);
                }
                toggleReplyForm();
              }}
            />
            <Spacer size={0.5} />
            <Button className={'cancel-reply'} onClick={toggleReplyForm}>
              {' '}
              Annuleren{' '}
            </Button>
            <Spacer size={1} />
          </div>
        </div>
      ) : null}
    </article>
  );
}

export { Comment as default, Comment };
