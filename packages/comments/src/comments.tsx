import DataStore from '@openstad-headless/data-store/src';
import { getResourceId } from '@openstad-headless/lib/get-resource-id';
import { loadWidget } from '@openstad-headless/lib/load-widget';
import type { BaseProps, ProjectSettingProps } from '@openstad-headless/types';
import { Banner, Paginator } from '@openstad-headless/ui/src';
import { Spacer } from '@openstad-headless/ui/src';
import { Filters } from '@openstad-headless/ui/src/stem-begroot-and-resource-overview/filter';
import '@utrecht/component-library-css';
import {
  Button,
  Heading,
  Heading3,
  Paragraph,
} from '@utrecht/component-library-react';
import '@utrecht/design-tokens/dist/root.css';
import React, {
  createContext,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import NotificationProvider from '../../lib/NotificationProvider/notification-provider';
import NotificationService from '../../lib/NotificationProvider/notification-service';
import hasRole from '../../lib/has-role';
import {
  anonymousLoginUrl,
  canCommentWithoutLogin,
  needsAnonymousLogin,
  savePendingComment,
  takePendingComment,
} from '../../lib/pending-comment';
import './index.css';
import CommentForm from './parts/comment-form.js';
import Comment from './parts/comment.js';
import type { CommentFormProps } from './types/comment-form-props';

// This type holds all properties needed for this component to work
export type CommentsWidgetProps = BaseProps &
  ProjectSettingProps & {
    resourceId: string;
    resourceIdRelativePath?: string;
    title?: string;
    sentiment?: string;
    useSentiments?: Array<string>;
    emptyListText?: string;
    placeholder?: string;
    formIntro?: string;
    hideReplyAsAdmin?: boolean; // todo: wat is dit?
    canComment?: boolean;
    canLike?: boolean;
    canDislike?: boolean;
    canReply?: boolean;
    showForm?: boolean;
    closedText?: string;
    requiredUserRole?: string;
    likeRequiredUserRole?: string;
    descriptionMinLength?: number;
    descriptionMaxLength?: number;
    selectedComment?: Number | undefined;
    customTitle?: string;
    onlyIncludeTags?: string;
    loginText?: string;
    defaultSorting?: string;
    sorting?: Array<{ value: string; label: string }>;
    setRefreshComments?: React.Dispatch<any>;
    itemsPerPage?: number;
    overridePage?: number;
    onOverridePageConsumed?: () => void;
    displayPagination?: boolean;
    displaySearchBar?: boolean;
    extraReplyButton?: boolean;
    onGoToLastPage?: (goToLastPage: () => void) => void;
    extraFieldsTagGroups?: Array<{
      type: string;
      label?: string;
      multiple: boolean;
    }>;
    defaultTags?: string;
    includeOrExclude?: string;
    onlyIncludeOrExcludeTagIds?: string;
    overrideSort?: string;
    confirmation?: boolean;
    overwriteEmailAddress?: string;
    confirmationReplies?: boolean;
    widgetId?: number;
    searchTerm?: string;
    autoApply?: boolean;
    displayCollapsibleFilter?: boolean;
    variant?: 'micro-score' | 'medium';
  } & Partial<Pick<CommentFormProps, 'formIntro' | 'placeholder'>>;

export const CommentWidgetContext = createContext<
  | (CommentsWidgetProps & {
      setRefreshComments: React.Dispatch<React.SetStateAction<boolean>>;
    })
  | undefined
>(undefined);

function CommentsInner({
  title,
  sentiment,
  emptyListText,
  placeholder,
  formIntro,
  selectedComment,
  loginText,
  itemsPerPage,
  onGoToLastPage,
  displayPagination = false,
  displaySearchBar = false,
  extraReplyButton = false,
  overridePage,
  onOverridePageConsumed,
  setRefreshComments: parentSetRefreshComments = () => {}, // parent setter as fallback
  defaultTags,
  includeOrExclude = 'include',
  onlyIncludeOrExcludeTagIds = '',
  overrideSort = '',
  confirmation = false,
  overwriteEmailAddress = '',
  confirmationReplies = false,
  searchTerm = '',
  autoApply = false,
  displayCollapsibleFilter = false,
  variant = 'medium',
  ...props
}: CommentsWidgetProps) {
  const instanceId = useId();
  const loginDescriptionId = `${instanceId}-login-description`;

  const [refreshKey, setRefreshKey] = useState(0); // Key for SWR refresh
  const [page, setPage] = useState<number>(0);
  const [totalPages, setTotalPages] = useState(0);
  const [pageSize] = useState<number>(itemsPerPage || 20);
  const [search, setSearch] = useState<string>('');

  useEffect(() => {
    if (searchTerm !== search) setSearch(searchTerm);
  }, [searchTerm]);

  const datastore = new DataStore({
    projectId: props.projectId,
    api: props.api,
  });

  const tagIds =
    !!onlyIncludeOrExcludeTagIds && onlyIncludeOrExcludeTagIds.startsWith(',')
      ? onlyIncludeOrExcludeTagIds.substring(1)
      : onlyIncludeOrExcludeTagIds;

  const { data: allTags } = datastore.useTags({
    projectId: props.projectId,
    type: '',
  });

  const stringToArray = (str: string) => {
    return str
      .split(',')
      .map((id) => parseInt(id.trim(), 10))
      .filter((id) => !isNaN(id));
  };

  const tagIdsArray = stringToArray(tagIds);

  function determineTags(
    includeOrExclude: string,
    allTags: any,
    tagIdsArray: Array<number>
  ) {
    let filteredTagIdsArray: Array<number> = [];
    try {
      if (includeOrExclude === 'exclude' && tagIdsArray.length > 0) {
        const filteredTags = allTags.filter(
          (tag: { id: number }) => !tagIdsArray.includes(tag.id)
        );
        const filteredTagIds = filteredTags.map(
          (tag: { id: number }) => tag.id
        );
        filteredTagIdsArray = filteredTagIds;
      } else if (includeOrExclude === 'include') {
        filteredTagIdsArray = tagIdsArray;
      }

      const filteredTagsIdsString = filteredTagIdsArray.join(',');

      return {
        tagsString: filteredTagsIdsString || '',
      };
    } catch (error) {
      return {
        tagsString: '',
      };
    }
  }

  const { tagsString: filteredTagsIdsString } = determineTags(
    includeOrExclude,
    allTags,
    tagIdsArray
  );

  const goToLastPage = useCallback(() => {
    if (totalPages > 0 && displayPagination) {
      setPage(totalPages - 1);
    }
  }, [totalPages, displayPagination]);

  useEffect(() => {
    if (onGoToLastPage) {
      onGoToLastPage(goToLastPage);
    }
  }, [onGoToLastPage, goToLastPage]);

  useEffect(() => {
    if (typeof overridePage === 'number' && overridePage !== page) {
      setPage(overridePage);
      if (onOverridePageConsumed) {
        onOverridePageConsumed();
      }
    }
  }, [overridePage]);

  const refreshComments = () => {
    setRefreshKey((prevKey) => prevKey + 1); // Increment the key to trigger a refresh
    parentSetRefreshComments((prev: boolean) => !prev); // Trigger any parent-level refresh logic
  };

  let resourceId = String(
    getResourceId({
      resourceId: parseInt(props.resourceId || ''),
      url: document.location.href,
      targetUrl: props.resourceIdRelativePath,
    })
  ); // todo: make it a number throughout the code

  let args = {
    parentSetRefreshComments,
    title,
    sentiment,
    emptyListText,
    placeholder,
    formIntro,
    canComment:
      typeof props.comments?.canComment != 'undefined'
        ? props.comments.canComment
        : true,
    canLike:
      typeof props.comments?.canLike != 'undefined'
        ? props.comments.canLike
        : true,
    canDislike:
      typeof props.comments?.canDislike != 'undefined'
        ? props.comments.canDislike
        : false,
    canReply:
      typeof props.comments?.canReply != 'undefined'
        ? props.comments.canReply
        : true,
    showForm: typeof props.showForm != 'undefined' ? props.showForm : true,
    closedText:
      props.comments?.closedText ||
      'Het insturen van reacties is gesloten, u kunt niet meer reageren',
    requiredUserRole: props.comments?.requiredUserRole || 'member',
    likeRequiredUserRole: props.comments?.likeRequiredUserRole || 'member',
    descriptionMinLength: props.comments?.descriptionMinLength || 30,
    descriptionMaxLength: props.comments?.descriptionMaxLength || 500,
    minCharactersWarning:
      props?.comments?.minCharactersWarning ||
      'Nog minimaal {minCharacters} tekens',
    maxCharactersWarning:
      props?.comments?.maxCharactersWarning ||
      'Je hebt nog {maxCharacters} tekens over',
    minCharactersError:
      props?.comments?.minCharactersError ||
      'De tekst mag niet korter zijn dan {minCharacters} tekens',
    maxCharactersError:
      props?.comments?.maxCharactersError ||
      'De tekst mag niet langer zijn dan {maxCharacters} tekens',
    adminLabel: props.comments?.adminLabel || 'admin',
    editorLabel: props.comments?.editorLabel,
    variant: variant || 'medium',
    ...props,
  } as CommentsWidgetProps;

  const [sort, setSort] = useState<string | undefined>(
    props.defaultSorting || 'createdAt_asc'
  );

  const activeSort = overrideSort || sort;

  const useCommentsData = {
    projectId: props.projectId,
    resourceId: resourceId,
    sentiment: args.sentiment,
    onlyIncludeTagIds:
      props.onlyIncludeTags || filteredTagsIdsString || undefined,
    search: search || '',
    refreshKey,
    page: displayPagination ? page : undefined,
    pageSize: displayPagination ? pageSize : undefined,
    noPagination: !displayPagination,
    sort: activeSort,
  };

  const {
    data: comments,
    metadata: commentsMeta,
    isLoading,
  } = datastore.useComments(useCommentsData);

  const { data: resource } = datastore.useResource({
    projectId: props.projectId,
    resourceId: resourceId,
  });
  const [canComment, setCanComment] = useState(args.canComment);
  const [disableSubmit, setDisableSubmit] = useState(false);
  const [commentCount, setCommentCount] = useState(0);

  useEffect(() => {
    if (!resource) return;
    let statuses = resource.statuses || [];
    for (let status of statuses) {
      if (status.extraFunctionality?.canComment === false) {
        setCanComment(false);
      }
    }
  }, [resource]);
  if (canComment === false) args.canComment = canComment;

  const { data: currentUser } = datastore.useCurrentUser({ ...args });

  const notifySuccess = () =>
    NotificationService.addNotification(
      'Reactie succesvol geplaatst',
      'success'
    );
  const notifyFailed = () =>
    NotificationService.addNotification('Reactie plaatsen mislukt', 'error');

  const defaultSetRefreshComments = () => {};

  const pendingTarget = {
    form: 'comments' as const,
    projectId: props.projectId,
    resourceId,
    widgetId: props.widgetId,
  };

  async function submitComment(formData: any) {
    // commenting without logging in: get an anonymous account first and send
    // the comment when the visitor is back on this page
    if (
      !formData?.id &&
      needsAnonymousLogin(currentUser, args.requiredUserRole)
    ) {
      const loginUrl = anonymousLoginUrl(args.login);
      if (loginUrl && savePendingComment(pendingTarget, formData)) {
        setDisableSubmit(true);
        document.location.href = loginUrl;
      } else {
        notifyFailed();
      }
      return;
    }

    setDisableSubmit(true);
    const formDataCopy = { ...formData };

    formDataCopy.resourceId = `${resourceId}`;

    const defaultTagsArray = defaultTags
      ? defaultTags
          .split(',')
          .map((tag) => parseInt(tag.trim(), 10))
          .filter((tag) => !isNaN(tag))
      : [];

    const formTags: string[] = [];
    Object.keys(formDataCopy)
      .filter((key) => key.startsWith('tags-'))
      .forEach((key) => {
        const tagsValue = formDataCopy[key];
        if (Array.isArray(tagsValue)) {
          formTags.push(...tagsValue);
        } else if (typeof tagsValue === 'string') {
          formTags.push(...tagsValue.split(',').map((tag) => tag));
        }
      });

    const allTags = Array.from(new Set([...defaultTagsArray, ...formTags]));
    formDataCopy.tags = allTags;

    formDataCopy.confirmation = confirmation || false;
    formDataCopy.confirmationReplies = confirmationReplies || false;
    formDataCopy.overwriteEmailAddress =
      confirmation && overwriteEmailAddress ? overwriteEmailAddress : '';
    // the api resolves the notification recipient from this widget's config
    formDataCopy.widgetId = props.widgetId;
    formDataCopy.embeddedUrl = window.location.href;

    try {
      if (formDataCopy.id) {
        let comment = comments.find((c: any) => c.id == formDataCopy.id);
        if (formDataCopy.parentId) {
          let parent = comments.find((c: any) => c.id == formDataCopy.parentId);
          comment = parent.replies.find((c: any) => c.id == formDataCopy.id);
        }
        await comment.update(formDataCopy);
        console.log(
          `[comments] updated: commentId=${formDataCopy.id} resourceId=${resourceId}`
        );

        notifySuccess();
        setDisableSubmit(false);
      } else {
        await comments.create(formDataCopy);
        console.log(`[comments] created: resourceId=${resourceId}`);

        notifySuccess();
        setDisableSubmit(false);
      }

      refreshComments();
    } catch (err: any) {
      console.error(
        `[comments] submit failed: resourceId=${resourceId} error=${err?.message}`
      );
      notifyFailed();
      setDisableSubmit(false);
    }
  }

  // back from the anonymous login: send the comment typed before it, once the
  // list has loaded (otherwise the first fetch overwrites the new comment)
  useEffect(() => {
    if (isLoading || !comments) return;
    if (!hasRole(currentUser, args.requiredUserRole)) return;
    const pending = takePendingComment(pendingTarget);
    if (!pending) return;
    sectionRef.current?.scrollIntoView({ block: 'start' });
    // the list was fetched moments ago, so the refetch after the remount would
    // be deduplicated by SWR; force it
    submitComment(pending).then(() => datastore.refresh());
  }, [comments, currentUser, isLoading]);

  useEffect(() => {
    if (comments) {
      setCommentCount(commentsMeta?.totalCount ?? comments.length ?? 0);
    }
  }, [comments, commentsMeta]);

  useEffect(() => {
    if (commentsMeta && displayPagination) {
      setTotalPages(Math.ceil((commentsMeta.totalCount || 0) / pageSize));
    } else if (
      comments &&
      Array.isArray(comments) &&
      comments.length > 0 &&
      displayPagination
    ) {
      setTotalPages(Math.ceil(comments.length / pageSize));
    }
  }, [comments, commentsMeta, displayPagination, pageSize]);

  const randomIdRef = useRef(
    Math.random().toString(36).replace('0.', 'container_')
  );
  const randomId = randomIdRef.current;
  const sectionRef = useRef<HTMLElement>(null);
  const scrolledToCommentRef = useRef<Number | undefined>(undefined);

  useEffect(() => {
    if (selectedComment === undefined || Number(selectedComment) < 0) {
      scrolledToCommentRef.current = undefined;
      return;
    }
    if (scrolledToCommentRef.current === selectedComment) return;

    const commentElement = sectionRef.current?.querySelector(
      `#comment-${selectedComment}`
    );
    if (commentElement) {
      commentElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      scrolledToCommentRef.current = selectedComment;
    }
  }, [selectedComment, page, comments]);

  const scrollToTop = () => {
    const divElement = document.getElementById(randomId);

    if (divElement) {
      divElement.scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  };

  return (
    <CommentWidgetContext.Provider
      value={{
        ...args,
        setRefreshComments: refreshComments || defaultSetRefreshComments,
      }}>
      <section className="osc" id={randomId} ref={sectionRef}>
        <Heading3 className="comments-title">
          {comments && title?.replace(/\[\[nr\]\]/, commentCount.toString())}
          {!comments && title}
        </Heading3>

        {!args.canComment ? (
          <Banner>
            <Spacer size={2} />
            <p>{args.closedText}</p>
            <Spacer size={2} />
          </Banner>
        ) : null}

        {!args.canComment && hasRole(currentUser, 'moderator') ? (
          <Banner>
            <p>U kunt nog reageren vanwege uw rol als moderator</p>
            <Spacer size={2} />
          </Banner>
        ) : null}

        {args.canComment &&
        !hasRole(currentUser, args.requiredUserRole) &&
        !canCommentWithoutLogin(args.requiredUserRole) ? (
          <>
            {formIntro && (
              <>
                <p>{formIntro}</p>
                <Spacer size={1} />
              </>
            )}
            <Banner className="big" role="complementary">
              <p id={loginDescriptionId}>{loginText}</p>
              <Spacer size={1} />
              <Button
                appearance="primary-action-button"
                aria-describedby={loginDescriptionId}
                onClick={() => {
                  // login
                  if (args.login?.url) {
                    document.location.href = args.login.url;
                  }
                }}
                type="button">
                Inloggen
              </Button>
            </Banner>
          </>
        ) : null}

        {/* {(args.canComment && hasRole(currentUser, args.requiredUserRole)) && type === 'resource' || hasRole(currentUser, 'moderator') && type === 'resource' ? ( */}
        {args.canComment &&
        args.showForm &&
        (hasRole(currentUser, args.requiredUserRole) ||
          canCommentWithoutLogin(args.requiredUserRole)) ? (
          <div className="input-container">
            <CommentForm
              {...args}
              disableSubmit={disableSubmit}
              submitComment={submitComment}
            />
            <Spacer size={1} />
          </div>
        ) : null}

        <Spacer size={1} />

        {((props.sorting || []).length > 0 && datastore) || displaySearchBar ? (
          <>
            <Filters
              className="osc-flex-columned"
              dataStore={datastore}
              sorting={props.sorting || []}
              displaySorting={(props.sorting || []).length > 0 && datastore}
              defaultSorting={props.defaultSorting || 'createdAt_asc'}
              onUpdateFilter={(f) => {
                if (
                  [
                    'createdAt_desc',
                    'createdAt_asc',
                    'title_asc',
                    'title_desc',
                    'votes_desc',
                    'votes_asc',
                    'random',
                    'score',
                  ].includes(f.sort)
                ) {
                  setSort(f.sort);
                }
                setSearch(f?.search?.text || '');
                setPage(0);
              }}
              applyText={'Toepassen'}
              resources={undefined}
              displaySearch={displaySearchBar || false}
              displayTagFilters={false}
              searchPlaceholder={''}
              resetText={'Reset'}
              displayCollapsibleFilter={displayCollapsibleFilter}
              autoApply={autoApply}
            />

            <Spacer size={1} />
          </>
        ) : null}

        {Array.isArray(comments) &&
          comments.length === 0 &&
          (isLoading ? (
            <Paragraph className="osc-loading-results-text">Laden...</Paragraph>
          ) : (
            <Paragraph className="osc-no-results-text">
              {search
                ? `Er zijn geen resultaten gevonden voor "${search}".`
                : emptyListText}
            </Paragraph>
          ))}

        {(comments || [])?.map((comment: any, index: number) => {
          let attributes = {
            ...args,
            comment,
            submitComment,
            setRefreshComments: refreshComments,
          };
          return (
            <Comment
              {...attributes}
              disableSubmit={disableSubmit}
              index={index}
              key={index}
              selected={selectedComment === comment?.id}
              extraReplyButton={extraReplyButton}
            />
          );
        })}

        {displayPagination && (
          <>
            <Spacer size={4} />
            <div className="osc-comments-paginator col-span-full">
              <Paginator
                page={page || 0}
                totalPages={totalPages || 1}
                onPageChange={(newPage) => {
                  setPage(newPage);
                  scrollToTop();
                }}
              />
            </div>
          </>
        )}

        <NotificationProvider />
      </section>
    </CommentWidgetContext.Provider>
  );
}

function Comments({
  title = '[[nr]] reacties',
  sentiment = 'no sentiment',
  emptyListText = 'Nog geen reacties geplaatst.',
  placeholder = 'Typ hier uw reactie',
  formIntro = '',
  selectedComment,
  loginText = 'Inloggen om deel te nemen aan de discussie.',
  setRefreshComments = () => {},
  onGoToLastPage,
  overridePage,
  variant = 'medium',
  ...props
}: CommentsWidgetProps) {
  const [refreshKey, setRefreshKey] = useState(false);

  const triggerRefresh = () => {
    setRefreshKey((prevKey) => !prevKey);
  };

  useEffect(() => {
    if (typeof setRefreshComments === 'function') {
      setRefreshComments(triggerRefresh);
    }
  }, [setRefreshComments]);

  return (
    <div>
      <CommentsInner
        key={refreshKey ? 'refresh' : 'no-refresh'}
        title={title}
        sentiment={sentiment}
        emptyListText={emptyListText}
        placeholder={placeholder}
        formIntro={formIntro}
        selectedComment={selectedComment}
        loginText={loginText}
        setRefreshComments={triggerRefresh}
        onGoToLastPage={onGoToLastPage}
        overridePage={overridePage}
        variant={variant}
        {...props}
      />
    </div>
  );
}

Comments.loadWidget = loadWidget;

export { Comments };
