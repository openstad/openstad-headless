//@ts-ignore D.type def missing, will disappear when datastore is ts
import DataStore from '@openstad-headless/data-store/src';
//@ts-ignore
import { resolveRandomSortSeed } from '@openstad-headless/data-store/src/api/resources';
import { ResourceOverviewMap } from '@openstad-headless/leaflet-map/src/resource-overview-map';
import {
  ResourceOverviewMapWidgetProps,
  dataLayerArray,
} from '@openstad-headless/leaflet-map/src/types/resource-overview-map-widget-props';
import { canLikeResource, hasRole } from '@openstad-headless/lib';
import { loadWidget } from '@openstad-headless/lib/load-widget';
import { LikeWidgetProps, Likes } from '@openstad-headless/likes/src/likes';
import { renderRawTemplate } from '@openstad-headless/raw-resource/includes/template-render';
import { BaseProps, ProjectSettingProps } from '@openstad-headless/types';
import {
  Carousel,
  Icon,
  Paginator,
  Pill,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  headingLevels,
} from '@openstad-headless/ui/src';
import { Spacer } from '@openstad-headless/ui/src';
import { Avatar, Image } from '@openstad-headless/ui/src';
import { Dialog } from '@openstad-headless/ui/src';
import {
  Filters,
  PostcodeAutoFillLocation,
} from '@openstad-headless/ui/src/stem-begroot-and-resource-overview/filter';
import { StreetOption } from '@openstad-headless/ui/src/stem-begroot-and-resource-overview/filter/street-filter';
import '@utrecht/component-library-css';
import {
  Button,
  Heading,
  Heading4,
  Paragraph,
} from '@utrecht/component-library-react';
import '@utrecht/design-tokens/dist/root.css';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { elipsizeHTML } from '../../lib/ui-helpers';
import { GridderResourceDetail } from './gridder-resource-detail';
import { findResourceIndex } from './lib/find-resource-index';
import { buildResourceDetailUrl } from './lib/resource-detail-url';
import { tagIcon } from './lib/tag-icon';
import { MapPreviewCard } from './parts/map-preview-card';
import './resource-overview.css';

export type MapPreviewConfig = {
  selectedResourceId?: number | string;
  onSelect: (resource: any) => void;
  renderCard: () => React.ReactNode;
};

export type ResourceOverviewWidgetProps = BaseProps &
  ProjectSettingProps & {
    projectId?: string;
  } & {
    resourceOverviewMapWidget?: Omit<
      ResourceOverviewMapWidgetProps,
      keyof BaseProps | keyof ProjectSettingProps | 'projectId'
    > &
      dataLayerArray;
    renderHeader?: (
      widgetProps: ResourceOverviewWidgetProps,
      resources?: any,
      title?: string,
      displayHeader?: boolean,
      displayMap?: boolean,
      selectedProjects?: any[],
      location?: PostcodeAutoFillLocation,
      headingLevel?: string,
      displayAsTabs?: boolean
    ) => React.JSX.Element;
    renderItem?: (
      resource: any,
      props: ResourceOverviewWidgetProps,
      onItemClick?: () => void,
      refreshLikes?: () => void
    ) => React.JSX.Element;
    resourceType?: 'resource';
    displayPagination?: boolean;
    displayType?: 'cardrow' | 'cardgrid' | 'raw';
    allowFiltering?: boolean;
    displayTitle?: boolean;
    headingLevel?: string;
    displayStatusLabel?: boolean;
    titleMaxLength?: number;
    displayRanking?: boolean;
    displayLabel?: boolean;
    displaySummary?: boolean;
    summaryMaxLength?: number;
    displayDescription?: boolean;
    descriptionMaxLength?: number;
    displayArguments?: boolean;
    displayVote?: boolean;
    displayShareButtons?: boolean;
    displayEditLink?: boolean;
    displayCaption?: boolean;
    summaryCharLength?: number;
    displaySorting?: boolean;
    autoApply?: boolean;
    defaultSorting?: string;
    displaySearch?: boolean;
    displaySearchText?: boolean;
    textActiveSearch?: string;
    searchLabel?: string;
    displaySearchHint?: boolean;
    searchHint?: string;
    displaySearchPlaceholder?: boolean;
    searchPlaceholder?: string;
    itemLink?: string;
    sorting: Array<{ value: string; label: string }>;
    displayTagFilters?: boolean;
    tagGroups?: Array<{
      type: string;
      label?: string;
      multiple: boolean;
      projectId?: any;
      inlineOptions?: boolean;
    }>;
    displayBanner?: boolean;
    displayMap?: boolean;
    displayAsTabs?: boolean;
    listTabTitle?: string;
    mapTabTitle?: string;
    itemsPerPage?: number;
    textResults?: string;
    onlyIncludeTagIds?: string;
    onlyIncludeStatusIds?: string;
    rawInput?: string;
    bannerText?: string;
    displayDocuments?: boolean;
    showActiveTags?: boolean;
    documentsTitle?: string;
    documentsDesc?: string;
    displayVariant?: string;
    resetText?: string;
    applyText?: string;
    onFilteredResourcesChange?: (filteredResources: any[]) => void;
    onLocationChange?: (location: PostcodeAutoFillLocation) => void;
    onMarkerResourceClick?: (resource: any, index: number) => void;
    mapPreview?: MapPreviewConfig;
    onResourceClickHandlerRegister?: (
      handler: (resource: any, index?: number) => void
    ) => void;
    displayLikeButton?: boolean;
    displayDislike?: boolean;
    clickableImage?: boolean;
    displayBudget?: boolean;
    displayTags?: boolean;
    displayTagIcon?: boolean;
    displayImage?: boolean;
    displayOverviewTagGroups?: boolean;
    overviewTagGroups?: string[];
    dialogTagGroups?: string[];
    selectedProjects?: {
      id: string;
      name: string;
      detailPageLink?: string;
      label?: string;
      tags?: string;
      createdAt?: string;
      overviewTitle?: string;
      overviewSummary?: string;
      overviewDescription?: string;
      overviewImage?: string;
      overviewUrl?: string;
      overviewMarkerIcon?: string;
      overviewSortDate?: string;
      projectLat?: string;
      projectLng?: string;
      includeProjectsInOverview?: boolean;
      excludeResourcesInOverview?: boolean;
    }[];
    multiProjectResources?: any[];
    includeOrExcludeTagIds?: string;
    includeOrExcludeStatusIds?: string;
    includeProjectsInOverview?: boolean;
    displayLocationFilter?: boolean;
    locationLabel?: string;
    displayLocationHint?: boolean;
    locationHint?: string;
    locationPlaceholder?: string;
    displayStreetFilter?: boolean;
    streetFilterLabel?: string;
    displayStreetFilterHint?: boolean;
    streetFilterHint?: string;
    streetFilterPlaceholder?: string;
    excludeResourcesInOverview?: boolean;
    filterBehavior?: string;
    filterBehaviorInclude?: string;
    onlyShowTheseTagIds?: string;
    displayCollapsibleFilter?: boolean;
    closeFiltersOnAutoApply?: boolean;
    displayUser?: boolean;
    displayCreatedAt?: boolean;
    allowLikingInOverview?: boolean;
    likeWidget?: Omit<
      LikeWidgetProps,
      keyof BaseProps | keyof ProjectSettingProps | 'resourceId'
    >;
    datastore?: any;
  };

//Temp: Header can only be made when the map works so for now a banner
// If you dont want a banner pas <></> into the renderHeader prop
const defaultHeaderRenderer = (
  widgetProps: ResourceOverviewWidgetProps,
  resources?: any,
  title?: string,
  displayHeader?: boolean,
  displayMap?: boolean,
  selectedProjects?: any[],
  location?: PostcodeAutoFillLocation,
  headingLevel?: string
) => {
  const mapPreview = widgetProps.mapPreview;
  const mapElement = displayMap ? (
    <ResourceOverviewMap
      {...widgetProps}
      {...widgetProps.resourceOverviewMapWidget}
      givenResources={resources}
      noFetch={true}
      selectedProjects={selectedProjects}
      locationProx={location}
      selectedResourceId={mapPreview?.selectedResourceId}
      onMarkerClick={
        widgetProps.displayType === 'cardgrid'
          ? (resource, index) => {
              widgetProps.onMarkerResourceClick?.(resource, index);
            }
          : mapPreview
            ? (resource) => mapPreview.onSelect(resource)
            : undefined
      }
    />
  ) : null;

  return (
    <>
      {mapElement && mapPreview ? (
        <div className="osc-map-preview-wrapper">
          {mapElement}
          {mapPreview.renderCard()}
        </div>
      ) : (
        mapElement
      )}
      {displayHeader && (
        <section className="osc-resource-overview-title-container">
          <Heading
            level={headingLevels(headingLevel)[0]}
            appearance="utrecht-heading-4">
            {title}
          </Heading>
        </section>
      )}
    </>
  );
};

const defaultItemRenderer = (
  resource: any,
  props: ResourceOverviewWidgetProps,
  onItemClick?: () => void,
  refreshLikes?: () => void
) => {
  const canLike = canLikeResource(resource);
  const allowLikingInOverview = !!props.allowLikingInOverview;

  if (props.displayType === 'raw') {
    if (!props.rawInput) {
      return <Paragraph>Template is nog niet ingesteld</Paragraph>;
    }

    try {
      let render = renderRawTemplate(props, resource, '', false);
      render = render.replace(/&amp;amp;/g, '&');

      return (
        // Raw templates are admin-authored widget config (trusted, may contain
        // iframes/scripts on purpose). Untrusted variable values are sanitized
        // inside renderRawTemplate.
        // eslint-disable-next-line react/no-danger
        <div dangerouslySetInnerHTML={{ __html: render }}></div>
      );
    } catch (e) {
      console.error('De template kon niet worden geparsed: ', e);
    }

    return <Paragraph>Er is een fout in de template</Paragraph>;
  }

  let defaultImage = '';

  interface Tag {
    name: string;
    defaultResourceImage?: string;
  }

  if (Array.isArray(resource?.tags)) {
    const sortedTags = resource.tags.sort((a: Tag, b: Tag) =>
      a.name.localeCompare(b.name)
    );

    const tagWithImage = sortedTags.find(
      (tag: Tag) => tag.defaultResourceImage
    );
    defaultImage = tagWithImage?.defaultResourceImage || '';
  }

  const getUrl = () =>
    buildResourceDetailUrl(
      props?.itemLink,
      resource,
      props.selectedProjects,
      document.location
    );

  const displayImage = props.displayImage !== false;
  const resourceImages =
    Array.isArray(resource.images) && resource.images.length > 0
      ? resource.images
      : [{ url: defaultImage }];
  const hasImages =
    Array.isArray(resourceImages) &&
    resourceImages.length > 0 &&
    resourceImages[0].url !== ''
      ? ''
      : 'resource-has-no-images';

  let resourceFilteredStatuses = Array.isArray(resource?.statuses)
    ? resource.statuses.sort((a: { seqnr?: number }, b: { seqnr?: number }) => {
        if (a.seqnr === undefined || a.seqnr === null) return 1;
        if (b.seqnr === undefined || b.seqnr === null) return -1;
        return a.seqnr - b.seqnr;
      })
    : [];

  const firstStatus =
    resourceFilteredStatuses && resourceFilteredStatuses.length > 0
      ? resourceFilteredStatuses[0]
      : null;

  const colorClass =
    firstStatus && firstStatus.color ? `color-${firstStatus.color}` : '';
  const backgroundColorClass =
    firstStatus && firstStatus.backgroundColor
      ? `bgColor-${firstStatus.backgroundColor}`
      : '';

  const statusClasses = `${colorClass} ${backgroundColorClass}`.trim();

  const multiProjectLabel =
    props.selectedProjects && props.selectedProjects.length > 1
      ? props.selectedProjects.find(
          (project) => project.id === resource.projectId
        )?.label
      : '';

  const isProjectCard = !resource?.id ? 'project-card' : '';

  const overviewTagGroups = props.overviewTagGroups || [];
  const displayOverviewTagGroups = props.displayOverviewTagGroups || [];

  let resourceFilteredTags =
    overviewTagGroups &&
    Array.isArray(overviewTagGroups) &&
    Array.isArray(resource?.tags)
      ? resource?.tags.filter((tag: { type: string }) =>
          overviewTagGroups.includes(tag.type)
        )
      : Array.isArray(resource?.tags)
        ? resource.tags
        : [];

  resourceFilteredTags = resourceFilteredTags.length
    ? resourceFilteredTags.sort(
        (a: { seqnr?: number }, b: { seqnr?: number }) => {
          if (a.seqnr === undefined || a.seqnr === null) return 1;
          if (b.seqnr === undefined || b.seqnr === null) return -1;
          return a.seqnr - b.seqnr;
        }
      )
    : [];

  const firstTag =
    resourceFilteredTags && resourceFilteredTags.length > 0
      ? resourceFilteredTags[0]
      : null;
  const TagIconImage = tagIcon(firstTag);
  const selectedOpinion = resource?.userVote?.opinion;
  const showVoteCount = !!props.displayVote && !!props.votes?.isViewable;

  const TileFooter = ({
    doVote,
    resource: likeResource,
  }: {
    doVote?: (value: string) => any;
    resource?: any;
  }) => {
    const displayResource = likeResource || resource;
    const opinion = displayResource?.userVote?.opinion;
    const showVoteIcons = !!doVote || !!props.displayVote;

    const vote = async (sentiment: string) => {
      if (doVote) {
        await doVote(sentiment);
        refreshLikes && (await refreshLikes());
      }
    };

    return (
      <div
        className={`osc-resource-overview-content-item-footer ${
          doVote ? 'liking-allowed' : ''
        }`}>
        {props.likeWidget?.variant != 'micro-score' && showVoteIcons && (
          <>
            <Icon
              icon="ri-thumb-up-line"
              variant="big"
              text={showVoteCount ? displayResource.yes : undefined}
              description="Stemmen voor"
              onClick={() => vote('yes')}
              className={opinion === 'yes' ? 'selected' : ''}
            />

            {props.likeWidget?.displayDislike && (
              <Icon
                icon="ri-thumb-down-line"
                variant="big"
                text={showVoteCount ? displayResource.no : undefined}
                description="Stemmen tegen"
                onClick={() => vote('no')}
                className={opinion === 'no' ? 'selected' : ''}
              />
            )}
          </>
        )}

        {props.likeWidget?.variant == 'micro-score' && showVoteIcons && (
          <div className="micro-score-container">
            <Icon
              icon={`${
                opinion === 'yes' ? 'ri-triangle-fill' : 'ri-triangle-line'
              } micro-score-triangle`}
              variant="big"
              description="Stemmen voor"
              onClick={() => vote('yes')}
              className={`micro-score-vote micro-score-vote--yes ${
                opinion === 'yes' ? 'selected' : ''
              }`}
            />
            {showVoteCount && (
              <Paragraph className="votes-score">
                {displayResource.netVotes}
              </Paragraph>
            )}
            {props.likeWidget?.displayDislike && (
              <Icon
                icon={`${
                  opinion === 'no' ? 'ri-triangle-fill' : 'ri-triangle-line'
                } micro-score-triangle micro-score-triangle-down`}
                variant="big"
                description="Stemmen tegen"
                onClick={() => vote('no')}
                className={`micro-score-vote micro-score-vote--no ${
                  opinion === 'no' ? 'selected' : ''
                }`}
              />
            )}
          </div>
        )}

        {props.displayArguments ? (
          <Icon
            icon="ri-message-line"
            variant="big"
            text={displayResource.commentCount}
            description="Aantal reacties"
          />
        ) : null}
      </div>
    );
  };

  return (
    <>
      {props.displayType === 'cardrow' ? (
        <div
          className={`resource-card--link ${hasImages} ${isProjectCard}`}
          data-projectid={resource.projectId || ''}>
          <div>
            <Spacer size={1} />
            {props.displayTitle ? (
              <Heading
                level={headingLevels(props.headingLevel)[1]}
                appearance="utrecht-heading-4">
                <a
                  href={getUrl()}
                  className="resource-card--link_trigger"
                  dangerouslySetInnerHTML={{
                    __html: elipsizeHTML(
                      resource.title,
                      props.titleMaxLength || 20
                    ),
                  }}
                />
              </Heading>
            ) : null}

            {displayOverviewTagGroups && resourceFilteredTags.length > 0 && (
              <>
                <Spacer size={0.5} />
                {/* ponytail: zonder rol/naam leest AT de tags als losse woorden
                    zonder context (WCAG 1.3.1) */}
                <div className="pill-grid" role="list" aria-label="Categorieën">
                  {(
                    resourceFilteredTags as Array<{
                      type: string;
                      name: string;
                    }>
                  )
                    ?.filter((t) => t.type !== 'status')
                    ?.map((t) => (
                      <Pill
                        key={`${t.type}-${t.name}`}
                        role="listitem"
                        text={t.name}
                      />
                    ))}
                </div>
              </>
            )}

            {props.displaySummary ? (
              <Paragraph
                dangerouslySetInnerHTML={{
                  __html: elipsizeHTML(
                    resource.summary,
                    props.summaryMaxLength || 20
                  ),
                }}
              />
            ) : null}

            {props.displayDescription ? (
              <Paragraph
                className="osc-resource-overview-content-item-description"
                dangerouslySetInnerHTML={{
                  __html: elipsizeHTML(
                    resource.description,
                    props.descriptionMaxLength || 30
                  ),
                }}
              />
            ) : null}
          </div>

          <div className="osc-resource-overview-content-date-user">
            <Paragraph className="data-user-container">
              {props.displayUser && resource.user && (
                <span className="created-by">
                  <Avatar
                    src={resource.user.avatar}
                    size={24}
                    className="osc-avatar--inline"
                  />
                  {resource.user.displayName}
                </span>
              )}

              {props.displayCreatedAt && props.displayUser && (
                <span className="join-text">
                  {props.displayCreatedAt && ` op `}
                </span>
              )}

              {props.displayCreatedAt && resource.createdAt && (
                <span className="created-at">
                  {new Date(resource.createdAt).toLocaleDateString('nl-NL', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </span>
              )}
            </Paragraph>
          </div>

          {allowLikingInOverview ? (
            <Likes
              {...props.likeWidget}
              resourceId={resource.id}
              projectId={props.projectId}
              {...props}
              datastore={(props as any).datastore}
              initialResource={resource}
              disabled={!canLike}
              refreshResourceLikes={refreshLikes}>
              {(doVote, likeResource) => (
                <TileFooter doVote={doVote} resource={likeResource} />
              )}
            </Likes>
          ) : (
            <TileFooter />
          )}

          {displayImage && (
            <Carousel
              items={resourceImages}
              buttonText={{
                next: 'Volgende afbeelding',
                previous: 'Vorige afbeelding',
              }}
              className="osc-carousel-container"
              itemRenderer={(i) => (
                <Image
                  src={i.url}
                  imageFooter={
                    props.displayStatusLabel && (
                      <div className={`${hasImages} ${statusClasses}`}>
                        <Paragraph className="osc-resource-overview-content-item-status">
                          {!!multiProjectLabel ? (
                            <span className="status-label">
                              {multiProjectLabel}
                            </span>
                          ) : (
                            resourceFilteredStatuses?.map((statusTag: any) => (
                              <span
                                className="status-label"
                                key={statusTag.label}>
                                {statusTag.label}
                              </span>
                            ))
                          )}
                        </Paragraph>
                      </div>
                    )
                  }
                />
              )}
            />
          )}

          {props.displayTagIcon && firstTag && TagIconImage && (
            <div className="resource-card--link_tagicon">
              <Image
                src={TagIconImage}
                alt={
                  firstTag.name ? `Icoon voor ${firstTag.name}` : 'Tag icoon'
                }
              />
            </div>
          )}
        </div>
      ) : (
        <div
          className={`resource-card--link ${hasImages} ${isProjectCard}`}
          data-projectid={resource.projectId || ''}>
          <div>
            <Spacer size={1} />
            {props.displayTitle ? (
              <Heading
                level={headingLevels(props.headingLevel)[1]}
                appearance="utrecht-heading-4">
                <button
                  className="resource-card--link_trigger"
                  onClick={() => onItemClick && onItemClick()}
                  dangerouslySetInnerHTML={{
                    __html: elipsizeHTML(
                      resource.title,
                      props.titleMaxLength || 20
                    ),
                  }}></button>
              </Heading>
            ) : null}

            {displayOverviewTagGroups && resourceFilteredTags.length > 0 && (
              <>
                <Spacer size={0.5} />
                {/* ponytail: zonder rol/naam leest AT de tags als losse woorden
                    zonder context (WCAG 1.3.1) */}
                <div className="pill-grid" role="list" aria-label="Categorieën">
                  {(
                    resourceFilteredTags as Array<{
                      type: string;
                      name: string;
                    }>
                  )
                    ?.filter((t) => t.type !== 'status')
                    ?.map((t) => (
                      <Pill
                        key={`${t.type}-${t.name}`}
                        role="listitem"
                        text={t.name}
                      />
                    ))}
                </div>
              </>
            )}

            {props.displaySummary ? (
              <Paragraph
                dangerouslySetInnerHTML={{
                  __html: elipsizeHTML(
                    resource.summary,
                    props.summaryMaxLength || 20
                  ),
                }}
              />
            ) : null}

            {props.displayDescription ? (
              <Paragraph
                className="osc-resource-overview-content-item-description"
                dangerouslySetInnerHTML={{
                  __html: elipsizeHTML(
                    resource.description,
                    props.descriptionMaxLength || 30
                  ),
                }}
              />
            ) : null}
          </div>

          <div className="osc-resource-overview-content-item-footer">
            {props.likeWidget?.variant != 'micro-score' &&
              props.displayVote && (
                <>
                  <Icon
                    icon="ri-thumb-up-line"
                    variant="big"
                    text={showVoteCount ? resource.yes : undefined}
                    description="Stemmen voor"
                    className={selectedOpinion === 'yes' ? 'selected' : ''}
                  />
                  {props.likeWidget?.displayDislike && (
                    <Icon
                      icon="ri-thumb-down-line"
                      variant="big"
                      text={showVoteCount ? resource.no : undefined}
                      description="Stemmen tegen"
                      className={selectedOpinion === 'no' ? 'selected' : ''}
                    />
                  )}
                </>
              )}

            {props.likeWidget?.variant == 'micro-score' &&
              props.displayVote && (
                <>
                  <Icon
                    icon={`${
                      selectedOpinion === 'yes'
                        ? 'ri-triangle-fill'
                        : 'ri-triangle-line'
                    } micro-score-triangle`}
                    variant="big"
                    description="Stemmen voor"
                    className={`micro-score-vote micro-score-vote--yes ${
                      selectedOpinion === 'yes' ? 'selected' : ''
                    }`}
                  />
                  {showVoteCount && (
                    <Paragraph className="votes-score">
                      {resource.netVotes}
                    </Paragraph>
                  )}
                  {props.likeWidget?.displayDislike && (
                    <Icon
                      icon={`${
                        selectedOpinion === 'no'
                          ? 'ri-triangle-fill'
                          : 'ri-triangle-line'
                      } micro-score-triangle micro-score-triangle-down`}
                      variant="big"
                      description="Stemmen tegen"
                      className={`micro-score-vote micro-score-vote--no ${
                        selectedOpinion === 'no' ? 'selected' : ''
                      }`}
                    />
                  )}
                </>
              )}

            {props.displayArguments ? (
              <Icon
                icon="ri-message-line"
                variant="big"
                text={resource.commentCount}
                description="Aantal reacties"
              />
            ) : null}
          </div>

          {displayImage && (
            <Carousel
              items={resourceImages}
              buttonText={{
                next: 'Volgende afbeelding',
                previous: 'Vorige afbeelding',
              }}
              className="osc-carousel-container"
              itemRenderer={(i) => (
                <Image
                  src={i.url}
                  imageFooter={
                    props.displayStatusLabel && (
                      <div className={`${hasImages} ${statusClasses}`}>
                        <Paragraph className="osc-resource-overview-content-item-status">
                          {!!multiProjectLabel ? (
                            <span className="status-label">
                              {multiProjectLabel}
                            </span>
                          ) : (
                            resourceFilteredStatuses?.map((statusTag: any) => (
                              <span className="status-label">
                                {statusTag.label}
                              </span>
                            ))
                          )}
                        </Paragraph>
                      </div>
                    )
                  }
                />
              )}
            />
          )}

          {props.displayTagIcon && firstTag && TagIconImage && (
            <div className="resource-card--link_tagicon">
              <Image
                src={TagIconImage}
                alt={
                  firstTag.name ? `Icoon voor ${firstTag.name}` : 'Tag icoon'
                }
              />
            </div>
          )}
        </div>
      )}
    </>
  );
};

type DialogResourceItemProps = {
  item: any;
  datastore: any;
  projectId?: string;
  currentUser?: any;
  displayDocuments?: boolean;
  documentsTitle?: string;
  documentsDesc?: string;
  displayTags?: boolean;
  dialogTagGroups?: string[];
  displayBudget?: boolean;
  displayLikeButton?: boolean;
  displayDislike?: boolean;
  clickableImage?: boolean;
  onRemoveClick: (resource: any) => void;
  forwardProps: ResourceOverviewWidgetProps;
  refreshResourceLikes?: () => void;
};

function DialogResourceItem({
  item,
  datastore,
  projectId,
  onRemoveClick,
  forwardProps,
  ...gridderProps
}: DialogResourceItemProps) {
  const itemIsFull =
    !!item && ('summary' in item || 'description' in item || 'images' in item);

  const { data } = datastore.useResource({
    projectId,
    resourceId: item?.id,
    initialData: itemIsFull ? item : undefined,
  });

  const resource = itemIsFull ? item : data && data.id ? data : item;

  return (
    <GridderResourceDetail
      resource={resource}
      onRemoveClick={onRemoveClick}
      {...gridderProps}
      {...forwardProps}
    />
  );
}

function ResourceOverviewInner({
  renderItem = defaultItemRenderer,
  allowFiltering = true,
  displayType = 'cardrow',
  displayBanner = false,
  displayMap = false,
  bannerText = 'Plannen',
  renderHeader = defaultHeaderRenderer,
  itemsPerPage = 20,
  textResults = 'Dit zijn de zoekresultaten voor [search]',
  onlyIncludeTagIds = '',
  onlyIncludeStatusIds = '',
  displayDocuments = false,
  showActiveTags = false,
  displayLikeButton = false,
  displayDislike = false,
  clickableImage = false,
  displayBudget = true,
  documentsTitle = '',
  documentsDesc = '',
  displayVariant = '',
  onFilteredResourcesChange,
  onLocationChange,
  selectedProjects = [],
  includeOrExcludeTagIds = 'include',
  includeOrExcludeStatusIds = 'include',
  includeProjectsInOverview = false,
  excludeResourcesInOverview = false,
  displayAsTabs = false,
  listTabTitle = 'Lijst',
  mapTabTitle = 'Kaart',
  filterBehavior = 'or',
  displayTags = true,
  displayOverviewTagGroups = false,
  overviewTagGroups = [],
  dialogTagGroups = undefined,
  filterBehaviorInclude = 'or',
  onlyShowTheseTagIds = '',
  displayCollapsibleFilter = false,
  ...props
}: ResourceOverviewWidgetProps) {
  const datastore = new DataStore({
    projectId: props.projectId,
    api: props.api,
  });

  const stringToArray = (value: any) => {
    if (value === null || value === undefined) return [];
    const str = Array.isArray(value) ? value.join(',') : String(value);
    return str
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t && !isNaN(+t))
      .map((t) => Number.parseInt(t));
  };

  const statusIdsToLimitResourcesTo = stringToArray(onlyIncludeStatusIds);
  const tagIdsToLimitResourcesTo = stringToArray(onlyIncludeTagIds);
  const tagsLimitationArray = stringToArray(onlyShowTheseTagIds);

  const { data: allTags, isLoading: tagsLoading } = datastore.useTags({
    projectId: props.projectId,
    type: '',
  });

  // Order limitation tags by their type so it can be directly used to filter shown tags in their type
  const groupedTagsForLimitation: { [key: string]: number[] } = useMemo(() => {
    const tagsMap: { [key: string]: number[] } = {};
    tagsLimitationArray.forEach((tagId: number) => {
      const foundTag = allTags.find((t: { id: number }) => t.id === tagId);
      if (foundTag) {
        const tagType = foundTag.type;
        if (!tagsMap[tagType]) {
          tagsMap[tagType] = [];
        }

        tagsMap[tagType].push(tagId);
      }
    });
    return tagsMap;
  }, [allTags]);

  const urlParams = new URLSearchParams(window.location.search);
  const urlTagIds = urlParams.get('tagIds');
  const urlStatusIds = urlParams.get('statusIds');

  const urlTagIdsArray = urlTagIds ? stringToArray(urlTagIds) : undefined;
  const urlStatusIdsArray = urlStatusIds
    ? stringToArray(urlStatusIds)
    : undefined;

  const [open, setOpen] = React.useState(false);
  const initStatuses =
    urlStatusIdsArray && urlStatusIdsArray.length > 0
      ? urlStatusIdsArray
      : statusIdsToLimitResourcesTo || [];

  const prefilterTagObj =
    urlTagIdsArray && allTags
      ? allTags.filter((tag: { id: number }) => urlTagIdsArray.includes(tag.id))
      : [];

  useEffect(() => {
    const includeTags =
      includeOrExcludeTagIds === 'include' ? tagIdsToLimitResourcesTo : [];
    const excludeTags =
      includeOrExcludeTagIds === 'exclude' ? tagIdsToLimitResourcesTo : [];

    setExcludeTags(excludeTags);
    setIncludeTags(includeTags);
    setTags(urlTagIdsArray || []);
  }, [onlyIncludeTagIds, urlTagIds]);

  const [includeTags, setIncludeTags] = useState<number[]>([]);
  const [excludeTags, setExcludeTags] = useState<number[]>([]);

  // Filters that when changed reupdate the useResources value automatically
  const [search, setSearch] = useState<string>('');
  const [statuses, setStatuses] = useState<number[]>(initStatuses);
  const [tags, setTags] = useState<number[]>([]);
  const [page, setPage] = useState<number>(0);
  const [totalPages, setTotalPages] = useState(0);
  const [pageSize, setPageSize] = useState<number>(itemsPerPage || 10);
  const [sort, setSort] = useState<string | undefined>(
    props.defaultSorting || undefined
  );
  const [randomSortKey, setRandomSortKey] = useState<number>(0);
  const [location, setLocation] = useState<PostcodeAutoFillLocation>(undefined);
  const [streets, setStreets] = useState<Array<StreetOption>>([]);

  const [resources, setResources] = useState<Array<any>>([]);
  const [filteredResources, setFilteredResources] = useState<Array<any>>([]);

  const projectIds =
    selectedProjects
      ?.filter((project) => !project?.excludeResourcesInOverview)
      .map((project) => project.id) || [];

  // Only multi-project needs client-side list processing (synthetic project cards).
  // Everything else is handled server-side.
  const listUsesAllResources = selectedProjects.length > 0;
  const needsAllResourcesFetch =
    listUsesAllResources || !!displayMap || !!onFilteredResourcesChange;

  const apiExcludeTags = useMemo(() => excludeTags, [excludeTags]);
  const apiStatuses = useMemo(
    () => (includeOrExcludeStatusIds === 'include' ? statuses : []),
    [includeOrExcludeStatusIds, statuses]
  );
  const apiExcludeStatuses = useMemo(
    () => (includeOrExcludeStatusIds === 'exclude' ? statuses : []),
    [includeOrExcludeStatusIds, statuses]
  );

  // Group tags by type for AND logic between tag types
  const groupedTags: { [key: string]: number[] } = useMemo(() => {
    const tagsMap: { [key: string]: number[] } = {};
    allTags.forEach((tag: { type: string; id: string | number }) => {
      const tagType = tag.type;
      if (!tagsMap[tagType]) {
        tagsMap[tagType] = [];
      }
      const tagId = typeof tag.id === 'string' ? parseInt(tag.id, 10) : tag.id;
      tagsMap[tagType].push(tagId);
    });
    return tagsMap;
  }, [allTags]);

  const apiIncludeTagGroups = useMemo(() => {
    const groups: number[][] = [];

    if (includeTags.length > 0) {
      if (filterBehaviorInclude === 'and') {
        Object.keys(groupedTags).forEach((tagType) => {
          const tagsOfType = groupedTags[tagType];
          const selectedOfType = includeTags.filter((tagId) =>
            tagsOfType.includes(tagId)
          );
          if (selectedOfType.length > 0) {
            groups.push(selectedOfType);
          }
        });
      } else {
        groups.push(includeTags);
      }
    }

    return groups;
  }, [filterBehaviorInclude, includeTags, groupedTags]);

  const apiTagGroups = useMemo(() => {
    const groups: number[][] = [...apiIncludeTagGroups];

    if (filterBehavior === 'and' && tags.length > 0) {
      Object.keys(groupedTags).forEach((tagType) => {
        const tagsOfType = groupedTags[tagType];
        const selectedOfType = tags.filter((tagId) =>
          tagsOfType.includes(tagId)
        );
        if (selectedOfType.length > 0) {
          groups.push(selectedOfType);
        }
      });
    }

    return groups;
  }, [filterBehavior, tags, apiIncludeTagGroups, groupedTags]);

  const flatApiTags = useMemo(() => {
    if (filterBehavior === 'and') return [];
    return tags;
  }, [filterBehavior, tags]);

  const {
    data: resourcesWithPagination,
    allData: allResourcesData,
    isLoading,
    revalidate: revalidateResources,
  } = datastore.useResources({
    pageSize,
    ...props,
    page,
    search,
    tags: flatApiTags,
    excludeTags: apiExcludeTags,
    statuses: apiStatuses,
    excludeStatuses: apiExcludeStatuses,
    tagGroups: apiTagGroups,
    streets,
    lat: location?.lat,
    lng: location?.lng,
    maxDistance: location?.proximity ? location.proximity * 1000 : undefined,
    sort,
    randomSortKey: sort === 'random' ? randomSortKey : undefined,
    projectIds: projectIds || [],
    allowMultipleProjects: selectedProjects && selectedProjects.length > 1,
    fetchAll: needsAllResourcesFetch
      ? listUsesAllResources
        ? true
        : displayType === 'cardgrid' && displayMap
          ? true
          : 'markers'
      : false,
  });

  const { data: streetOptions } = datastore.useResourceStreets({
    projectId: props.projectId,
    excludeTags: apiExcludeTags,
    statuses: apiStatuses,
    excludeStatuses: apiExcludeStatuses,
    tagGroups: apiIncludeTagGroups,
    enabled: !!props.displayStreetFilter,
  });

  const [resourceDetailIndex, setResourceDetailIndex] = useState<number>(0);
  const [dialogSource, setDialogSource] = useState<'list' | 'marker'>('list');

  useEffect(() => {
    if (
      !isLoading &&
      resourcesWithPagination &&
      !(selectedProjects.length > 0 && projectIds.length === 0)
    ) {
      setResources(resourcesWithPagination.records || []);
    }
  }, [
    resourcesWithPagination,
    isLoading,
    selectedProjects.length,
    projectIds.length,
  ]);

  useEffect(() => {
    if (listUsesAllResources) {
      // Multi-project: inject synthetic project cards into the all-resources data
      const allRecords = allResourcesData?.records || [];
      const allResources: any = [];

      if (selectedProjects && selectedProjects.length > 0) {
        selectedProjects.forEach((project) => {
          if (project.includeProjectsInOverview === false) return;

          const tagsArray = project?.tags
            ? project.tags.split(',').map((tag: string) => tag.trim())
            : [];
          const projectTags = tagsArray
            .map((tag: string) => {
              const foundTag = allTags.find(
                (t: { id: number }) => t.id === parseInt(tag)
              );
              return foundTag ? foundTag : null;
            })
            .filter((tag: any) => tag !== null);

          const projectObject = {
            title: project?.overviewTitle || '',
            summary: project?.overviewSummary || '',
            description: project?.overviewDescription || '',
            images: [{ url: project?.overviewImage || '' }],
            overviewUrl: project?.overviewUrl || '',
            projectId: project.id,
            createdAt: project?.overviewSortDate || project?.createdAt || '',
            tags: projectTags,
            uniqueId: `project-${project.id}`,
          };

          if (search) {
            const searchLower = search.toLowerCase();
            if (
              !projectObject.title.toLowerCase().includes(searchLower) &&
              !projectObject.summary.toLowerCase().includes(searchLower) &&
              !projectObject.description.toLowerCase().includes(searchLower)
            ) {
              return;
            }
          }

          allResources.push(projectObject);
        });
      }

      const uniqueResources = allResources.filter(
        (resource: any, index: number, self: any) => {
          if (resource.uniqueId) {
            return (
              index ===
              self.findIndex((t: any) => t.uniqueId === resource.uniqueId)
            );
          }
          return true;
        }
      );

      const filteredProjectCards = uniqueResources.filter((card: any) => {
        const cardTagIds: number[] =
          card.tags?.map((tag: { id: number }) => tag.id) ?? [];
        if (cardTagIds.some((id) => excludeTags.includes(id))) return false;
        if (
          flatApiTags.length > 0 &&
          !flatApiTags.some((id: number) => cardTagIds.includes(id))
        )
          return false;
        return apiTagGroups.every(
          (group: number[]) =>
            group.length === 0 || group.some((id) => cardTagIds.includes(id))
        );
      });

      const combined = [...filteredProjectCards, ...allRecords].sort(
        (a: any, b: any) => {
          if (sort === 'createdAt_desc')
            return (
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          if (sort === 'createdAt_asc')
            return (
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
            );
          if (sort === 'title')
            return (a.title || '').localeCompare(b.title || '');
          if (sort === 'votes_desc') return (b.yes || 0) - (a.yes || 0);
          if (sort === 'votes_asc' || sort === 'ranking')
            return (a.yes || 0) - (b.yes || 0);
          if (sort === 'score') return (b.score || 0) - (a.score || 0);
          return 0;
        }
      );

      setFilteredResources(combined);
    } else {
      // Server-side path: API already filtered, sorted, and paginated
      if (!isLoading) {
        setFilteredResources(resourcesWithPagination?.records || []);
      }
    }
  }, [
    resourcesWithPagination,
    allResourcesData,
    isLoading,
    listUsesAllResources,
    selectedProjects,
    allTags,
    search,
    sort,
    excludeTags,
    flatApiTags,
    apiTagGroups,
  ]);

  useEffect(() => {
    // Skip recalculation while loading — SWR returns undefined for new keys
    // which would cause totalPages=1 and clamp the page back to 0
    if (isLoading) return;

    const totalCount = listUsesAllResources
      ? (filteredResources || []).length
      : resourcesWithPagination?.metadata?.totalCount || 0;
    const totalPagesCalc = Math.max(1, Math.ceil(totalCount / pageSize));

    if (totalPagesCalc !== totalPages) {
      setTotalPages(totalPagesCalc);
    }

    // Only clamp page if it's actually out of bounds
    setPage((currentPage) =>
      currentPage >= totalPagesCalc ? totalPagesCalc - 1 : currentPage
    );

    if (onFilteredResourcesChange) {
      onFilteredResourcesChange(
        allResourcesData?.records || filteredResources || []
      );
    }

    if (onLocationChange) {
      onLocationChange(location);
    }
  }, [
    isLoading,
    filteredResources,
    resourcesWithPagination,
    allResourcesData,
    listUsesAllResources,
    location,
    onFilteredResourcesChange,
    onLocationChange,
    pageSize,
  ]);

  useEffect(() => {
    setPage(0);
  }, [
    tags,
    statuses,
    search,
    sort,
    location,
    streets,
    includeTags,
    excludeTags,
  ]);

  const { data: currentUser } = datastore.useCurrentUser({ ...props });

  const markerDialogList = useMemo(
    () =>
      listUsesAllResources
        ? (filteredResources ?? [])
        : (allResourcesData?.records ?? filteredResources ?? []),
    [listUsesAllResources, filteredResources, allResourcesData]
  );

  const dialogList = useMemo(
    () =>
      dialogSource === 'marker' ? markerDialogList : (filteredResources ?? []),
    [dialogSource, markerDialogList, filteredResources]
  );

  const openDialogForResource = useCallback(
    (resource: any, source: 'list' | 'marker') => {
      const listForSource =
        source === 'marker' ? markerDialogList : (filteredResources ?? []);
      const idx = findResourceIndex(
        resource.id ?? resource.uniqueId,
        listForSource
      );
      if (idx === -1) {
        console.warn(
          '[resource-overview] dialog open: resource not found in list',
          { source, resource }
        );
        return;
      }
      setDialogSource(source);
      setResourceDetailIndex(idx);
      setOpen(true);
    },
    [filteredResources, markerDialogList]
  );

  const onResourceClick = useCallback(
    (resource: any, _index?: number) => {
      if (displayType === 'cardrow') {
        let urlToUse = props.itemLink;

        if (selectedProjects.length > 0) {
          const project = selectedProjects.find(
            (project) => project.id === resource.projectId
          );

          if (resource?.id && project) {
            urlToUse = project.detailPageLink;
          } else if (!resource?.id && project?.overviewUrl) {
            urlToUse = project.overviewUrl;
          }
        }

        if (!urlToUse) {
          console.error('Link to child resource is not set');
        } else {
          let location = document.location;
          let newUrl = urlToUse.replace('[id]', resource.id);
          if (!newUrl.startsWith('http')) {
            if (!newUrl.startsWith('/')) {
              newUrl = `${location.pathname}${
                location.pathname.endsWith('/') ? '' : '/'
              }${newUrl}`;
            }
            newUrl = `${location.protocol}//${location.host}${newUrl}`;
          }
          document.location.href = newUrl;
        }
      }

      if (displayType === 'cardgrid') {
        openDialogForResource(resource, 'list');
      }
    },
    [displayType, props.itemLink, selectedProjects, openDialogForResource]
  );

  const onMarkerClickInternal = useCallback(
    (resource: any) => {
      if (displayType !== 'cardgrid') return;
      openDialogForResource(resource, 'marker');
    },
    [displayType, openDialogForResource]
  );

  useEffect(() => {
    props.onResourceClickHandlerRegister?.(onMarkerClickInternal);
  }, [onMarkerClickInternal, props.onResourceClickHandlerRegister]);

  const mapPreviewEnabled =
    !!props.resourceOverviewMapWidget?.markerPreviewCard &&
    displayType !== 'cardgrid';
  const [selectedMapResource, setSelectedMapResource] = useState<
    { id: number | string; projectId?: number | string } | undefined
  >(undefined);

  useEffect(() => {
    if (!selectedMapResource || isLoading) return;
    const isStillListed = markerDialogList.some(
      (resource: any) => String(resource.id) === String(selectedMapResource.id)
    );
    if (!isStillListed) setSelectedMapResource(undefined);
  }, [markerDialogList, selectedMapResource, isLoading]);

  const mapPreview: MapPreviewConfig | undefined = mapPreviewEnabled
    ? {
        selectedResourceId: selectedMapResource?.id,
        onSelect: (resource: any) =>
          setSelectedMapResource({
            id: resource.id,
            projectId: resource.projectId,
          }),
        renderCard: () => {
          if (!selectedMapResource) return null;
          return (
            <MapPreviewCard
              datastore={datastore}
              projectId={selectedMapResource.projectId || props.projectId}
              resourceId={selectedMapResource.id}
              detailUrl={buildResourceDetailUrl(
                props.itemLink,
                selectedMapResource,
                selectedProjects,
                document.location
              )}
              summaryMaxLength={props.summaryMaxLength}
              headingLevel={props.headingLevel}
              buttonText={
                props.resourceOverviewMapWidget?.markerPreviewButtonText
              }
              onClose={() => setSelectedMapResource(undefined)}
            />
          );
        },
      }
    : undefined;

  const filterNeccesary =
    allowFiltering &&
    (props.displaySearch ||
      props.displaySorting ||
      props.displayTagFilters ||
      props.displayLocationFilter ||
      props.displayStreetFilter);

  const getDisplayVariant = (variant: string) => {
    if (!variant) {
      return ' ';
    }
    return ` --${variant}`;
  };

  const randomIdRef = useRef(
    Math.random().toString(36).replace('0.', 'container_')
  );
  const randomId = randomIdRef.current;

  const scrollToTop = (randomId: string) => {
    setTimeout(() => {
      const divElement = document.getElementById(randomId);

      if (divElement) {
        divElement.scrollIntoView({ block: 'start', behavior: 'auto' });
      }
    }, 200);
  };

  const refreshLikes = () => {
    revalidateResources();
  };

  const overviewSection = (
    <section
      className="osc-resource-overview-resource-collection"
      id={randomId}>
      {filteredResources?.length === 0 ? (
        isLoading ? (
          <Paragraph className="osc-loading-results-text">Laden...</Paragraph>
        ) : (
          <Paragraph className="osc-no-results-text">
            {search
              ? `Er zijn geen resultaten gevonden voor "${search}".`
              : 'Geen resultaten gevonden.'}
          </Paragraph>
        )
      ) : (
        (listUsesAllResources
          ? filteredResources?.slice(page * pageSize, (page + 1) * pageSize)
          : filteredResources
        )?.map((resource: any) => {
          return (
            <React.Fragment
              key={`resource-item-${resource?.id || resource?.uniqueId}`}>
              {renderItem(
                resource,
                {
                  ...props,
                  displayType,
                  selectedProjects,
                  displayOverviewTagGroups,
                  overviewTagGroups,
                  datastore,
                },
                () => {
                  onResourceClick(resource);
                },
                refreshLikes
              )}
            </React.Fragment>
          );
        })
      )}
    </section>
  );
  const validDialogList = dialogList.filter(
    (r: any) => r && (r.id || r.uniqueId) // only real resources or projects
  );
  return tagsLoading ? (
    <Paragraph className="osc-loading-results-text">Laden...</Paragraph>
  ) : (
    <>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        aria-label="Details van inzending"
        children={
          <Carousel
            startIndex={resourceDetailIndex}
            items={validDialogList}
            buttonText={{
              next: 'Volgende afbeelding',
              previous: 'Vorige afbeelding',
            }}
            itemRenderer={(item) => (
              <DialogResourceItem
                item={item}
                datastore={datastore}
                projectId={props.projectId}
                currentUser={currentUser}
                displayDocuments={displayDocuments}
                documentsTitle={documentsTitle}
                documentsDesc={documentsDesc}
                displayTags={displayTags}
                dialogTagGroups={dialogTagGroups}
                displayBudget={displayBudget}
                displayLikeButton={displayLikeButton}
                displayDislike={displayDislike}
                clickableImage={clickableImage}
                onRemoveClick={(resource: any) => {
                  try {
                    resource
                      .delete(resource.id)
                      .then(() => setOpen(false))
                      .catch((e: any) => {
                        console.error(e);
                      });
                  } catch (e) {
                    console.error(e);
                  }
                }}
                refreshResourceLikes={refreshLikes}
                forwardProps={props}
              />
            )}></Carousel>
        }
      />

      <div className={`osc ${getDisplayVariant(displayVariant)}`}>
        {displayBanner || displayMap
          ? renderHeader(
              {
                ...props,
                displayType,
                onMarkerResourceClick: onMarkerClickInternal,
                mapPreview,
              },
              allResourcesData?.records || filteredResources || [],
              bannerText,
              displayBanner,
              displayMap && !displayAsTabs,
              selectedProjects,
              location,
              props.headingLevel
            )
          : null}

        <section
          className={`osc-resource-overview-content ${
            !filterNeccesary ? 'full' : ''
          }`}>
          {props.displaySearchText ? (
            <div className="osc-resourceoverview-search-container col-span-full">
              {props.textActiveSearch && search && (
                <Paragraph className="osc-searchtext" role="status">
                  {props.textActiveSearch
                    .replace('[search]', search)
                    .replace('[zoekterm]', search)}
                </Paragraph>
              )}
            </div>
          ) : null}

          {filterNeccesary && datastore ? (
            <Filters
              {...props}
              className="osc-flex-columned"
              tagsLimitation={groupedTagsForLimitation}
              dataStore={datastore}
              sorting={props.sorting || []}
              displaySorting={props.displaySorting || false}
              defaultSorting={props.defaultSorting || ''}
              displayTagFilters={props.displayTagFilters || false}
              displaySearch={props.displaySearch || false}
              displayLocationFilter={props.displayLocationFilter || false}
              displayStreetFilter={props.displayStreetFilter || false}
              streetOptions={streetOptions || []}
              searchPlaceholder={props.searchPlaceholder ?? 'Zoeken'}
              resetText={props.resetText || 'Reset'}
              applyText={props.applyText || 'Toepassen'}
              tagGroups={props.tagGroups || []}
              itemsPerPage={itemsPerPage}
              resources={resources}
              showActiveTags={showActiveTags}
              onUpdateFilter={(f) => {
                setTags(f.tags.length > 0 ? f.tags : []);
                if (
                  [
                    'createdAt_desc',
                    'createdAt_asc',
                    'title',
                    'votes_desc',
                    'votes_asc',
                    'ranking',
                    'random',
                    'score',
                  ].includes(f.sort)
                ) {
                  if (f.sort === 'random') {
                    resolveRandomSortSeed(0, true);
                    setRandomSortKey((k) => k + 1);
                  }
                  setSort(f.sort);
                }
                setSearch(f.search.text);
                setLocation(f.location);
                setStreets(f.streets || []);
              }}
              preFilterTags={prefilterTagObj}
              displayCollapsibleFilter={displayCollapsibleFilter}
              autoApply={props?.autoApply || false}
              closeFiltersOnAutoApply={props?.closeFiltersOnAutoApply || false}
            />
          ) : null}

          {displayAsTabs ? (
            <div className="osc-resource-overview-tabs-container">
              <TabsList>
                <TabsTrigger value="list">
                  <Icon icon="ri-list-unordered" iconOnly />
                  {listTabTitle}
                </TabsTrigger>
                <TabsTrigger value="map">
                  <Icon icon="ri-map-pin-line" iconOnly />
                  {mapTabTitle}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="list">{overviewSection}</TabsContent>
              <TabsContent value="map">
                {renderHeader(
                  { ...props, mapPreview },
                  allResourcesData?.records || filteredResources || [],
                  bannerText,
                  false,
                  true,
                  selectedProjects,
                  location,
                  props.headingLevel
                )}
              </TabsContent>
            </div>
          ) : (
            overviewSection
          )}
        </section>
        {props.displayPagination && (
          <>
            <Spacer size={4} />
            <div className="osc-resource-overview-paginator col-span-full">
              <Paginator
                page={page || 0}
                totalPages={totalPages || 1}
                onPageChange={(newPage) => {
                  setPage(newPage);
                  scrollToTop(randomId);
                }}
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}

function ResourceOverview(props: ResourceOverviewWidgetProps) {
  const { displayAsTabs } = props;

  return displayAsTabs ? (
    <Tabs defaultValue="list">
      <ResourceOverviewInner {...props} {...props.likeWidget} />
    </Tabs>
  ) : (
    <ResourceOverviewInner {...props} {...props.likeWidget} />
  );
}

ResourceOverview.loadWidget = loadWidget;
export { ResourceOverview };
