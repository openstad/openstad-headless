import { Agenda } from '@openstad-headless/agenda/src/agenda';
import {
  Comments,
  CommentsWidgetProps,
} from '@openstad-headless/comments/src/comments';
//@ts-ignore D.type def missing, will disappear when datastore is ts
import DataStore from '@openstad-headless/data-store/src';
import { ResourceDetailMap } from '@openstad-headless/leaflet-map/src/resource-detail-map';
import { MapPropsType } from '@openstad-headless/leaflet-map/src/types';
import { ResourceDetailMapWidgetProps } from '@openstad-headless/leaflet-map/src/types/resource-detail-map-widget-props';
import { ResourceOverviewMapWidgetProps } from '@openstad-headless/leaflet-map/src/types/resource-overview-map-widget-props';
import { getResourceId } from '@openstad-headless/lib/get-resource-id';
import { getHashBackPath } from '@openstad-headless/lib/hash-back-path';
import { humanizeDate } from '@openstad-headless/lib/humanize-date';
import { loadWidget } from '@openstad-headless/lib/load-widget';
import { buildResourceVoteLink } from '@openstad-headless/lib/resource-vote-link';
import { sanitizeHtml } from '@openstad-headless/lib/sanitize';
import { redirectTo } from '@openstad-headless/lib/sanitize-url';
import { LikeWidgetProps, Likes } from '@openstad-headless/likes/src/likes';
import { BaseProps, ProjectSettingProps } from '@openstad-headless/types';
import {
  Carousel,
  ClickableImage,
  Icon,
  IconButton,
  Image,
  Pill,
  Spacer,
  headingLevels,
} from '@openstad-headless/ui/src';
import RenderContent from '@openstad-headless/ui/src/rte-formatting/rte-formatting';
import '@utrecht/component-library-css';
import {
  ButtonGroup,
  ButtonLink,
  Heading,
  Heading2,
  Link,
  Paragraph,
} from '@utrecht/component-library-react';
import { Button } from '@utrecht/component-library-react';
import '@utrecht/design-tokens/dist/root.css';
import React, { useEffect, useId, useState } from 'react';

import { ShareLinks } from '../../apostrophe-widgets/share-links/src/share-links';
import { canLikeResource, hasRole } from '../../lib';
import { buildPageTitle } from './page-title';
import { ContactBlock, type ContactBlockProps } from './parts/contact-block';
import { type PrivacyConsent } from './parts/links-helpers';
import {
  RelatedResources,
  type RelatedResourcesProps,
} from './parts/related-resources';
import './resource-detail.css';
import { formatDocumentLabel } from './utils';

type booleanProps = {
  [
    K in
      | 'displayImage'
      | 'displayImageDescription'
      | 'displayTitle'
      | 'displayModBreak'
      | 'displaySummary'
      | 'displayDescription'
      | 'displayDescriptionExpandable'
      | 'displayUser'
      | 'displayDate'
      | 'displayBudget'
      | 'displayLocation'
      | 'displayLocationAddress'
      | 'displayBudgetDocuments'
      | 'displayLikes'
      | 'displayTags'
      | 'displayStatus'
      | 'displayDocuments'
      | 'clickableImage'
      | 'displayStatusBar'
      | 'displayEditResourceButton'
      | 'displayDeleteButton'
      | 'displayDeleteEditButtonOnTop'
      | 'displaySocials'
      | 'displayTimeline'
  ]: boolean | undefined;
};

export type ResourceDetailWidgetProps = {
  documentsTitle?: string;
  documentsDesc?: string;
  displayDescriptionExpandable_expandBeforeText?: string;
  displayDescriptionExpandable_expandAfterText?: string;
  displayDescriptionExpandable_visibleLines?: string;
  descriptionHeadingLevel?: string;
  selectedSocialShareOptions?: Array<
    'facebook' | 'x' | 'mail' | 'whatsapp' | 'linkedin' | 'copylink'
  >;
} & BaseProps &
  ProjectSettingProps & {
    projectId?: string;
    resourceId?: string;
    resourceIdRelativePath?: string;
    backUrlIdRelativePath?: string;
    pageTitle?: boolean;
    backUrlText?: string;
    urlWithResourceFormForEditing?: string;
    displayDeleteButton?: boolean;
    collapseTagType?: string;
    collapseTagLabel?: string;
    headingLevel?: number;
    displayVoteLinkButton?: boolean;
    voteLinkPageUrl?: string;
    voteLinkTitle?: string;
    voteLinkButtonText?: string;
  } & MapPropsType &
  booleanProps & {
    likeWidget?: Omit<
      LikeWidgetProps,
      keyof BaseProps | keyof ProjectSettingProps | 'resourceId'
    >;
    commentsWidget?: Omit<
      CommentsWidgetProps,
      keyof BaseProps | keyof ProjectSettingProps | 'resourceId'
    >;
    commentsWidget_multiple?: Omit<
      CommentsWidgetProps,
      keyof BaseProps | keyof ProjectSettingProps | 'resourceId'
    >;
    resourceOverviewMapWidget?: Omit<
      ResourceOverviewMapWidgetProps,
      keyof BaseProps | keyof ProjectSettingProps | 'resourceId'
    >;
    resourceDetailMap?: Omit<
      ResourceDetailMapWidgetProps,
      keyof BaseProps | keyof ProjectSettingProps | 'resourceId'
    >;
    relatedResources?: RelatedResourcesProps;
    contactBlock?: ContactBlockProps;
    privacyConsent?: PrivacyConsent | null;
    pluginCapabilities?: { linkRequests?: boolean; contactHandlers?: string[] };
  };

type DocumentType = {
  name?: string;
  url?: string;
  size?: number;
  mimeType?: string;
};

// A collapsed tag group: shows a single interactive label pill (with a count
// and a chevron) that expands to reveal the individual tags it stands for.
function CollapsibleTagGroup({
  label,
  tags,
}: {
  label: string;
  tags: Array<{ name: string }>;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="osc-collapsible-tags" role="listitem">
      <button
        type="button"
        className={`osc-pill osc-tag-toggle ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}>
        <span className="osc-tag-toggle-label">{label}</span>
        <span className="osc-tag-toggle-count">{tags.length}</span>
        <Icon
          icon="ri-arrow-down-s-line"
          iconOnly
          className="osc-tag-toggle-chevron"
        />
      </button>

      {open ? (
        <div
          id={panelId}
          role="group"
          aria-label={label}
          className="osc-collapsible-tags-panel">
          {tags.map((t, index) => (
            <Pill key={`${t.name}-${index}`} text={t.name} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ResourceDetail({
  displayImage = true,
  displayImageDescription = true,
  displayTitle = true,
  displayModBreak = true,
  displaySummary = true,
  displayDescription = true,
  displayDescriptionExpandable = false,
  displayDescriptionExpandable_expandBeforeText = 'Lees meer',
  displayDescriptionExpandable_expandAfterText = 'Lees minder',
  displayDescriptionExpandable_visibleLines = '4',
  descriptionHeadingLevel = '3',
  displayUser = true,
  displayDate = true,
  displayBudget = true,
  displayLocation = true,
  displayLocationAddress = false,
  displayLikes = true,
  displayTags = true,
  displayStatus = true,
  displayStatusBar = true,
  displaySocials = true,
  displayDocuments = true,
  clickableImage = false,
  documentsTitle = '',
  documentsDesc = '',
  backUrlText = 'Terug naar het document',
  backUrlIdRelativePath = '',
  resourceOverviewMapWidget = {},
  displayEditResourceButton = false,
  urlWithResourceFormForEditing = '',
  displayDeleteButton = true,
  displayDeleteEditButtonOnTop = false,
  displayTimeline = false,
  collapseTagType = '',
  collapseTagLabel = '',
  headingLevel = 2,
  displayVoteLinkButton = false,
  voteLinkPageUrl = '',
  voteLinkTitle = 'Steun dit plan!',
  voteLinkButtonText = 'Ga naar de stempagina',
  selectedSocialShareOptions = [
    'facebook',
    'x',
    'mail',
    'whatsapp',
    'linkedin',
    'copylink',
  ],
  ...props
}: ResourceDetailWidgetProps) {
  // ponytail: widget staat onder de <h1> van de CMS-pagina → nooit zelf een h1,
  // en subkoppen volgen de titel zodat er geen niveau wordt overgeslagen (1.3.1)
  const [hTitle, hSection, hSub] = headingLevels(headingLevel);

  const [refreshComments, setRefreshComments] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showAccordion, setShowAccordion] = useState(false);
  const descriptionRef = React.useRef<HTMLDivElement>(null);
  const id = useId();

  let resourceId: string | undefined = String(
    getResourceId({
      resourceId: parseInt(props.resourceId || ''),
      url: document.location.href,
      targetUrl: props.resourceIdRelativePath,
    })
  ); // todo: make it a number throughout the code

  const datastore = new DataStore({
    projectId: props.projectId,
    resourceId: resourceId,
    api: props.api,
  });
  const {
    data: resource,
    canEdit,
    canDelete,
  } = datastore.useResource({
    projectId: props.projectId,
    resourceId: resourceId,
  });

  // Tags of the type configured for "collapse": when a resource holds the full
  // set, the Tags section renders a single label pill instead of every tag.
  // This uses the same shared useTags as the resource-form tag field (see
  // resource-form/src/parts/init-fields.tsx), so the set compared here matches
  // exactly what the form's "Selecteer alles" selects — keep them in sync.
  // Only fetched when the collapse feature is configured.
  const { data: collapseTags } = datastore.useTags({
    projectId: props.projectId,
    type: collapseTagType,
    enabled: !!collapseTagType,
  });

  // The collapse label follows the project form's "Selecteer alles" label for
  // this tag type, so it is edited in one place (the form). Falls back to the
  // widget's own label when no matching form field is found. Only fetched when
  // the collapse feature is configured.
  const { data: projectWidgets } = datastore.useWidgets({
    projectId: collapseTagType ? props.projectId : undefined,
  });

  const formSelectAllLabel = React.useMemo(() => {
    if (!collapseTagType || !Array.isArray(projectWidgets)) return '';
    for (const widget of projectWidgets) {
      if (widget?.type !== 'resourceform') continue;
      const items = widget?.config?.items;
      if (!Array.isArray(items)) continue;
      const match = items.find(
        (item: any) =>
          item?.type === 'tags' &&
          item?.tags === collapseTagType &&
          item?.selectAll &&
          item?.selectAllLabel
      );
      if (match) return match.selectAllLabel as string;
    }
    return '';
  }, [projectWidgets, collapseTagType]);

  const resolvedCollapseLabel = formSelectAllLabel || collapseTagLabel;

  const showDate = (date: string) => {
    return date.split(' ').slice(0, -1).join(' ');
  };

  if (!resource) return null;

  const timelineItems = resource?.timeline ?? [];

  const voteLink =
    displayVoteLinkButton && canLikeResource(resource)
      ? buildResourceVoteLink(voteLinkPageUrl, resource.id)
      : '';

  const shouldHaveSideColumn =
    !!voteLink ||
    displayLikes ||
    displayTags ||
    displayStatus ||
    displaySocials ||
    displayDocuments;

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

  const getIdFromHash = () => {
    try {
      const hash = window.location.hash;

      if (hash && hash.includes('#doc=')) {
        const docParams = hash.split('#doc=')[1];

        const cleanDocParams = docParams.split('#')[0];

        if (cleanDocParams && cleanDocParams.includes('?')) {
          const queryParams = cleanDocParams.split('?')[1];

          if (queryParams) {
            const params = queryParams.split('&');

            for (const param of params) {
              const [key, value] = param.split('=');

              if (value && !isNaN(Number(value))) {
                return value;
              }
            }
          }
        }
      }
    } catch (error) {
      console.error('Error while parsing the hash:', error);
    }

    return null;
  };

  const getPageHash = () => {
    if (window.location.hash.includes('#doc')) {
      let url = getHashBackPath(window.location.hash);

      if (backUrlIdRelativePath) {
        const backUrlId = getIdFromHash();

        if (backUrlId) {
          url = backUrlIdRelativePath.replace('[id]', backUrlId);
        }
      }

      if (!url) return null;

      return (
        <div className="back-url">
          <Link href={url}>{backUrlText}</Link>
        </div>
      );
    }
  };

  // props.commentsWidget?.useSentiments can be undefined, an array or a string with an arrayß
  let useSentiments = props.commentsWidget?.useSentiments;
  if (!!useSentiments && typeof useSentiments === 'string') {
    useSentiments = JSON.parse(useSentiments);
  }

  const statuses = (resource?.statuses || []).length
    ? resource.statuses?.sort(
        (a: { seqnr?: number }, b: { seqnr?: number }) => {
          if (a.seqnr === undefined || a.seqnr === null) return 1;
          if (b.seqnr === undefined || b.seqnr === null) return -1;
          return a.seqnr - b.seqnr;
        }
      )
    : [];

  const canLike = canLikeResource(resource);

  const firstStatus = statuses && statuses.length > 0 ? statuses[0] : false;

  const colorClass =
    firstStatus && firstStatus.color ? `color-${firstStatus.color}` : '';
  const backgroundColorClass =
    firstStatus && firstStatus.backgroundColor
      ? `bgColor-${firstStatus.backgroundColor}`
      : '';

  const statusClasses = `${colorClass} ${backgroundColorClass}`.trim();

  const renderImage = (
    src: string,
    clickableImage: boolean,
    imageDescription?: string,
    imageAlt?: string
  ) => {
    const imageElement = (
      <>
        <Image
          src={src}
          imageFooter={
            displayStatusBar &&
            resource.statuses &&
            resource.statuses.length > 0 && (
              <div onClick={(e) => e.stopPropagation()}>
                <Paragraph
                  className={`osc-resource-detail-content-item-status ${statusClasses}`}>
                  {resource.statuses
                    ?.map((s: { name: string }) => s.name)
                    ?.sort((a: { seqnr?: number }, b: { seqnr?: number }) => {
                      if (a.seqnr === undefined || a.seqnr === null) return 1;
                      if (b.seqnr === undefined || b.seqnr === null) return -1;
                      return a.seqnr - b.seqnr;
                    })
                    ?.join(', ')}
                </Paragraph>
              </div>
            )
          }
          cornerBadge={
            clickableImage && (
              <Icon
                icon="ri-zoom-in-line"
                iconOnly
                className="osc-resource-detail-image-zoom-badge"
              />
            )
          }
        />

        {displayImageDescription && imageDescription && (
          <p
            className="carousel-image-description"
            onClick={(e) => e.stopPropagation()}>
            {imageDescription}
          </p>
        )}
      </>
    );

    return (
      <ClickableImage clickable={clickableImage} src={src} alt={imageAlt}>
        {imageElement}
      </ClickableImage>
    );
  };

  const onRemoveClick = async (resource: any) => {
    try {
      if (typeof resource.delete === 'function') {
        await resource.delete(resource.id);
        setTimeout(() => {
          window.history.back();
        }, 1000);
      } else {
        console.error('Delete method not found on resource');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const originalDocumentTitleRef = React.useRef(document.title);

  useEffect(() => {
    if (props.pageTitle === true && resource.title !== undefined) {
      document.title = buildPageTitle(
        resource.title,
        originalDocumentTitleRef.current
      );
    }
  }, [props.pageTitle, resource]);

  useEffect(() => {
    if (displayDescriptionExpandable && descriptionRef.current) {
      const lineHeight = parseFloat(
        getComputedStyle(descriptionRef.current).lineHeight || '1.65'
      );
      const visibleLines =
        parseInt(displayDescriptionExpandable_visibleLines, 10) || 4;
      const maxHeight = lineHeight * visibleLines;
      const contentHeight = descriptionRef.current.scrollHeight;
      setShowAccordion(contentHeight > maxHeight);
    }
  }, [
    resource?.description,
    displayDescriptionExpandable,
    displayDescriptionExpandable_visibleLines,
    expanded,
  ]);

  const dataLayerSettings = !!resourceOverviewMapWidget?.datalayer
    ? {
        datalayer: resourceOverviewMapWidget?.datalayer || [],
        enableOnOffSwitching:
          resourceOverviewMapWidget?.enableOnOffSwitching || false,
      }
    : {};

  const GroupButtonDeleteEdit = () => (
    <ButtonGroup>
      {canDelete && displayDeleteButton && (
        <>
          <Spacer size={2} />
          <Button
            appearance="primary-action-button"
            onClick={() => {
              if (
                confirm(
                  'De inzending wordt verwijderd. Dit kan niet teruggedraaid worden. Doorgaan?'
                )
              )
                onRemoveClick(resource);
            }}>
            <Icon icon="ri-delete-bin-line"></Icon>
            Verwijder de inzending
          </Button>
        </>
      )}

      {canEdit &&
        displayEditResourceButton &&
        urlWithResourceFormForEditing && (
          <>
            <Spacer size={2} />
            <Button
              appearance="primary-action-button"
              onClick={() => {
                const hrefUrl = `${urlWithResourceFormForEditing}?openstadResourceId=${resource.id}`;
                redirectTo(hrefUrl);
              }}>
              <Icon icon="ri-edit-box-line"></Icon>
              Bewerk de inzending
            </Button>
          </>
        )}
    </ButtonGroup>
  );

  return (
    <section className="osc-resource-detail-widget-container">
      {displayDeleteEditButtonOnTop && <GroupButtonDeleteEdit />}
      <div
        className={`osc ${
          shouldHaveSideColumn
            ? 'osc-resource-detail-column-container'
            : 'osc-resource-detail-container'
        }`}>
        <section className="osc-resource-detail-content osc-resource-detail-content--span-2">
          {getPageHash()}
          {resource ? (
            <article
              className={`osc-resource-detail-content-items ${hasImages}`}>
              {displayImage && (
                <Carousel
                  items={resourceImages}
                  buttonText={{
                    next: 'Volgende afbeelding',
                    previous: 'Vorige afbeelding',
                  }}
                  itemRenderer={(i) =>
                    renderImage(i.url, clickableImage, i.description, i.alt)
                  }
                />
              )}

              {displayTitle && resource.title && (
                <Heading
                  level={hTitle}
                  appearance="utrecht-heading-2"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeHtml(resource.title),
                  }}></Heading>
              )}

              {displayModBreak &&
                resource.modBreaks?.map((mb: any) => (
                  <div key={mb.id} className="resource-detail-modbreak-banner">
                    <section>
                      <Heading level={hSection} appearance="utrecht-heading-6">
                        {mb.authorName || props.resources.modbreakTitle}
                      </Heading>
                      <Heading level={hSection} appearance="utrecht-heading-6">
                        {mb.modBreakDate && humanizeDate(mb.modBreakDate)}
                      </Heading>
                    </section>
                    <Spacer size={1} />
                    <div
                      dangerouslySetInnerHTML={{
                        __html: sanitizeHtml(mb.description),
                      }}
                    />
                  </div>
                ))}

              <div className="osc-resource-detail-content-item-row">
                {displayUser && resource?.user?.displayName && (
                  <div>
                    <Heading
                      level={hSection}
                      appearance="utrecht-heading-6"
                      className="osc-resource-detail-content-item-title">
                      Ingediend door
                    </Heading>
                    <span className="osc-resource-detail-content-item-text">
                      {resource.user.displayName}
                    </span>
                  </div>
                )}
                {displayDate && resource.startDateHumanized && (
                  <div>
                    <Heading
                      level={hSection}
                      appearance="utrecht-heading-6"
                      className="osc-resource-detail-content-item-title">
                      Datum
                    </Heading>
                    <span className="osc-resource-detail-content-item-text">
                      {showDate(resource.startDateHumanized)}
                    </span>
                  </div>
                )}
                {displayBudget && resource.budget && (
                  <div>
                    <Heading
                      level={hSection}
                      appearance="utrecht-heading-6"
                      className="osc-resource-detail-content-item-title">
                      Budget
                    </Heading>
                    <span className="osc-resource-detail-content-item-text">
                      {`€ ${resource.budget.toLocaleString('nl-NL')}`}
                    </span>
                  </div>
                )}
              </div>
              <div className="resource-detail-content">
                {displaySummary && (
                  <Paragraph
                    className="osc-summary"
                    dangerouslySetInnerHTML={{
                      __html: sanitizeHtml(resource.summary),
                    }}
                  />
                )}
                {displayDescription &&
                  (!displayDescriptionExpandable ? (
                    <div className="resource-detail-description">
                      <Paragraph
                        dangerouslySetInnerHTML={{
                          __html: RenderContent(resource.description, {
                            headingBaseLevel:
                              Number(descriptionHeadingLevel) || 3,
                          }),
                        }}></Paragraph>
                    </div>
                  ) : showAccordion ? (
                    <div className="resource-detail-description --expandable">
                      <div className="dd-accordion ">
                        <div
                          id={id}
                          className="dd-accordion-container"
                          role="region"
                          aria-hidden={!expanded}>
                          <div
                            className="dd-accordion-content-wrapper"
                            data-visible-lines={
                              displayDescriptionExpandable_visibleLines
                            }>
                            <div
                              className="dd-accordion-content"
                              ref={descriptionRef}>
                              <Paragraph
                                dangerouslySetInnerHTML={{
                                  __html: RenderContent(resource.description, {
                                    headingBaseLevel:
                                      Number(descriptionHeadingLevel) || 3,
                                  }),
                                }}></Paragraph>
                            </div>
                          </div>
                        </div>
                        <Button
                          appearance="primary-action-button"
                          type="button"
                          className="dd-accordion-trigger"
                          aria-expanded={expanded}
                          aria-controls={id}
                          onClick={() => setExpanded(!expanded)}>
                          <span>
                            {expanded
                              ? displayDescriptionExpandable_expandAfterText
                              : displayDescriptionExpandable_expandBeforeText}
                          </span>
                          <i className="ri-arrow-drop-down-line icon"></i>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="resource-detail-description">
                      <div ref={descriptionRef}>
                        <Paragraph
                          dangerouslySetInnerHTML={{
                            __html: RenderContent(resource.description, {
                              headingBaseLevel:
                                Number(descriptionHeadingLevel) || 3,
                            }),
                          }}></Paragraph>
                      </div>
                    </div>
                  ))}
              </div>
              {displayTimeline && timelineItems.length > 0 && (
                <Agenda
                  {...props}
                  items={timelineItems}
                  displayTitle={true}
                  title="Tijdlijn"
                  useActiveDates={true}
                />
              )}
              {displayLocation &&
                resource.location?.lat &&
                resource.location?.lng && (
                  <>
                    <Heading level={hSection} appearance="utrecht-heading-2">
                      Plaats
                    </Heading>
                    {displayLocationAddress &&
                      resource.location?.address?.street && (
                        <Paragraph className="resource-detail-location-address">
                          {[
                            resource.location.address.street,
                            resource.location.address.city,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </Paragraph>
                      )}
                    <ResourceDetailMap
                      resourceId={resource.id || resourceId || '0'}
                      resourceIdRelativePath={
                        props.resourceIdRelativePath || 'openstadResourceId'
                      }
                      {...resourceOverviewMapWidget}
                      {...props}
                      dataLayerSettings={dataLayerSettings}
                      center={resource.location}
                      area={props.resourceDetailMap?.area}
                    />
                  </>
                )}
            </article>
          ) : (
            <span>resource niet gevonden..</span>
          )}
        </section>

        {shouldHaveSideColumn ? (
          <aside className="resource-detail-side-column">
            <div className="aside--content">
              {voteLink ? (
                <div className="resource-detail-side-section resource-detail-vote-link">
                  <Spacer size={2} />
                  {!!voteLinkTitle && (
                    <>
                      <Heading level={hSub} appearance="utrecht-heading-4">
                        {voteLinkTitle}
                      </Heading>
                      <Spacer size={0.5} />
                    </>
                  )}
                  <ButtonLink
                    appearance="primary-action-button"
                    className="resource-detail-vote-link-button"
                    href={voteLink}>
                    <Icon icon="ri-external-link-line" iconOnly />
                    {voteLinkButtonText || 'Ga naar de stempagina'}
                  </ButtonLink>
                  <Spacer size={1} />
                </div>
              ) : null}

              {displayLikes ? (
                <>
                  <Likes
                    {...props}
                    {...props.likeWidget}
                    disabled={!canLike}
                    titleHeadingLevel={hSub}
                  />
                  <Spacer size={1} />
                </>
              ) : null}

              {displayStatus ? (
                <div className="resource-detail-side-section">
                  <Spacer size={1} />
                  <Heading level={hSub} appearance="utrecht-heading-4">
                    Status
                  </Heading>
                  <Spacer size={0.5} />
                  <div className="resource-detail-pil-list-content" role="list">
                    {statuses?.map((s: { name: string }) => (
                      <Pill
                        key={s.name}
                        role="listitem"
                        light
                        rounded
                        text={s.name}></Pill>
                    ))}
                  </div>

                  <Spacer size={2} />
                </div>
              ) : null}

              {displayTags ? (
                <div className="resource-detail-side-section">
                  <Heading level={hSub} appearance="utrecht-heading-4">
                    Tags
                  </Heading>

                  <Spacer size={0.5} />
                  <div className="resource-detail-pil-list-content" role="list">
                    {(() => {
                      type TagItem = {
                        type: string;
                        name: string;
                        seqnr?: number;
                      };
                      const sortBySeqnr = (
                        a: { seqnr?: number },
                        b: { seqnr?: number }
                      ) => {
                        if (a.seqnr === undefined || a.seqnr === null) return 1;
                        if (b.seqnr === undefined || b.seqnr === null)
                          return -1;
                        return a.seqnr - b.seqnr;
                      };

                      const visibleTags = (
                        (resource.tags as Array<TagItem>) || []
                      ).filter((t) => t.type !== 'status');

                      // Collapse: when the resource holds every tag of the
                      // configured type, show a single label pill instead.
                      const tagsOfCollapseType = visibleTags.filter(
                        (t) => t.type === collapseTagType
                      );
                      const shouldCollapse =
                        !!collapseTagType &&
                        !!resolvedCollapseLabel &&
                        Array.isArray(collapseTags) &&
                        collapseTags.length > 0 &&
                        tagsOfCollapseType.length === collapseTags.length;

                      if (shouldCollapse) {
                        const collapsed = tagsOfCollapseType.sort(sortBySeqnr);
                        const remaining = visibleTags
                          .filter((t) => t.type !== collapseTagType)
                          .sort(sortBySeqnr);
                        return (
                          <>
                            <CollapsibleTagGroup
                              label={resolvedCollapseLabel}
                              tags={collapsed}
                            />
                            {remaining.map((t, index) => (
                              <Pill
                                key={`${t.name}-${index}`}
                                role="listitem"
                                text={t.name}
                              />
                            ))}
                          </>
                        );
                      }

                      return visibleTags
                        .sort(sortBySeqnr)
                        .map((t, index) => (
                          <Pill
                            key={`${t.name}-${index}`}
                            role="listitem"
                            text={t.name}
                          />
                        ));
                    })()}
                  </div>
                  <Spacer size={2} />
                </div>
              ) : null}

              {displaySocials ? (
                <div className="resource-detail-side-section">
                  <ShareLinks
                    title={'Deel dit'}
                    selectedSocialShareOptions={selectedSocialShareOptions}
                  />
                </div>
              ) : null}
            </div>
            {!!displayDocuments &&
              !!resource &&
              Array.isArray(resource.documents) &&
              resource.documents.length > 0 && (
                <div className="aside--content">
                  <Spacer size={2} />
                  <div className="document-download-container">
                    {!!documentsTitle && (
                      <Heading level={hSection} appearance="utrecht-heading-4">
                        {documentsTitle}
                      </Heading>
                    )}
                    {!!documentsDesc && <Paragraph>{documentsDesc}</Paragraph>}
                    <ButtonGroup>
                      {resource.documents?.map(
                        (document: DocumentType, index: number) => (
                          <ButtonLink
                            appearance="primary-action-button"
                            className="osc counter-container"
                            download
                            href={document.url}
                            key={index}>
                            <Icon icon="ri-download-2-fill" iconOnly />
                            {formatDocumentLabel(
                              document.name,
                              document.url,
                              document.size
                            )}
                          </ButtonLink>
                        )
                      )}
                    </ButtonGroup>
                  </div>
                </div>
              )}
          </aside>
        ) : null}
      </div>

      {!displayDeleteEditButtonOnTop && <GroupButtonDeleteEdit />}

      {props.relatedResources?.display ? (
        <RelatedResources
          {...props.relatedResources}
          projectId={props.projectId}
          resourceId={resource?.id ? String(resource.id) : undefined}
          api={props.api}
          headingLevel={hSection}
          itemHeadingLevel={hSub}
        />
      ) : null}

      {props.contactBlock?.display ? (
        <ContactBlock
          {...props.contactBlock}
          privacyConsent={props.privacyConsent}
          projectId={props.projectId}
          resourceId={resource?.id ? String(resource.id) : undefined}
          api={props.api}
          login={props.login}
          headingLevel={hSection}
          currentUserProps={props}
          ownerId={resource?.userId}
          availableHandlers={props.pluginCapabilities?.contactHandlers}
        />
      ) : null}

      <Spacer size={2} />

      {Array.isArray(useSentiments) && useSentiments?.length ? (
        <section className="resource-detail-comments-container">
          <Comments
            {...props}
            key={refreshComments ? 'refresh1' : 'no-refresh1'}
            setRefreshComments={setRefreshComments}
            resourceId={resourceId || ''}
            title={props.commentsWidget?.title}
            emptyListText={props.commentsWidget?.emptyListText}
            formIntro={props.commentsWidget?.formIntro}
            placeholder={props.commentsWidget?.placeholder}
            loginText={props.commentsWidget?.loginText}
            closedText={props.commentsWidget?.closedText}
            itemsPerPage={props.commentsWidget?.itemsPerPage}
            displayPagination={props.commentsWidget?.displayPagination}
            confirmation={props.commentsWidget?.confirmation}
            overwriteEmailAddress={props.commentsWidget?.overwriteEmailAddress}
            confirmationReplies={props.commentsWidget?.confirmationReplies}
            extraFieldsTagGroups={props.commentsWidget?.extraFieldsTagGroups}
            defaultTags={props.commentsWidget?.defaultTags}
            includeOrExclude={props.commentsWidget?.includeOrExclude}
            onlyIncludeOrExcludeTagIds={
              props.commentsWidget?.onlyIncludeOrExcludeTagIds
            }
            displaySearchBar={props.commentsWidget?.displaySearchBar}
            variant={props.commentsWidget?.variant}
            extraReplyButton={props.commentsWidget?.extraReplyButton}
            defaultSorting={props.commentsWidget?.defaultSorting}
            sorting={props.commentsWidget?.sorting}
            sentiment={useSentiments[0]}
          />
          {useSentiments?.length > 1 && (
            <Comments
              {...props}
              key={refreshComments ? 'refresh2' : 'no-refresh2'}
              setRefreshComments={setRefreshComments}
              resourceId={resourceId || ''}
              title={props.commentsWidget_multiple?.title}
              emptyListText={props.commentsWidget_multiple?.emptyListText}
              formIntro={props.commentsWidget_multiple?.formIntro}
              placeholder={props.commentsWidget_multiple?.placeholder}
              loginText={props.commentsWidget_multiple?.loginText}
              closedText={props.commentsWidget_multiple?.closedText}
              itemsPerPage={props.commentsWidget?.itemsPerPage}
              displayPagination={props.commentsWidget?.displayPagination}
              confirmation={props.commentsWidget?.confirmation}
              overwriteEmailAddress={
                props.commentsWidget?.overwriteEmailAddress
              }
              confirmationReplies={props.commentsWidget?.confirmationReplies}
              extraFieldsTagGroups={props.commentsWidget?.extraFieldsTagGroups}
              defaultTags={props.commentsWidget?.defaultTags}
              includeOrExclude={props.commentsWidget?.includeOrExclude}
              onlyIncludeOrExcludeTagIds={
                props.commentsWidget?.onlyIncludeOrExcludeTagIds
              }
              displaySearchBar={props.commentsWidget?.displaySearchBar}
              variant={props.commentsWidget?.variant}
              extraReplyButton={props.commentsWidget?.extraReplyButton}
              sorting={props.commentsWidget?.sorting}
              sentiment={useSentiments[1]}
            />
          )}
        </section>
      ) : null}
    </section>
  );
}

ResourceDetail.loadWidget = loadWidget;
export { ResourceDetail };
