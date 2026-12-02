import {
  CommentWidgetContext,
  Comments,
  CommentsWidgetProps,
} from '@openstad-headless/comments/src/comments';
import CommentComponent from '@openstad-headless/comments/src/parts/comment';
import DataStore from '@openstad-headless/data-store/src';
import { FormValue } from '@openstad-headless/form/src/form';
import { focusFirstTabbableAfter } from '@openstad-headless/leaflet-map/src/lib/focus-after';
import { MapAccessibleName } from '@openstad-headless/leaflet-map/src/map-accessible-name';
import MarkerIcon from '@openstad-headless/leaflet-map/src/marker-icon';
import { getResourceId } from '@openstad-headless/lib/get-resource-id';
import { getHashBackPath } from '@openstad-headless/lib/hash-back-path';
import { loadWidget } from '@openstad-headless/lib/load-widget';
import { sanitizeHtml } from '@openstad-headless/lib/sanitize';
import { LikeWidgetProps, Likes } from '@openstad-headless/likes/src/likes';
import type { BaseProps, ProjectSettingProps } from '@openstad-headless/types';
import { MultiSelect, headingLevels } from '@openstad-headless/ui/src';
import { Spacer } from '@openstad-headless/ui/src';
import SelectField from '@openstad-headless/ui/src/form-elements/select';
import { Filters } from '@openstad-headless/ui/src/stem-begroot-and-resource-overview/filter';
import '@utrecht/component-library-css';
import {
  Button,
  ButtonLink,
  Checkbox,
  FormLabel,
  Heading,
  Heading6,
  Link,
  Paragraph,
  Textarea,
} from '@utrecht/component-library-react';
import '@utrecht/design-tokens/dist/root.css';
import { CRS, Icon, LatLngBoundsLiteral } from 'leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ImageOverlay,
  MapContainer,
  Marker,
  MarkerProps,
  Popup,
  useMapEvents,
} from 'react-leaflet';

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
import './document-map.css';
import './gesture';
import { characterLimitError } from './lib/character-limit-error';

export type DocumentMapProps = BaseProps &
  ProjectSettingProps & {
    projectId?: string;
    widgetId?: number;
    resourceId?: string;
    resourceIdRelativePath?: string;
    documentWidth?: number;
    documentHeight?: number;
    zoom?: number;
    minZoom?: number;
    maxZoom?: number;
    iconDefault?: string;
    iconHighlight?: string;
    sentiment?: string;
    canComment?: boolean;
    requiredUserRole?: string;
    accessibilityUrlVisible?: boolean;
    accessibilityUrl?: string;
    accessibilityUrlText?: string;
    definitiveUrlVisible?: boolean;
    definitiveUrl?: string;
    definitiveUrlText?: string;
    statusId?: string;
    displayLikes?: boolean;
    tagGroups?: Array<{ type: string; label?: string; multiple: boolean }>;
    extraFieldsTagGroups?: Array<{
      type: string;
      label?: string;
      multiple: boolean;
    }>;
    defaultTags?: string;
    includeOrExclude?: string;
    extraFieldsDisplayTagGroupName?: boolean;
    onlyIncludeOrExcludeTagIds?: string;
    addCommentText?: string;
    addMarkerText?: string;
    submitCommentText?: string;
    displayResourceInfo?: string;
    displayMapSide?: string;
    displayResourceDescription?: string;
    displayResourceTitle?: string;
    displayResourceSummary?: string;
    headingLevel?: number;
    infoPopupContent?: string;
    likeWidget?: Omit<
      LikeWidgetProps,
      keyof BaseProps | keyof ProjectSettingProps | 'resourceId'
    >;
    commentsWidget?: Omit<
      CommentsWidgetProps,
      keyof BaseProps | keyof ProjectSettingProps | 'resourceId'
    >;
    largeDoc?: boolean;
    emptyListText?: string;
    loginText?: string;
    backUrlContent?: string;
    backUrlText?: string;
    infoPopupButtonText?: string;
    openInfoPopupOnInit?: string;
    closedText?: string;
    relativePathPrepend?: string;
    entireDocumentVisible?: 'entirely' | 'onlyTop';
    itemsPerPage?: number;
    displayPagination?: boolean;
    onlyAllowClickOnImage?: boolean;
    popupNotLoggedInText?: string;
    popupNotLoggedInButton?: string;
    minCharactersWarning?: string;
    maxCharactersWarning?: string;
    minCharactersError?: string;
    maxCharactersError?: string;
    filterBehavior?: string;
    defaultSorting?: string;
    sorting?: Array<{ value: string; label: string }>;
    displaySearchBar?: boolean;
    markerClickBehavior?: 'sidebar' | 'popup';
    hideCommentsList?: boolean;
    hideFilters?: boolean;
    hideToggleMarkers?: boolean;
  };

function DocumentMap({
  zoom = 1,
  minZoom = -6,
  maxZoom = 10,
  iconDefault,
  iconHighlight = 'https://cdn.pixabay.com/photo/2014/04/03/10/03/google-309740_1280.png',
  sentiment = 'no sentiment',
  accessibilityUrlVisible,
  definitiveUrlVisible,
  statusId,
  displayLikes = true,
  includeOrExclude = 'include',
  onlyIncludeOrExcludeTagIds = '',
  tagGroups = [],
  extraFieldsTagGroups = [],
  defaultTags = '',
  addCommentText = 'Voeg een reactie toe',
  addMarkerText = 'Toon Markers',
  submitCommentText = 'Versturen',
  displayResourceInfo = 'left',
  displayMapSide = 'left',
  displayResourceDescription = 'no',
  displayResourceTitle = 'yes',
  displayResourceSummary = 'yes',
  headingLevel = 2,
  infoPopupContent = 'Op deze afbeelding kun je reacties plaatsen. Klik op de afbeelding om een reactie toe te voegen. Klik op een marker om de bijbehorende reacties te bekijken.',
  largeDoc = false,
  loginText = 'Inloggen om deel te nemen aan de discussie',
  emptyListText = 'Nog geen reacties geplaatst',
  infoPopupButtonText = '',
  openInfoPopupOnInit = 'no',
  closedText = 'Het insturen van reacties is gesloten, u kunt niet meer reageren',
  relativePathPrepend = '',
  entireDocumentVisible = 'onlyTop',
  itemsPerPage = 9999,
  displayPagination = false,
  onlyAllowClickOnImage = false,
  popupNotLoggedInText = 'Om een reactie te plaatsen, moet je ingelogd zijn.',
  popupNotLoggedInButton = 'Inloggen',
  filterBehavior = 'or',
  defaultSorting,
  sorting = [],
  displaySearchBar = false,
  markerClickBehavior = 'sidebar',
  hideCommentsList = false,
  hideFilters = false,
  hideToggleMarkers = false,
  ...props
}: DocumentMapProps) {
  // The widget is embedded below the CMS page's <h1>, so it never renders an h1
  // itself (WCAG 1.3.1). Editors can set the level in the admin.
  const [hTitle, hSection] = headingLevels(headingLevel);

  const instanceId = useId();

  const [sort, setSort] = useState<string | undefined>(
    defaultSorting || 'createdAt_asc'
  );
  const [search, setSearch] = useState<string>('');

  let resourceId: string | undefined = String(
    getResourceId({
      resourceId: parseInt(props.resourceId || ''),
      url: document.location.href,
      targetUrl: props.resourceIdRelativePath,
    })
  ); // todo: make it a number throughout the code

  const datastore = new DataStore({
    projectId: props.projectId,
    api: props.api,
  });

  const { data: resource } = datastore.useResource({
    projectId: props.projectId,
    resourceId: resourceId,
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
        tags: filteredTagIdsArray || [],
      };
    } catch (error) {
      console.error('Error processing tags:', error);

      return {
        tagsString: '',
        tags: [],
      };
    }
  }

  const { tagsString: filteredTagsIdsString, tags: filteredTagIdsArray } =
    determineTags(includeOrExclude, allTags, tagIdsArray);

  const urlParams = new URLSearchParams(window.location.search);
  const urlTagIds = urlParams.get('tagIds');
  const urlTagIdsArray = urlTagIds ? stringToArray(urlTagIds) : [];

  const [selectedTags, setSelectedTags] =
    useState<Array<number>>(urlTagIdsArray);
  const [selectedTagsString, setSelectedTagsString] = useState<string>(
    urlTagIdsArray?.join(',') || ''
  );

  const prefilterTagObj =
    urlTagIdsArray && allTags
      ? allTags.filter((tag: { id: number }) => urlTagIdsArray.includes(tag.id))
      : [];
  const [refreshComments, setRefreshComments] = useState(0);

  const useCommentsData = {
    projectId: props.projectId,
    resourceId: resourceId,
    sentiment: sentiment,
    onlyIncludeTagIds: filteredTagsIdsString || undefined,
    search: search || '',
    refreshKey: refreshComments,
    sort: sort || 'createdAt_asc',
  };

  const { data: comments, isLoading: commentsLoading } =
    datastore.useComments(useCommentsData);

  const [allComments, setAllComments] = useState<Array<Comment>>(comments);
  const [filteredComments, setFilteredComments] =
    useState<Array<Comment>>(comments);
  const [commentValue, setCommentValue] = useState<string>('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  const handleCommentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setCommentValue(e.target.value);

    if (e.target.value.length > 0) {
      characterHelpText(e.target.value.length);
    } else {
      setHelpText('');
    }
  };

  useEffect(() => {
    setAllComments(comments);
  }, [comments]);

  useEffect(() => {
    const selectedTagsForFiltering = Array.isArray(selectedTags)
      ? selectedTags
      : [];
    const originalTagsForFiltering = Array.isArray(filteredTagIdsArray)
      ? filteredTagIdsArray
      : [];
    const allTagsToFilter =
      selectedTagsForFiltering.length > 0
        ? selectedTagsForFiltering
        : originalTagsForFiltering;

    const finalAllTagsToFilter = allTagsToFilter.map((tag: string | number) =>
      typeof tag === 'string' ? parseInt(tag, 10) : tag
    );

    const filtered =
      allComments &&
      allComments.filter((comment: any) => {
        if (finalAllTagsToFilter.length === 0) {
          return true;
        } else if (typeof comment.tags === 'undefined') {
          return false;
        }

        if (filterBehavior === 'and') {
          return finalAllTagsToFilter.every((tagId) =>
            comment.tags?.some((tag: { id: number }) => tag.id === tagId)
          );
        } else {
          return comment.tags?.some((tag: { id: number }) =>
            finalAllTagsToFilter.includes(tag.id)
          );
        }
      });

    const tagsNewString = !!finalAllTagsToFilter
      ? finalAllTagsToFilter.join(',')
      : '';

    setSelectedTagsString(tagsNewString);
    setFilteredComments(filtered);
  }, [selectedTags, allComments]);

  const [popupPosition, setPopupPosition] = useState<any>(null);
  const [selectedCommentIndex, setSelectedCommentIndex] = useState<number>();
  const [selectedMarkerIndex, setSelectedMarkerIndex] = useState<number>();
  const [selectedOptions, setSelected] = useState<Array<number>>([]);

  const updateTagListMultiple = (tagId: number) => {
    const tagAlreadySelected = selectedOptions.includes(tagId);
    const selected = [...selectedOptions];

    if (tagAlreadySelected) {
      const index = selected.indexOf(tagId);
      selected.splice(index, 1);
    } else {
      selected.push(tagId);
    }

    setSelected(selected);
  };

  const [docWidth, setDocumentWidth] = useState<number>(0);
  const [docHeight, setDocumentHeight] = useState<number>(0);
  const [isBoundsSet, setIsBoundsSet] = useState(false);
  const leafletMapRef = useRef<HTMLDivElement>(null);

  const imageUrl = resource.images ? resource.images[0].url : '';

  useEffect(() => {
    if (!imageUrl) return;
    const img = new Image();
    img.onload = () => {
      const containerWidth = leafletMapRef.current?.offsetWidth || 1920;
      const imageWidth = containerWidth * 0.8;
      const imageHeight = (img.height / img.width) * imageWidth;
      setDocumentWidth(imageWidth);
      setDocumentHeight(imageHeight);
    };
    img.src = imageUrl;
  }, [imageUrl]);

  const [bounds, setBounds] = useState<Array<Array<number>> | null>(null);

  useEffect(() => {
    if (!docWidth || !docHeight) return;

    const basicBounds: LatLngBoundsLiteral = [
      [0, docWidth / 2],
      [-docHeight, -docWidth / 2],
    ];

    const extendedBounds: LatLngBoundsLiteral = [
      [basicBounds[0][0] + docHeight * 0.2, basicBounds[0][1] + docWidth * 0.2],
      [basicBounds[1][0] - docHeight * 0.2, basicBounds[1][1] - docWidth * 0.2],
    ];

    setBounds(extendedBounds as number[][]);
  }, [docWidth, docHeight]);

  const contentRef = useRef<HTMLDivElement>(null);
  const skipTargetRef = useRef<HTMLDivElement>(null);
  const [randomId, setRandomId] = useState('');
  const [helpText, setHelpText] = useState('');

  const characterHelpText = (count: number) => {
    let helpText = '';

    const min = props.comments?.descriptionMinLength || 0;

    const minWarningText =
      props?.minCharactersWarning || 'Nog minimaal {minCharacters} karakters';
    let minWarning = minWarningText.replace(
      '{minCharacters}',
      (min - count).toString()
    );

    const max = props.comments?.descriptionMaxLength || Infinity;

    if (count < min) {
      helpText = minWarning;
    } else if (count > max) {
      const maxWarningText =
        props?.maxCharactersWarning ||
        'Je hebt {maxCharacters} karakters teveel';
      helpText = maxWarningText.replace(
        '{maxCharacters}',
        (count - max).toString()
      );
    } else {
      helpText = '';
    }

    setHelpText(helpText);
  };

  const [toggleMarker, setToggleMarker] = useState(true);

  const MapEvents = () => {
    const map = useMapEvents({
      click: (e) => {
        if (onlyAllowClickOnImage) {
          const imageBounds = bounds;
          const clickedLatLng = e.latlng;

          if (imageBounds && imageBounds.length) {
            // @ts-ignore
            const leafletBounds = L.latLngBounds(imageBounds);
            if (leafletBounds.contains(clickedLatLng)) {
              setPopupPosition(e.latlng);
            }
          }
        } else {
          setPopupPosition(e.latlng);
        }
      },
      popupclose: () => {
        setSelectedCommentIndex(-1);
        setSelectedMarkerIndex(-1);
        setPopupPosition(null);
      },
    });

    useEffect(() => {
      if (map && bounds && !!docHeight && !!docWidth && !isBoundsSet) {
        if (entireDocumentVisible === 'entirely') {
          map.fitBounds(bounds as LatLngBoundsLiteral);
        } else {
          map.setMaxBounds(bounds as LatLngBoundsLiteral);
          const topLeft = bounds[0];
          const topRight = [bounds[0][0], bounds[1][1]];

          const topBounds: LatLngBoundsLiteral = [
            [topLeft[0], topLeft[1]],
            [topRight[0], topRight[1]],
          ];

          try {
            map.flyToBounds(topBounds, { animate: true, duration: 0.2 });
            map.scrollWheelZoom.disable();
          } catch (e) {
            // Fall back to entire document view
            map.fitBounds(bounds as LatLngBoundsLiteral);
          }
        }
        setIsBoundsSet(true);
      }
    }, [map, bounds, entireDocumentVisible, isBoundsSet]);

    return null;
  };

  const notifySuccess = () =>
    NotificationService.addNotification(
      'Uw reactie is succesvol geplaatst!',
      'success'
    );
  const notifyFailed = () =>
    NotificationService.addNotification(
      'Uw reactie kon niet geplaatst worden',
      'error'
    );

  const pendingTarget = {
    form: 'documentmap' as const,
    projectId: props.projectId,
    resourceId,
    widgetId: props.widgetId,
  };

  type NewComment = { description: string; location: any; tags: number[] };

  const sendComment = async ({ description, location, tags }: NewComment) => {
    setIsSubmittingComment(true);
    try {
      const newComment = await comments.create({
        description,
        location,
        createdAt: new Date(),
        sentiment: 'no sentiment',
        tags,
        confirmation: props.commentsWidget?.confirmation || false,
        confirmationReplies: props.commentsWidget?.confirmationReplies || false,
        overwriteEmailAddress:
          props.commentsWidget?.confirmation &&
          props.commentsWidget?.overwriteEmailAddress
            ? props.commentsWidget.overwriteEmailAddress
            : '',
        // the api resolves the notification recipient from this widget's config
        widgetId: props.widgetId,
        embeddedUrl: window.location.href,
      });

      // after the anonymous login the list may not be filled in yet
      const addNewCommentToComments = [...(filteredComments || []), newComment];
      const newIndex = newComment?.id;

      setFilteredComments(addNewCommentToComments);
      setPopupPosition(null);
      setCommentValue('');
      setHelpText('');
      setSelected([]);
      setSelectedCommentIndex(newIndex);
      setSelectedMarkerIndex(newIndex);

      setRefreshComments((prev) => prev + 1);
      scrollToComment(newIndex);

      notifySuccess();
    } catch (error) {
      notifyFailed();
      console.error('Error creating comment:', error);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const addComment = async (e: any, position: any) => {
    e.preventDefault();
    e.stopPropagation();
    if (isSubmittingComment) return;

    if (
      commentValue.length >= props.comments?.descriptionMinLength &&
      commentValue.length <= props.comments?.descriptionMaxLength
    ) {
      const defaultTagsArray = defaultTags
        ? defaultTags
            .split(',')
            .map((tag) => parseInt(tag.trim(), 10))
            .filter((tag) => !isNaN(tag))
        : [];

      const newComment: NewComment = {
        description: commentValue,
        location: position,
        tags: Array.from(new Set([...defaultTagsArray, ...selectedOptions])),
      };

      // commenting without logging in: get an anonymous account first and
      // place the comment when the visitor is back on this page
      if (needsAnonymousLogin(currentUser, args.requiredUserRole)) {
        const loginUrl = anonymousLoginUrl(props.login);
        if (loginUrl && savePendingComment(pendingTarget, newComment)) {
          setIsSubmittingComment(true);
          document.location.href = loginUrl;
        } else {
          notifyFailed();
        }
        return;
      }

      await sendComment(newComment);
    } else {
      setHelpText(
        characterLimitError({
          length: commentValue.length,
          min: props.comments?.descriptionMinLength || 0,
          max: props.comments?.descriptionMaxLength || Infinity,
          minErrorText: props?.minCharactersError,
          maxErrorText: props?.maxCharactersError,
        })
      );
    }
  };

  const generateRandomId = () => {
    return (
      Math.random().toString(36).substring(2, 15) +
      Math.random().toString(36).substring(2, 15)
    );
  };
  const [backUrl, setBackUrl] = useState<string>();

  useEffect(() => {
    setRandomId(generateRandomId());
    const backPath = getHashBackPath(window.location.hash);
    if (backPath) {
      setBackUrl(relativePathPrepend + backPath);
    }
  }, [relativePathPrepend]);

  let args = {
    canComment:
      typeof props.comments?.canComment != 'undefined'
        ? props.comments.canComment
        : true,
    requiredUserRole: props.comments?.requiredUserRole || 'member',
  };

  const isPopupMarkerBehavior = markerClickBehavior === 'popup';
  const shouldShowCommentsList = !(isPopupMarkerBehavior && hideCommentsList);

  const { data: currentUser } = datastore.useCurrentUser({ ...args });

  // back from the anonymous login: place the comment made before it, once the
  // list has loaded (otherwise the first fetch overwrites the new comment)
  useEffect(() => {
    if (commentsLoading || !comments) return;
    if (!hasRole(currentUser, args.requiredUserRole)) return;
    const pending = takePendingComment(pendingTarget);
    if (!pending) return;
    // the lists were fetched moments ago, so SWR would deduplicate their
    // refetch; force it
    sendComment(pending as NewComment).then(() => datastore.refresh());
  }, [comments, currentUser, commentsLoading]);

  const [canComment, setCanComment] = useState(args.canComment);
  const [originalID, setOriginalID] = useState(undefined);
  const [isDefinitive, setIsDefinitive] = useState<boolean>();
  useEffect(() => {
    if (!resource) return;
    let statuses = resource.statuses || [];
    for (let status of statuses) {
      if (status.extraFunctionality?.canComment === false) {
        setCanComment(false);
      }
      if (status.id === Number(statusId)) {
        setIsDefinitive(true);
      }
    }
    if (resource.extraData?.originalId) {
      setOriginalID(resource.extraData?.originalId);
    }
  }, [resource, statusId]);

  if (canComment === false) args.canComment = canComment;

  interface ExtendedMarkerProps extends MarkerProps {
    id: string;
    index: number;
    color: string;
    label?: string;
  }

  const [overridePage, setoverridePage] = useState<number | undefined>(
    undefined
  );
  const scrollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isScrollable = function (ele: HTMLElement) {
    const hasScrollableContent = ele.scrollHeight > ele.clientHeight;
    const overflowYStyle = window.getComputedStyle(ele).overflowY;
    const isOverflowHidden = overflowYStyle.indexOf('hidden') !== -1;

    return hasScrollableContent && !isOverflowHidden;
  };

  const scrollToComment = (index: number) => {
    if (scrollIntervalRef.current) {
      clearInterval(scrollIntervalRef.current);
      scrollIntervalRef.current = null;
    }

    let attempts = 0;
    const maxAttempts = 10;
    const interval = 100;

    if (displayPagination) {
      const currentComment = filteredComments?.findIndex(
        (comment: any) => parseInt(comment.id) === index
      );
      if (typeof currentComment === 'number' && currentComment >= 0) {
        const commentPage = Math.floor(currentComment / itemsPerPage);
        setoverridePage(undefined);
        requestAnimationFrame(() => setoverridePage(commentPage));
      }
    }

    const tryScrollToComment = () => {
      const getAllComments = Array.from(
        document.getElementsByClassName('comment-item')
      );
      getAllComments.forEach((comment) => {
        if (comment.id !== `comment-${index}`) {
          comment.classList.remove('selected');
        }
      });

      const commentElement = document.getElementById(`comment-${index}`);
      if (commentElement) {
        const containerElement = document.querySelector(
          '.document-map-info-container'
        );

        const commentEl = commentElement as HTMLElement;
        const containerEl = containerElement as HTMLElement;

        if (containerElement) {
          const commentRect = commentEl.getBoundingClientRect();
          const scrollTop =
            window.pageYOffset || document.documentElement.scrollTop;
          const commentTop = commentRect.top + scrollTop;

          const canScrollCommentContainer = isScrollable(containerEl);

          if (canScrollCommentContainer) {
            containerEl.scrollTo({
              top: commentEl.offsetTop - containerEl.offsetTop,
              behavior: 'smooth',
            });
          } else {
            window.scrollTo({
              top: commentTop,
              behavior: 'smooth',
            });
          }
        }

        commentEl.classList.add('selected');
        if (scrollIntervalRef.current) {
          clearInterval(scrollIntervalRef.current);
          scrollIntervalRef.current = null;
        }
        return;
      }

      attempts++;
      if (attempts >= maxAttempts && scrollIntervalRef.current) {
        clearInterval(scrollIntervalRef.current);
        scrollIntervalRef.current = null;
      }
    };
    scrollIntervalRef.current = setInterval(tryScrollToComment, interval);
  };

  const MarkerWithId: React.FC<ExtendedMarkerProps> = ({
    id,
    index,
    color,
    label,
    ...props
  }) => {
    const markerRef = useRef<any>(null);
    const isDefaultColor = color === '#555588';

    useEffect(() => {
      const el = markerRef.current?.getElement?.();
      if (el && label) {
        el.setAttribute('aria-label', label);
      }
    }, [label]);

    return (
      <Marker
        {...props}
        ref={markerRef}
        icon={MarkerIcon({
          icon: {
            className: `${
              index === selectedMarkerIndex
                ? '--highlightedIcon'
                : '--defaultIcon'
            } ${isDefaultColor ? 'basic-icon' : ''} id-${index}`,
            color: !isDefaultColor ? color : undefined,
          },
        })}
        eventHandlers={{
          click: () => {
            if (index === selectedMarkerIndex) {
              setSelectedMarkerIndex(-1);
              setSelectedCommentIndex(-1);
            } else {
              setPopupPosition(null);
              if (isPopupMarkerBehavior) {
                updateMapBounds(true);
              }
              setSelectedMarkerIndex(index);
              setSelectedCommentIndex(index);
              if (!isPopupMarkerBehavior) {
                scrollToComment(index);
              }
            }
          },
          keydown: (e: L.LeafletKeyboardEvent) => {
            if (e.originalEvent.key === 'Enter') {
              if (index === selectedMarkerIndex) {
                setSelectedMarkerIndex(-1);
                setSelectedCommentIndex(-1);
              } else {
                setPopupPosition(null);
                if (isPopupMarkerBehavior) {
                  updateMapBounds(true);
                }
                setSelectedMarkerIndex(index);
                setSelectedCommentIndex(index);
                if (!isPopupMarkerBehavior) {
                  scrollToComment(index);
                }
              }
            }
          },
        }}
      />
    );
  };

  const selectedComment: any =
    filteredComments?.find(
      (comment: any) => parseInt(comment.id, 10) === selectedCommentIndex
    ) || null;
  const popupComment =
    selectedComment && isPopupMarkerBehavior
      ? {
          ...selectedComment,
          replies: [],
        }
      : selectedComment;
  const hasOpenPopup =
    !!popupPosition || (isPopupMarkerBehavior && !!popupComment);

  const popupCommentWidgetContextValue: CommentsWidgetProps & {
    setRefreshComments: React.Dispatch<React.SetStateAction<number>>;
  } = {
    ...props,
    resourceId: resourceId || '',
    canComment: args.canComment,
    canLike:
      typeof props.comments?.canLike != 'undefined'
        ? props.comments.canLike
        : true,
    canDislike:
      typeof props.comments?.canDislike != 'undefined'
        ? props.comments.canDislike
        : false,
    canReply: false,
    placeholder: props.commentsWidget?.placeholder || 'Typ hier uw reactie',
    requiredUserRole: args.requiredUserRole,
    likeRequiredUserRole: props.comments?.likeRequiredUserRole || 'member',
    setRefreshComments,
  };

  const getUrl = () => {
    if (props.accessibilityUrl?.includes('[id]')) {
      return (
        props.accessibilityUrl?.split('[id]')[0] +
        resourceId +
        '#doc=' +
        window.location.href.split('/').reverse()[0]
      );
    } else {
      return (
        props.accessibilityUrl +
        '#doc=' +
        window.location.href.split('/').reverse()[0]
      );
    }
  };

  const getDefinitiveUrl = (originalID: string) => {
    if (props.definitiveUrl?.includes('[id]')) {
      return (
        props.definitiveUrl?.split('[id]')[0] +
        originalID +
        '#doc=' +
        window.location.href.split('/').reverse()[0]
      );
    } else {
      return (
        props.definitiveUrl +
        '#doc=' +
        window.location.href.split('/').reverse()[0]
      );
    }
  };

  const modalRef = useRef<HTMLDivElement | null>(null);
  const infoTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const setModalOpen = (state: boolean) => {
    setIsModalOpen(state);
  };

  const trapFocus = (event: KeyboardEvent) => {
    if (!modalRef.current || !isModalOpen) return;

    const focusableElements = modalRef.current.querySelectorAll(
      'a[href], button, textarea, input, select'
    );
    const firstElement = focusableElements[0] as HTMLElement;
    const lastElement = focusableElements[
      focusableElements.length - 1
    ] as HTMLElement;

    if (event.key === 'Tab') {
      if (event.shiftKey) {
        if (document.activeElement === firstElement) {
          lastElement.focus();
          event.preventDefault();
        }
      } else {
        if (document.activeElement === lastElement) {
          firstElement.focus();
          event.preventDefault();
        }
      }
    }
  };

  const mapRef = useRef<any>(null);

  const updateMapBounds = (disableBounds: boolean) => {
    const map = mapRef.current;
    if (!map) return;

    if (disableBounds) {
      map.setMaxBounds([]);
    } else if (bounds) {
      map.setMaxBounds(bounds);
    }
  };

  useEffect(() => {
    updateMapBounds(hasOpenPopup);
  }, [bounds, hasOpenPopup]);

  // Keyboard/single-pointer alternative to dragging + placing a comment (WCAG 2.1.1, 2.5.7)
  const PAN_STEP_PX = 100;
  const panMapBy = (x: number, y: number) => {
    mapRef.current?.panBy([x, y], { animate: true });
  };
  const placeCommentAtCenter = () => {
    const map = mapRef.current;
    if (map) setPopupPosition(map.getCenter());
  };
  const [controlsOpen, setControlsOpen] = useState(false);
  const controlsPanelId = `${instanceId}-map-controls`;
  const controlsToggleRef = useRef<HTMLButtonElement>(null);
  const controlsToggleName =
    !!args.canComment && !isDefinitive
      ? 'Afbeelding verschuiven of reactie plaatsen'
      : 'Afbeelding verschuiven';
  const mapInstructionsId = `${instanceId}-map-instructions`;
  const controlsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!controlsOpen) return;

    const handleDocumentEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setControlsOpen(false);
      if (controlsRef.current?.contains(document.activeElement)) {
        controlsToggleRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleDocumentEscape);
    return () => {
      document.removeEventListener('keydown', handleDocumentEscape);
    };
  }, [controlsOpen]);

  // Focus the comment textarea once the popup opens, so the keyboard flow continues (2.1.1).
  // Logged-out users get a login text with a button instead of a textarea; then
  // there was nothing to focus and focus stayed behind on the map.
  useEffect(() => {
    if (!popupPosition) return;
    const t = setTimeout(() => {
      const inhoud = document.querySelector('.leaflet-popup-content');
      const doel =
        (document.getElementById('commentBox') as HTMLElement | null) ||
        (inhoud?.querySelector(
          'button, a[href], textarea, input, select'
        ) as HTMLElement | null) ||
        (document.querySelector(
          '.leaflet-popup .leaflet-popup-close-button'
        ) as HTMLElement | null);
      doel?.focus();
    }, 50);
    return () => clearTimeout(t);
  }, [popupPosition]);

  // When a marker popup opens, move focus into the popup instead of onto the
  // zoom/info buttons that precede it in the DOM (WCAG 2.4.3 focus order).
  useEffect(() => {
    if (popupPosition || !popupComment) return;
    const t = setTimeout(() => {
      (
        document.querySelector(
          '.leaflet-popup .leaflet-popup-close-button'
        ) as HTMLElement | null
      )?.focus();
    }, 50);
    return () => clearTimeout(t);
  }, [popupComment, popupPosition]);

  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModalOpen(false);
      }
    };

    if (isModalOpen) {
      document.addEventListener('keydown', trapFocus);
      document.addEventListener('keydown', handleEsc);
    } else {
      document.removeEventListener('keydown', trapFocus);
      document.removeEventListener('keydown', handleEsc);
    }

    return () => {
      document.removeEventListener('keydown', trapFocus);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isModalOpen]);

  const modalWasOpenRef = useRef(false);
  useEffect(() => {
    if (isModalOpen && modalRef.current) {
      modalRef.current.focus();
    }
    if (!isModalOpen && modalWasOpenRef.current) {
      infoTriggerRef.current?.focus();
    }
    modalWasOpenRef.current = isModalOpen;
  }, [isModalOpen]);

  useEffect(() => {
    if (openInfoPopupOnInit === 'yes') {
      setIsModalOpen(true);
    }
  }, [openInfoPopupOnInit]);

  const [showButton, setShowButton] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      if (containerRef.current) {
        const containerTop = containerRef.current.offsetTop;
        const currentScroll = window.scrollY;

        if (currentScroll > containerTop) {
          setShowButton(true);
        } else {
          setShowButton(false);
        }
      }
    };

    window.addEventListener('scroll', handleScroll);

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const scrollToTop = () => {
    if (containerRef.current) {
      const container = containerRef.current as HTMLElement;
      const containerRect = container.getBoundingClientRect();
      const scrollPosition = window.pageYOffset + containerRect.top;

      window.scrollTo({
        top: scrollPosition,
        behavior: 'smooth',
      });
    }
  };

  const configVotingEnabled = props?.votes?.isActive || false;
  const votingEnabled = configVotingEnabled && args.canComment;

  // const [goToPage, setGoToPage] = useState<((page:number) => void) | null>(null);

  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    if ('ontouchstart' in window) {
      setIsTouchDevice(true);
    }
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    let mapInteractionInstance: any;

    if (map && L && L.mapInteraction) {
      mapInteractionInstance = L.mapInteraction(map, {
        isTouch: isTouchDevice,
      });
    }

    return () => {
      if (mapInteractionInstance && mapInteractionInstance.destroy) {
        mapInteractionInstance.destroy();
      }
    };
  }, [mapRef.current, isTouchDevice]);

  return !bounds ? null : (
    <div
      className={`documentMap--container ${largeDoc ? '--largeDoc' : ''} ${displayResourceInfo === 'above' ? '--info-above' : ''} ${displayResourceInfo === 'below' ? '--info-below' : ''}`}>
      {displayResourceInfo === 'above' && (
        <div className="resource-info-full">
          <section className="content-intro">
            {displayResourceTitle === 'yes' && resource.title ? (
              <Heading level={hTitle}>{resource.title}</Heading>
            ) : null}
            {displayResourceSummary === 'yes' && resource.summary ? (
              <Paragraph
                className="osc-summary"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(resource.summary),
                }}
              />
            ) : null}
            {displayResourceDescription === 'yes' && resource.description ? (
              <Paragraph
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(resource.description),
                }}
              />
            ) : null}
          </section>
        </div>
      )}
      <div
        className={`map-container ${
          !toggleMarker ? '--hideMarkers' : ''
        } ${displayMapSide}`}>
        {(displayResourceInfo === 'left' ||
          accessibilityUrlVisible ||
          backUrl ||
          (definitiveUrlVisible &&
            originalID !== undefined &&
            isDefinitive)) && (
          <div className="content-container">
            <div className="documentMap--header">
              <div className="url-container">
                <div className="url-list">
                  {accessibilityUrlVisible ? (
                    <Link
                      href={getUrl()}
                      title="Bekijk tekstuele versie"
                      id={randomId}>
                      {props.accessibilityUrlText}
                    </Link>
                  ) : null}
                  {definitiveUrlVisible &&
                  originalID !== undefined &&
                  isDefinitive ? (
                    <Link
                      href={getDefinitiveUrl(originalID)}
                      title="Bekijk originele versie"
                      id={randomId}>
                      {props.definitiveUrlText}
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
            {displayResourceInfo === 'left' && (
              <section className="content-intro">
                {displayResourceTitle === 'yes' && resource.title ? (
                  <Heading level={hTitle}>{resource.title}</Heading>
                ) : null}
                {displayResourceSummary === 'yes' && resource.summary ? (
                  <Paragraph
                    className="osc-summary"
                    dangerouslySetInnerHTML={{
                      __html: sanitizeHtml(resource.summary),
                    }}
                  />
                ) : null}
                {displayResourceDescription === 'yes' &&
                resource.description ? (
                  <Paragraph
                    dangerouslySetInnerHTML={{
                      __html: sanitizeHtml(resource.description),
                    }}
                  />
                ) : null}
              </section>
            )}
          </div>
        )}

        {displayResourceInfo === 'right' && (
          <div className="content-container mobileonly">
            <section className="content-intro">
              {displayResourceTitle === 'yes' && resource.title ? (
                <Heading level={hTitle}>{resource.title}</Heading>
              ) : null}
              {displayResourceSummary === 'yes' && resource.summary ? (
                <Paragraph
                  className="osc-summary"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeHtml(resource.summary),
                  }}
                />
              ) : null}
              {displayResourceDescription === 'yes' && resource.description ? (
                <Paragraph
                  dangerouslySetInnerHTML={{
                    __html: sanitizeHtml(resource.description),
                  }}
                />
              ) : null}
            </section>
          </div>
        )}
        {/* Every pin is focusable; without a skip link you need hundreds of
            tabs to reach the rest of the page (WCAG 2.4.1) */}
        <button
          type="button"
          className="osc-map-skip-link"
          onClick={() => focusFirstTabbableAfter(skipTargetRef.current)}>
          Sla afbeelding over
        </button>
        <div className="document-container">
          <p id={mapInstructionsId} className="sr-only">
            Verschuif de afbeelding met de pijltjestoetsen wanneer de afbeelding
            focus heeft. Gebruik de knop {controlsToggleName} om de afbeelding
            met losse knoppen te bedienen.
          </p>
          <MapContainer
            ref={mapRef}
            center={[0, 0]}
            crs={CRS.Simple}
            maxZoom={maxZoom}
            minZoom={minZoom}
            zoom={zoom}
            zoomSnap={0}
            maxBounds={
              popupPosition || (isPopupMarkerBehavior && selectedComment)
                ? undefined
                : (bounds as LatLngBoundsLiteral)
            }>
            <MapEvents />
            <MapAccessibleName
              label="Interactieve afbeelding"
              describedBy={mapInstructionsId}
            />
            {filteredComments &&
              filteredComments
                .filter((comment: any) => !!comment.location)
                .map((comment: any) => {
                  const firstTag = comment.tags
                    ? comment.tags
                        .filter(
                          (tag: { seqnr: number }) =>
                            tag.seqnr !== undefined && tag.seqnr !== null
                        )
                        .sort(
                          (a: { seqnr: number }, b: { seqnr: number }) =>
                            a.seqnr - b.seqnr
                        )[0] || comment.tags[0]
                    : false;

                  const documentMapIconColor =
                    firstTag && firstTag.documentMapIconColor
                      ? firstTag.documentMapIconColor
                      : '#555588';

                  return (
                    <MarkerWithId
                      key={comment?.id}
                      id={`marker-${comment?.id}`}
                      index={comment?.id}
                      position={comment.location}
                      color={documentMapIconColor}
                      label={
                        comment?.description
                          ? `Reactie: ${comment.description.substring(0, 80)}`
                          : `Reactie ${comment?.id}`
                      }
                    />
                  );
                })}
            <ImageOverlay
              url={resource.images ? resource.images[0].url : ''}
              bounds={bounds as LatLngBoundsLiteral}
              aria-describedby={randomId}
            />
            {popupPosition && !isDefinitive && args.canComment && (
              <Popup
                position={popupPosition}
                eventHandlers={{
                  popupclose: () => setPopupPosition(null),
                }}>
                {!hasRole(currentUser, args.requiredUserRole) &&
                !canCommentWithoutLogin(args.requiredUserRole) ? (
                  <>
                    <Paragraph>{popupNotLoggedInText}</Paragraph>
                    <Spacer size={1} />
                    <Button
                      appearance="primary-action-button"
                      onClick={() => {
                        if (props.login?.url) {
                          document.location.href = props.login?.url;
                        }
                      }}
                      type="button">
                      {popupNotLoggedInButton}
                    </Button>
                  </>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                    }}>
                    <div>
                      <FormLabel htmlFor="commentBox">
                        {addCommentText}
                      </FormLabel>
                      {helpText && (
                        <Paragraph className="--error">{helpText}</Paragraph>
                      )}

                      <Textarea
                        id="commentBox"
                        name="comment"
                        onChange={handleCommentChange}
                        rows={3}
                        value={commentValue}
                      />
                    </div>

                    {extraFieldsTagGroups &&
                      Array.isArray(extraFieldsTagGroups) &&
                      extraFieldsTagGroups.length > 0 &&
                      extraFieldsTagGroups.map(
                        (
                          group: {
                            type: string;
                            label?: string;
                            multiple: boolean;
                          },
                          index
                        ) => {
                          return (
                            <div key={group.type}>
                              <FormLabel
                                {...(group && group.multiple
                                  ? { id: group.type }
                                  : { htmlFor: group.type })}>
                                {group.label}
                              </FormLabel>

                              {group && group.multiple ? (
                                <MultiSelect
                                  id={group.type}
                                  legend={group.label || ''}
                                  label={'Selecteer een optie'}
                                  onItemSelected={(optionValue: string) => {
                                    const value = parseInt(optionValue, 10);
                                    updateTagListMultiple(value);
                                  }}
                                  options={allTags
                                    ?.filter(
                                      (tag: { type: string }) =>
                                        tag.type === group.type
                                    )
                                    .map(
                                      (tag: { id: number; name: string }) => ({
                                        value: tag.id,
                                        label: tag.name,
                                        checked: selectedOptions.includes(
                                          tag.id
                                        ),
                                      })
                                    )}
                                />
                              ) : (
                                <SelectField
                                  choices={allTags
                                    ?.filter(
                                      (tag: { type: string }) =>
                                        tag.type === group.type
                                    )
                                    .map(
                                      (tag: {
                                        id: string | number;
                                        name: string;
                                      }) => ({
                                        value: tag.id,
                                        label: tag.name,
                                      })
                                    )}
                                  fieldKey={`tag[${group.type}]`}
                                  onChange={(e: {
                                    name: string;
                                    value: FormValue;
                                  }) => {
                                    let selectedTag = e.value as string;

                                    updateTagListMultiple(
                                      parseInt(selectedTag, 10)
                                    );
                                  }}
                                />
                              )}
                            </div>
                          );
                        }
                      )}
                    <Button
                      appearance="primary-action-button"
                      type="button"
                      onClick={(e) => addComment(e, popupPosition)}>
                      {submitCommentText}
                    </Button>
                  </form>
                )}
              </Popup>
            )}
            {isPopupMarkerBehavior &&
              popupComment?.location &&
              !popupPosition && (
                <Popup
                  className="document-map-comment-popup"
                  position={popupComment.location}
                  eventHandlers={{
                    popupclose: () => {
                      setSelectedMarkerIndex(-1);
                      setSelectedCommentIndex(-1);
                    },
                  }}>
                  <CommentWidgetContext.Provider
                    value={popupCommentWidgetContextValue}>
                    <CommentComponent
                      comment={popupComment}
                      disableReplyFeatures
                      disableLocationLink
                      keepMenuIconStatic
                      adminLabel={props.comments?.adminLabel || 'admin'}
                      editorLabel={props.comments?.editorLabel}
                      setRefreshComments={() =>
                        setRefreshComments((prev) => prev + 1)
                      }
                      submitComment={() =>
                        setRefreshComments((prev) => prev + 1)
                      }
                      variant={props.commentsWidget?.variant || 'medium'}
                    />
                  </CommentWidgetContext.Provider>
                </Popup>
              )}
          </MapContainer>

          {/* Crosshair shows where "Reactie plaatsen" will land (2.1.1) */}
          {controlsOpen &&
            !popupPosition &&
            !!args.canComment &&
            !isDefinitive && (
              <div className="osc-map-crosshair" aria-hidden="true">
                <span />
              </div>
            )}

          {/* Single-pointer/keyboard pan buttons (2.5.7) + place-comment button (2.1.1) */}
          <div
            className="osc-map-controls"
            role="group"
            aria-label="Kaartbediening"
            ref={controlsRef}>
            <button
              type="button"
              ref={controlsToggleRef}
              className="osc-map-controls-toggle"
              aria-expanded={controlsOpen}
              aria-controls={controlsPanelId}
              aria-label={controlsToggleName}
              onClick={() => setControlsOpen((open) => !open)}>
              <i
                className={
                  controlsOpen ? 'ri-close-line' : 'ri-drag-move-2-line'
                }
                aria-hidden="true"></i>
            </button>
            {controlsOpen && (
              <div id={controlsPanelId} className="osc-map-controls-panel">
                <div className="osc-map-compass">
                  <button
                    type="button"
                    className="osc-map-pan osc-map-pan--up"
                    aria-label="Kaart naar boven verplaatsen"
                    onClick={() => panMapBy(0, -PAN_STEP_PX)}>
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    className="osc-map-pan osc-map-pan--left"
                    aria-label="Kaart naar links verplaatsen"
                    onClick={() => panMapBy(-PAN_STEP_PX, 0)}>
                    <span aria-hidden="true">←</span>
                  </button>
                  <button
                    type="button"
                    className="osc-map-pan osc-map-pan--right"
                    aria-label="Kaart naar rechts verplaatsen"
                    onClick={() => panMapBy(PAN_STEP_PX, 0)}>
                    <span aria-hidden="true">→</span>
                  </button>
                  <button
                    type="button"
                    className="osc-map-pan osc-map-pan--down"
                    aria-label="Kaart naar onderen verplaatsen"
                    onClick={() => panMapBy(0, PAN_STEP_PX)}>
                    <span aria-hidden="true">↓</span>
                  </button>
                </div>
                {!popupPosition && !!args.canComment && !isDefinitive && (
                  <button
                    type="button"
                    className="osc-map-place-comment"
                    onClick={placeCommentAtCenter}>
                    Reactie plaatsen
                    <span className="sr-only">
                      {' '}
                      op het midden van de afbeelding
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {!!args.canComment && (
            <>
              <Button
                ref={infoTriggerRef}
                className={`info-trigger ${
                  infoPopupButtonText ? 'button-has-text' : ''
                }`}
                appearance="primary-action-button"
                aria-expanded={isModalOpen}
                aria-controls={`${instanceId}-info-panel`}
                onClick={() => setModalOpen(true)}>
                <i className="ri-information-line"></i>
                {infoPopupButtonText && (
                  <span className="trigger-text">{infoPopupButtonText}</span>
                )}
                <span className="sr-only">
                  {infoPopupButtonText || 'Hoe werkt het?'}
                </span>
              </Button>

              <div
                className="modal-overlay"
                aria-hidden={isModalOpen ? 'false' : 'true'}>
                <div
                  id={`${instanceId}-info-panel`}
                  ref={modalRef}
                  className="modal"
                  role="dialog"
                  aria-labelledby={`${instanceId}-modal-title`}
                  aria-modal="true"
                  tabIndex={-1}>
                  <Button
                    appearance="subtle-button"
                    aria-label="Info venster sluiten"
                    onClick={() => setModalOpen(false)}>
                    <i className="ri-close-fill"></i>
                    <span>Info venster sluiten</span>
                  </Button>
                  <Heading level={3} id={`${instanceId}-modal-title`}>
                    Hoe werkt het?
                  </Heading>
                  <Spacer size={1} />
                  <Paragraph>{infoPopupContent}</Paragraph>
                </div>
              </div>
            </>
          )}
        </div>
        <div
          ref={skipTargetRef}
          tabIndex={-1}
          className="osc-map-skip-target"
        />
      </div>
      <div className="content document-map-info-container" ref={contentRef}>
        {!isDefinitive && (
          <>
            {!hideToggleMarkers && (
              <div className="toggleMarkers">
                <Checkbox
                  id={`${instanceId}-toggleMarkers`}
                  defaultChecked
                  onChange={() => setToggleMarker(!toggleMarker)}
                />
                <FormLabel htmlFor={`${instanceId}-toggleMarkers`}>
                  {' '}
                  <Paragraph>{addMarkerText}</Paragraph>{' '}
                </FormLabel>
              </div>
            )}
            {displayLikes && (
              <>
                <Likes
                  {...props}
                  resourceId={resourceId || ''}
                  titleHeadingLevel={hSection}
                  title={props.likeWidget?.title}
                  yesLabel={props.likeWidget?.yesLabel}
                  noLabel={props.likeWidget?.noLabel}
                  hideCounters={props.likeWidget?.hideCounters}
                  variant={props.likeWidget?.variant}
                  showProgressBar={props.likeWidget?.showProgressBar}
                  progressBarDescription={
                    props.likeWidget?.progressBarDescription
                  }
                  displayDislike={props.likeWidget?.displayDislike}
                  disabled={!votingEnabled}
                />
                <Spacer size={1} />
              </>
            )}
            {backUrl !== undefined && (
              <div className="osc back-url-container">
                <div className="banner">
                  <Spacer size={2} />
                  <Heading6>{props.backUrlContent}</Heading6>
                  <Spacer size={1} />
                  <a
                    href={backUrl}
                    className="utrecht-button-link utrecht-button-link--html-a utrecht-button-link--primary-action"
                    title="Terug naar overzicht"
                    id={randomId}>
                    {props.backUrlText}
                  </a>
                  <Spacer size={2} />
                </div>
                <Spacer size={2} />
              </div>
            )}
          </>
        )}

        {displayResourceInfo === 'right' && (
          <section className="content-intro desktoponly">
            {displayResourceTitle === 'yes' && resource.title ? (
              <>
                <Heading level={hTitle} appearance="utrecht-heading-2">
                  {resource.title}
                </Heading>
                <Spacer size={1} />
              </>
            ) : null}
            {displayResourceSummary === 'yes' && resource.summary ? (
              <Paragraph
                className="osc-summary"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(resource.summary),
                }}
              />
            ) : null}
            {displayResourceDescription === 'yes' && resource.description ? (
              <Paragraph
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(resource.description),
                }}
              />
            ) : null}
          </section>
        )}

        {!hideFilters &&
        tagGroups &&
        Array.isArray(tagGroups) &&
        tagGroups.length > 0 &&
        datastore ? (
          <Filters
            className="osc-flex-columned"
            dataStore={datastore}
            defaultSorting={defaultSorting || 'createdAt_asc'}
            displaySearch={displaySearchBar || false}
            displaySorting={(sorting || []).length > 0}
            displayTagFilters={true}
            searchPlaceholder="Zoeken"
            applyText="Toepassen"
            resetText="Reset"
            onUpdateFilter={(f) => {
              if (f.tags.length === 0) {
                setSelectedTags([]);
              } else {
                setSelectedTags(f.tags);
              }
              if (
                [
                  'createdAt_desc',
                  'createdAt_asc',
                  'title_asc',
                  'title_desc',
                  'votes_desc',
                  'votes_asc',
                ].includes(f.sort)
              ) {
                setSort(f.sort);
              }
              setSearch(f?.search?.text || '');
            }}
            resources={[]}
            sorting={sorting || []}
            tagGroups={tagGroups}
            tagsLimitation={filteredTagIdsArray}
            preFilterTags={prefilterTagObj}
          />
        ) : null}

        {!isDefinitive && shouldShowCommentsList && (
          <div ref={containerRef}>
            <Comments
              {...props}
              key={`refresh-${refreshComments}`}
              confirmation={props.commentsWidget?.confirmation || false}
              confirmationReplies={
                props.commentsWidget?.confirmationReplies || false
              }
              overwriteEmailAddress={
                props.commentsWidget?.overwriteEmailAddress || ''
              }
              onlyIncludeTags={
                selectedTagsString || filteredTagsIdsString || ''
              }
              resourceId={resourceId || ''}
              selectedComment={selectedCommentIndex}
              setRefreshComments={setRefreshComments}
              showForm={false}
              emptyListText={emptyListText}
              loginText={loginText}
              closedText={closedText}
              itemsPerPage={itemsPerPage}
              displayPagination={displayPagination}
              overridePage={overridePage}
              onOverridePageConsumed={() => setoverridePage(undefined)}
              overrideSort={sort}
              searchTerm={search}
            />
          </div>
        )}
      </div>

      {displayResourceInfo === 'below' && (
        <div className="resource-info-full">
          <section className="content-intro">
            {displayResourceTitle === 'yes' && resource.title ? (
              <Heading level={hTitle}>{resource.title}</Heading>
            ) : null}
            {displayResourceSummary === 'yes' && resource.summary ? (
              <Paragraph
                className="osc-summary"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(resource.summary),
                }}
              />
            ) : null}
            {displayResourceDescription === 'yes' && resource.description ? (
              <Paragraph
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(resource.description),
                }}
              />
            ) : null}
          </section>
        </div>
      )}

      <button
        className={`back-to-top ${showButton ? 'show' : ''}`}
        onClick={scrollToTop}
        aria-label="Terug naar boven">
        <i className="ri-arrow-up-line" aria-hidden="true"></i>
      </button>

      <NotificationProvider />
    </div>
  );
}

DocumentMap.loadWidget = loadWidget;

export { DocumentMap };
