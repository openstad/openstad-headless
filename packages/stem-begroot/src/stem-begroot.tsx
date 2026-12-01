//@ts-ignore D.type def missing, will disappear when datastore is ts
import DataStore from '@openstad-headless/data-store/src';
import { canLikeResource, hasRole } from '@openstad-headless/lib';
import { loadWidget } from '@openstad-headless/lib/load-widget';
import {
  RESOURCE_VOTE_LINK_PARAM,
  getResourceIdFromVoteLink,
} from '@openstad-headless/lib/resource-vote-link';
import { sanitizeHtml } from '@openstad-headless/lib/sanitize';
import type { BaseProps, ProjectSettingProps } from '@openstad-headless/types';
import {
  LoginDialog,
  Paginator,
  Spacer,
  Stepper,
  fireConfetti,
  headingLevels,
  loginDialogTexts,
} from '@openstad-headless/ui/src';
import { Filters } from '@openstad-headless/ui/src/stem-begroot-and-resource-overview/filter';
import '@utrecht/component-library-css';
import {
  Button,
  ButtonLink,
  Heading,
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

import NotificationProvider from '../../lib/NotificationProvider/notification-provider';
import NotificationService from '../../lib/NotificationProvider/notification-service';
import { BudgetUsedList } from './reuseables/used-budget-component';
import { VoteLinkBanner, VoteLinkResult } from './reuseables/vote-link-banner';
import './stem-begroot.css';
import { StemBegrootBudgetList } from './step-1/begroot-budget-list/stem-begroot-budget-list';
import { StemBegrootResourceDetailDialog } from './step-1/begroot-detail-dialog/stem-begroot-detail-dialog';
import { StemBegrootResourceList } from './step-1/begroot-resource-list/stem-begroot-resource-list';
import { BegrotenSelectedOverview } from './step-2/selected-overview';
import { Step3 } from './step-3';
import { Step3Success } from './step-3-success';
import { Step4 } from './step-4';
import {
  decideVoteLinkOutcome,
  removeVoteLinkParamFromUrl,
} from './utils/resource-vote-link';
import { createSelectedResourcesStorage } from './utils/selected-resources-storage';
import { buildTagGroups } from './utils/tag-groups';
import { createVoteCompletedStorage } from './utils/vote-completed-storage';
import { createVotePendingStorage } from './utils/vote-pending-storage';

type TagTypeSingle = {
  min: number;
  max: number;
  current: number;
  selectedResources: Array<any>;
};

export type TagType = {
  [key: string]: TagTypeSingle;
};

export type StemBegrootWidgetProps = BaseProps &
  ProjectSettingProps & {
    step0?: string;
    step1?: string;
    step2?: string;
    step3?: string;
    step3success?: string;
    voteMessage?: string;
    thankMessage?: string;
    showNewsletterButton: boolean;
    notEnoughBudgetText?: string;
    displayPagination?: boolean;
    displayRanking: boolean;
    displayPriceLabel: boolean;
    showVoteCount: boolean;
    showOriginalResource?: boolean;
    originalResourceUrl?: string;
    originalResourceText?: string;
    displayTitle?: boolean;
    displaySummary?: boolean;
    displayDescription?: boolean;
    clickableImage?: boolean;
    displayTagFilters?: boolean;
    tagGroups?: Array<{ type: string; label?: string; multiple: boolean }>;
    defaultSorting?: string;
    sorting?: Array<{ label: string; value: string }>;
    displaySorting?: boolean;
    displaySearch?: boolean;
    displaySearchText?: boolean;
    textActiveSearch?: string;
    itemsPerPage?: number;
    onlyIncludeTagIds: string;
    onlyIncludeStatusIds?: string;
    resourceListColumns?: number;
    headingLevel?: number;
    showInfoMenu?: boolean;
    isSimpleView?: boolean;
    step1Title: string;
    resourceCardTitle: string;
    step2Title: string;
    stemCodeTitle: string;
    stemCodeTitleSuccess: string;
    newsLetterTitle: string;
    newsLetterLink: string;
    panelTitle?: string;
    budgetChosenTitle?: string;
    budgetRemainingTitle?: string;
    resetText?: string;
    applyText?: string;
    searchLabel?: string;
    displaySearchHint?: boolean;
    searchHint?: string;
    displaySearchPlaceholder?: boolean;
    searchPlaceholder?: string;
    step1Tab?: string;
    step2Tab?: string;
    step3Tab?: string;
    step4Tab?: string;
    tagTypeSelector?: string;
    tagTypeTag?: string;
    overviewTitle?: string;
    step3Title?: string;
    tagTypeTagGroup?: Array<string>;
    hideTagsForResources?: boolean;
    hideReadMore?: boolean;
    scrollWhenMaxReached?: boolean;
    step1Delete?: string;
    step1Add?: string;
    step1MaxText?: string;
    filterBehavior?: string;
    voteAfterLoggingIn?: boolean;
    displayModBreak?: boolean;
    randomSortRotationMs?: number;
    showConfetti?: boolean;
    enableResourceVoteLink?: boolean;
    showMinResourcesRemaining?: boolean;
    minResourcesRemainingTitle?: string;
  };

function StemBegroot({
  notEnoughBudgetText = 'Niet genoeg budget',
  onlyIncludeTagIds = '',
  onlyIncludeStatusIds = '',
  resourceListColumns = 3,
  headingLevel = 2,
  step1Tab = '',
  step2Tab = '',
  step3Tab = '',
  step4Tab = '',
  step0 = '',
  overviewTitle = '',
  step3Title = '',
  hideTagsForResources = false,
  hideReadMore = false,
  scrollWhenMaxReached = false,
  step1Delete = 'Verwijder',
  step1Add = 'Voeg toe',
  step1MaxText = '',
  filterBehavior = 'or',
  voteAfterLoggingIn = false,
  displayModBreak = false,
  ...props
}: StemBegrootWidgetProps) {
  // ponytail: widget staat onder de <h1> van de CMS-pagina → nooit zelf een h1;
  // sub-secties volgen de titel zodat er geen niveau wordt overgeslagen (1.3.1)
  const [hTitle, hSection] = headingLevels(headingLevel);

  // Initialize storage instances with project ID
  const votePendingStorage = React.useMemo(
    () => createVotePendingStorage(props.projectId),
    [props.projectId]
  );

  const selectedResourcesStorage = React.useMemo(
    () => createSelectedResourcesStorage(props.projectId),
    [props.projectId]
  );

  const voteCompletedStorage = React.useMemo(
    () => createVoteCompletedStorage(props.projectId),
    [props.projectId]
  );

  const datastore = new DataStore({
    projectId: props.projectId,
    api: props.api,
  });

  const { data: allTags = [] } = datastore.useTags({
    projectId: props.projectId,
    type: '',
  });

  async function fetchResourcesByIds(
    ids: number[],
    filters: { tags?: number[]; statuses?: number[] } = {}
  ): Promise<any[]> {
    if (!ids.length || !props.api?.url) return [];
    const params = new URLSearchParams();
    ids.forEach((id) => params.append('ids', String(id)));
    (filters.tags || []).forEach((id) => params.append('tags', String(id)));
    (filters.statuses || []).forEach((id) =>
      params.append('statuses', String(id))
    );
    params.append('noPagination', 'true');
    params.append('includeTags', '1');
    try {
      const response = await fetch(
        `${props.api.url}/api/project/${props.projectId}/resource?${params.toString()}`
      );
      if (!response.ok) return [];
      const data = await response.json();
      return data?.records || data || [];
    } catch {
      return [];
    }
  }

  const [pendingVoteFetched, setPendingVoteFetched] = useState<boolean>(false);

  const url = new URL(window.location.href);
  const pendingUuidFromUrl = url.searchParams.get('pendingBudgetVote');
  let hasToRestoreVotesFromServer = pendingUuidFromUrl !== null;

  // Restore pending-budget-vote from server if UUID is in URL
  useEffect(() => {
    if (pendingVoteFetched) return;

    async function restoreFromServer(uuid: string) {
      try {
        if (!uuid) return;

        setPendingVoteFetched(true);

        if (!props.api || !props.api.url) return;

        let apiUrl = `${props.api.url}/api/pending-budget-vote/${uuid}`;

        const pendingBudgetVote = await fetch(apiUrl, {
          headers: {
            'Content-Type': 'application/json',
          },
        });

        // Remove pendingBudgetVote from URL
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('pendingBudgetVote');
        window.history.replaceState({}, document.title, cleanUrl.toString());
        hasToRestoreVotesFromServer = false;

        if (!pendingBudgetVote.ok || !pendingBudgetVote) {
          console.error(
            `[stem-begroot] pending vote fetch failed: uuid=${uuid} status=${pendingBudgetVote.status}`
          );
          return;
        }

        const pendingBudgetVoteData = await pendingBudgetVote.json();

        if (!pendingBudgetVoteData || !pendingBudgetVoteData.data) {
          console.error(
            `[stem-begroot] pending vote empty response: uuid=${uuid}`
          );
          return;
        }

        const { data } = pendingBudgetVoteData;
        const pendingCount = data ? Object.keys(data).length : 0;
        console.log(
          `[stem-begroot] pending vote restored: uuid=${uuid} resources=${pendingCount}`
        );

        if (
          props.votes.voteType === 'countPerTag' ||
          props.votes.voteType === 'budgetingPerTag'
        ) {
          votePendingStorage.setVotePendingPerTag(data as any);
        } else {
          votePendingStorage.setVotePending(data as any);
        }
      } catch (e: any) {
        console.error(
          `[stem-begroot] pending vote restore failed: uuid=${uuid} error=${e?.message}`
        );
      }
    }

    if (pendingUuidFromUrl) {
      restoreFromServer(pendingUuidFromUrl);
      return;
    }

    const localPending =
      props.votes.voteType === 'countPerTag' ||
      props.votes.voteType === 'budgetingPerTag'
        ? votePendingStorage.getVotePendingPerTag()
        : votePendingStorage.getVotePending();

    if (localPending) {
      setPendingVoteFetched(true);
    }
  }, [datastore, props.votes.voteType, votePendingStorage]);

  const startingStep =
    props?.votes?.voteType === 'countPerTag' ||
    props?.votes?.voteType === 'budgetingPerTag'
      ? -1
      : 0;

  const [openDetailDialog, setOpenDetailDialog] = React.useState(false);
  const [resourceDetailIndex, setResourceDetailIndex] = useState<number>(0);
  const [currentStep, setCurrentStep] = useState<number>(startingStep);
  const [lastStep, setLastStep] = useState<number>(0);
  const { data: currentUser } = datastore.useCurrentUser({ ...props });
  const { requireLogin, dialogProps } = datastore.useLoginFlow(props);
  const [navAfterLogin, setNavAfterLogin] = useState<boolean>();
  // const [shouldReloadSelectedResources, setReloadSelectedResources] =
  //   useState<boolean>(false);

  const [activeTagTab, setActiveTagTab] = useState<string>('');
  const [visitedTagTabs, setVisitedTagTabs] = useState<Array<string>>([]);
  const submitInProgressRef = React.useRef(false);

  const stringToArray = (str: string) => {
    return str
      .trim()
      .split(',')
      .filter((t) => t && !isNaN(+t.trim()))
      .map((t) => Number.parseInt(t));
  };

  const tagIdsToLimitResourcesTo = stringToArray(onlyIncludeTagIds);
  const statusIdsToLimitResourcesTo = stringToArray(onlyIncludeStatusIds);

  const urlParams = new URLSearchParams(window.location.search);
  const urlTagIds = urlParams.get('tagIds');
  const urlStatusIds = urlParams.get('statusIds');

  const urlTagIdsArray = urlTagIds ? stringToArray(urlTagIds) : undefined;
  const urlStatusIdsArray = urlStatusIds
    ? stringToArray(urlStatusIds)
    : undefined;

  const initTags =
    urlTagIdsArray && urlTagIdsArray.length > 0
      ? urlTagIdsArray
      : tagIdsToLimitResourcesTo || [];
  const initStatuses =
    urlStatusIdsArray && urlStatusIdsArray.length > 0
      ? urlStatusIdsArray
      : statusIdsToLimitResourcesTo || [];

  const prefilterTagObj =
    urlTagIdsArray && allTags
      ? allTags.filter((tag: { id: number }) => urlTagIdsArray.includes(tag.id))
      : [];

  const [tagCounter, setTagCounter] = useState<Array<TagType>>([]);

  const [tags, setTags] = useState<number[]>(initTags);
  const [userSelectedTags, setUserSelectedTags] = useState<number[]>(
    urlTagIdsArray || []
  );

  const [sort, setSort] = useState<string | undefined>(
    props.defaultSorting || undefined
  );
  const [search, setSearch] = useState<string | undefined>();
  const [page, setPage] = useState<number>(0);
  const [itemsPerPage, setPageSize] = useState<number>(
    props.itemsPerPage || 10
  );

  // Resolve activeTagTab to tag IDs for the API
  const isPerTagVoting =
    props?.votes?.voteType === 'countPerTag' ||
    props?.votes?.voteType === 'budgetingPerTag';

  const activeTabTagIds = useMemo(() => {
    if (!isPerTagVoting || !activeTagTab) return [];
    const typeSelector = props.tagTypeSelector || 'tag';
    if (typeSelector === 'tag') {
      return allTags
        .filter((tag: { name: string }) => tag.name === activeTagTab)
        .map((tag: { id: number }) => tag.id);
    } else {
      return allTags
        .filter((tag: { type: string }) => tag.type === activeTagTab)
        .map((tag: { id: number }) => tag.id);
    }
  }, [isPerTagVoting, activeTagTab, allTags, props.tagTypeSelector]);

  const apiTags = useMemo(() => {
    if (isPerTagVoting && activeTabTagIds.length > 0) {
      return activeTabTagIds;
    }
    return tags;
  }, [tags, activeTabTagIds, isPerTagVoting]);

  const apiTagGroups = useMemo(
    () =>
      buildTagGroups({
        allTags,
        selectedTagIds: userSelectedTags,
        filterBehavior,
        perTagTabActive: isPerTagVoting && activeTabTagIds.length > 0,
      }),
    [allTags, userSelectedTags, filterBehavior, isPerTagVoting, activeTabTagIds]
  );

  const flatApiTags = apiTagGroups.length > 0 ? [] : apiTags;

  const {
    data: resources,
    isLoading,
    submitVotes,
  } = datastore.useResources({
    projectId: props.projectId,
    tags: flatApiTags,
    tagGroups: apiTagGroups,
    statuses: initStatuses,
    sort,
    search,
    page,
    pageSize: itemsPerPage,
    randomSortRotationMs: props.randomSortRotationMs,
  });

  // Replace with type when available from datastore
  // Initialize from storage if available
  const [selectedResources, setSelectedResources] = useState<any[]>(() => {
    const stored = selectedResourcesStorage.getSelectedResources();
    return stored || [];
  });

  const selectedBudgets: Array<number> = (() => {
    if (props.votes.voteType === 'budgetingPerTag') {
      const activeTag = tagCounter.find((tagObj) => tagObj[activeTagTab]);
      if (!activeTag) return [];

      return activeTag[activeTagTab].selectedResources.map(
        (r) => r.budget || 0
      );
    }

    return selectedResources.map((r) => r.budget || 0);
  })();

  const budgetUsed = (() => {
    if (props.votes.voteType === 'budgetingPerTag') {
      const activeTag = tagCounter.find((tagObj) => tagObj[activeTagTab]);
      return activeTag ? activeTag[activeTagTab].current : 0;
    }

    return selectedResources.reduce(
      (total, resource) => total + resource.budget,
      0
    );
  })();

  const usedBudgetList = (
    <BudgetUsedList
      budgetUsed={budgetUsed}
      maxBudget={props.votes.maxBudget}
      selectedBudgets={selectedBudgets}
    />
  );

  const notifyVoteMessage = (message: string, isError: boolean = false) => {
    if (isError) {
      NotificationService.addNotification(message, 'error');
    }
  };

  const isAllowedToVote =
    props.votes.requiredUserRole &&
    hasRole(currentUser, props.votes.requiredUserRole);

  // Save selectedResources to storage whenever they change
  useEffect(() => {
    if (
      props.votes.voteType !== 'countPerTag' &&
      props.votes.voteType !== 'budgetingPerTag'
    ) {
      selectedResourcesStorage.setSelectedResources(selectedResources);
    }
  }, [selectedResources, selectedResourcesStorage, props.votes.voteType]);

  const voteLinkEnabled = !!props.enableResourceVoteLink && !isPerTagVoting;
  const [voteLinkResult, setVoteLinkResult] = useState<VoteLinkResult | null>(
    null
  );
  const voteLinkHandledRef = useRef(false);
  const currentStepRef = useRef(currentStep);
  currentStepRef.current = currentStep;
  const selectedResourcesRef = useRef(selectedResources);
  selectedResourcesRef.current = selectedResources;

  useEffect(() => {
    if (!voteLinkEnabled || voteLinkHandledRef.current) return;
    if (pendingUuidFromUrl) return;

    const resourceId = getResourceIdFromVoteLink(window.location.search);
    if (!resourceId) return;

    voteLinkHandledRef.current = true;
    // So a reload or the login redirect doesn't re-add a resource the voter removed.
    removeVoteLinkParamFromUrl(RESOURCE_VOTE_LINK_PARAM);

    fetchResourcesByIds([resourceId], {
      tags: tagIdsToLimitResourcesTo,
      statuses: statusIdsToLimitResourcesTo,
    }).then((records) => {
      if (currentStepRef.current !== 0) return;

      const resource =
        records.find((r: { id: number }) => r.id === resourceId) || null;
      const outcome = decideVoteLinkOutcome({
        resource,
        selectedResources: selectedResourcesRef.current,
        voteType: props.votes.voteType,
        maxBudget: props.votes.maxBudget,
        maxResources: props.votes.maxResources,
      });

      if (outcome === 'added' && resource) {
        console.log(
          `[stem-begroot] stemlink: resource=${resourceId} added to selection`
        );
        votePendingStorage.clearAllVotePending();
        selectedResourcesStorage.clearSelectedResources();
        setSelectedResources((prev) =>
          prev.some((r) => r.id === resource.id) ? prev : [...prev, resource]
        );
      }

      setVoteLinkResult({ outcome, resource });
    });
  }, [voteLinkEnabled]);

  useEffect(() => {
    if (props.isSimpleView && currentStep === 1 && lastStep > currentStep) {
      setCurrentStep(0); // Skip step 2
    } else if (
      props.isSimpleView &&
      currentStep === 1 &&
      lastStep < currentStep
    ) {
      setCurrentStep(2); // Skip step 2
    }

    if (currentStep !== lastStep) {
      setLastStep(currentStep);
    }
  }, [props.isSimpleView, currentStep]);

  // Check the pending state and if there are any resources, hint to  update the selected items
  useEffect(() => {
    if (
      props.votes.voteType === 'countPerTag' ||
      props.votes.voteType === 'budgetingPerTag'
    ) {
      const pendingPerTag = votePendingStorage.getVotePendingPerTag();

      if (pendingPerTag) {
        const allPendingIds: number[] = [];
        Object.values(pendingPerTag).forEach((tagData: any) => {
          if (tagData && typeof tagData === 'object') {
            Object.keys(tagData).forEach((id) =>
              allPendingIds.push(Number(id))
            );
          }
        });

        const matchedIds = new Set(
          (resources?.records || [])
            .filter((r: any) => allPendingIds.includes(r.id))
            .map((r: any) => r.id)
        );
        const missingIds = allPendingIds.filter((id) => !matchedIds.has(id));

        const applyTagCounter = (allResources: any[]) => {
          setTagCounter((prevTagCounter) =>
            prevTagCounter.map((tagObj) => {
              const tagName = Object.keys(tagObj)[0];
              if (pendingPerTag[tagName]) {
                const selectedResourceIds = Object.keys(
                  pendingPerTag[tagName]
                ).map(Number);

                const resourcesThatArePending: Array<any> =
                  allResources.filter((r: any) =>
                    selectedResourceIds.includes(r.id)
                  ) || [];

                const currentCount =
                  props.votes.voteType === 'budgetingPerTag'
                    ? resourcesThatArePending.reduce(
                        (total, r) => total + r.budget,
                        0
                      )
                    : resourcesThatArePending.length;

                return {
                  [tagName]: {
                    ...tagObj[tagName],
                    selectedResources: resourcesThatArePending,
                    current: currentCount,
                  },
                };
              }

              return tagObj;
            })
          );
        };

        if (missingIds.length > 0) {
          console.warn(
            `[stem-begroot] selection mismatch: pending=${allPendingIds.length} matched=${matchedIds.size} pageSize=${resources?.records?.length}, fetching ${missingIds.length} missing`
          );
          fetchResourcesByIds(missingIds).then((fetched) => {
            const allResources = [...(resources?.records || []), ...fetched];
            applyTagCounter(allResources);
          });
        } else {
          applyTagCounter(resources?.records || []);
        }
      }
    } else {
      const pending = votePendingStorage.getVotePending();
      if (
        pending &&
        resources?.records?.length > 0 &&
        selectedResources.length === 0
      ) {
        const pendingIds = Object.keys(pending).map(Number);
        const matched = resources?.records?.filter((r: any) => pending[r.id]);

        if (pendingIds.length !== matched.length) {
          const missingIds = pendingIds.filter(
            (id) => !matched.find((r: any) => r.id === id)
          );
          console.warn(
            `[stem-begroot] selection mismatch: pending=${pendingIds.length} matched=${matched.length} pageSize=${resources?.records?.length}, fetching ${missingIds.length} missing`
          );
          fetchResourcesByIds(missingIds).then((fetched) => {
            setSelectedResources([...matched, ...fetched]);
          });
        } else {
          setSelectedResources(matched);
        }
      }
    }
  }, [resources?.records, votePendingStorage]);

  // Force the logged in user to skip step 2: first time entering 'stemcode'
  useEffect(() => {
    const pending =
      props.votes.voteType === 'countPerTag' ||
      props.votes.voteType === 'budgetingPerTag'
        ? votePendingStorage.getVotePendingPerTag()
        : votePendingStorage.getVotePending();

    if (!pending || !isAllowedToVote) return;

    const hasPendingSelection =
      props.votes.voteType === 'countPerTag' ||
      props.votes.voteType === 'budgetingPerTag'
        ? tagCounter.some((tagObj) => {
            const tagName = Object.keys(tagObj)[0];
            const selectedForTag = tagObj[tagName]?.selectedResources || [];
            return selectedForTag.length > 0;
          })
        : selectedResources.length > 0;

    if (!voteAfterLoggingIn) {
      if (currentStep < 3) {
        setCurrentStep(3);
      }
      return;
    }

    // wait for votes from server to be retrieved before continuing to vote
    if (hasPendingSelection && hasToRestoreVotesFromServer) {
      if (currentStep < 3) {
        setCurrentStep(3);
      }
      return;
    }

    if (
      !hasToRestoreVotesFromServer &&
      hasPendingSelection &&
      currentStep < 4
    ) {
      // Show in-progress state while submitting and only advance on successful submit
      if (currentStep < 3) {
        setCurrentStep(3);
      }
      void (async () => {
        console.log(
          `[stem-begroot] auto-submit triggered: selectedResources=${selectedResources.length}`
        );
        const submitted = await submitVoteAndCleanup();
        if (submitted) {
          await moveToStep4AndLogout();
        }
      })();
    }
  }, [
    currentUser,
    currentStep,
    selectedResources,
    tagCounter,
    isAllowedToVote,
    voteAfterLoggingIn,
    props.votes.voteType,
    votePendingStorage,
    hasToRestoreVotesFromServer,
  ]);

  async function submitVoteAndCleanup() {
    let submitted = false;
    try {
      if (submitInProgressRef.current) {
        return false;
      }
      submitInProgressRef.current = true;

      if (
        props.votes.voteType === 'countPerTag' ||
        props.votes.voteType === 'budgetingPerTag'
      ) {
        let allResourcesToVote: any[] = [];

        for (const tagObj of tagCounter) {
          const tagName = Object.keys(tagObj)[0];
          const resourcesToVote = tagObj[tagName].selectedResources || [];
          allResourcesToVote = allResourcesToVote.concat(resourcesToVote);
        }

        const uniqueResourcesToVote = Array.from(
          new Set(allResourcesToVote.map((r) => r.id))
        ).map((id) => allResourcesToVote.find((r) => r.id === id));

        if (uniqueResourcesToVote.length > 0) {
          votePendingStorage.clearVotePendingPerTag();

          await doVote(uniqueResourcesToVote);
          submitted = true;
          console.log(
            `[stem-begroot] vote submitted: resources=${uniqueResourcesToVote.length} type=perTag`
          );
          votePendingStorage.clearVotePendingPerTag();
          selectedResourcesStorage.clearSelectedResources();
          setSelectedResources([]);
        }
      } else {
        if (selectedResources.length > 0) {
          votePendingStorage.clearVotePending();
          await doVote(selectedResources);
          console.log(
            `[stem-begroot] vote submitted: resources=${selectedResources.length}`
          );
          selectedResourcesStorage.clearSelectedResources();
          setSelectedResources([]);
          submitted = true;
        }
      }
    } catch (err: any) {
      console.error(`[stem-begroot] vote failed: error=${err?.message}`);
      notifyVoteMessage(err.message, true);
    } finally {
      submitInProgressRef.current = false;
    }
    return submitted;
  }

  async function prepareForVote(
    e: React.MouseEvent<HTMLElement, MouseEvent> | null
  ) {
    if (e) e.stopPropagation();

    if (
      props.votes.voteType !== 'countPerTag' &&
      props.votes.voteType !== 'budgetingPerTag'
    ) {
      const resourcesToVoteFor: { [key: string]: any } = {};
      (selectedResources.length ? selectedResources : []).forEach(
        (resource: any) => {
          resourcesToVoteFor[resource.id] = 'yes';
        }
      );
      votePendingStorage.setVotePending(resourcesToVoteFor);
    } else {
      const resourcesToVoteForPerTag: {
        [tag: string]: { [key: string]: any };
      } = {};

      tagCounter.forEach((tagObj) => {
        const tagName = Object.keys(tagObj)[0];
        const selectedResourcesForTag = tagObj[tagName].selectedResources;

        resourcesToVoteForPerTag[tagName] = {};
        selectedResourcesForTag.forEach((resource: any) => {
          resourcesToVoteForPerTag[tagName][resource.id] = 'yes';
        });
      });

      votePendingStorage.setVotePendingPerTag(resourcesToVoteForPerTag);
      votePendingStorage.setVotePendingPerTag(resourcesToVoteForPerTag);
    }
  }

  async function doVote(resources: Array<any>) {
    if (!props.votes.isActive) {
      throw new Error('Stemmen is niet actief!');
    }

    if (resources.length > 0) {
      const recordsToLike = resources.map(
        (r: { id: string; opinion: string }) => ({
          resourceId: r.id,
          opinion: 'yes',
        })
      );
      return await submitVotes(recordsToLike);
    }
  }

  const isInSelected = (resource: { id: number }) => {
    if (
      props.votes.voteType === 'countPerTag' ||
      props.votes.voteType === 'budgetingPerTag'
    ) {
      const activeTag = tagCounter.find((tagObj) => tagObj[activeTagTab]);
      if (!activeTag) return false;

      return activeTag[activeTagTab].selectedResources.some(
        (res) => res.id === resource.id
      );
    }

    return selectedResources.some((r) => r.id === resource.id);
  };

  const getOriginalResourceUrl = (resource: {
    extraData: { originalId: number | string };
  }) => {
    return props.showOriginalResource &&
      props.originalResourceUrl &&
      resource.extraData?.originalId
      ? props.originalResourceUrl.includes('[id]')
        ? props.originalResourceUrl.replace(
            '[id]',
            `${resource.extraData?.originalId}`
          )
        : `${props.originalResourceUrl}/${resource.extraData?.originalId}`
      : null;
  };

  const canVoteByStatus = (resource: {
    statuses?: Array<{ extraFunctionality?: { canLike?: boolean } }>;
  }) => {
    return canLikeResource(resource);
  };

  const getOriginalResourceUrlText = () => {
    if (props.originalResourceText) return props.originalResourceText;

    return 'Bekijk het originele ingediende plan';
  };

  // For now only support budgeting and count
  const resourceSelectable = (resource: {
    id: number;
    budget: number;
    statuses?: Array<{ extraFunctionality?: { canLike?: boolean } }>;
  }) => {
    if (!canVoteByStatus(resource)) {
      return isInSelected(resource);
    }

    if (
      props.votes.voteType === 'countPerTag' ||
      props.votes.voteType === 'budgetingPerTag'
    ) {
      const activeTag = tagCounter.find((tagObj) => tagObj[activeTagTab]);
      if (!activeTag) return false;

      if (
        activeTag[activeTagTab].selectedResources.some(
          (r) => r.id === resource.id
        )
      ) {
        return true;
      }

      if (props.votes.voteType === 'countPerTag') {
        return activeTag[activeTagTab].current < activeTag[activeTagTab].max;
      } else if (props.votes.voteType === 'budgetingPerTag') {
        return (
          activeTag[activeTagTab].current + resource.budget <=
          activeTag[activeTagTab].max
        );
      }
    }

    if (props.votes.voteType === 'budgeting') {
      return (
        isInSelected(resource) ||
        (!isInSelected(resource) &&
          resource.budget <= props.votes.maxBudget - budgetUsed)
      );
    }
    return (
      isInSelected(resource) ||
      (!isInSelected(resource) &&
        (props.votes.maxResources || 0) > selectedResources.length)
    );
  };

  const createItemBtnString = (resource: { id: number; budget: number }) => {
    if (
      props.votes.voteType === 'countPerTag' ||
      props.votes.voteType === 'budgetingPerTag'
    ) {
      const activeTag = tagCounter.find((tagObj) => tagObj[activeTagTab]);
      if (!activeTag) return '';

      if (
        activeTag[activeTagTab].selectedResources.some(
          (r) => r.id === resource.id
        )
      ) {
        return step1Delete || 'Verwijder';
      }

      if (props.votes.voteType === 'countPerTag') {
        return !(activeTag[activeTagTab].current < activeTag[activeTagTab].max)
          ? notEnoughBudgetText
          : step1Add || 'Voeg toe';
      } else if (props.votes.voteType === 'budgetingPerTag') {
        return !(
          activeTag[activeTagTab].current + resource.budget <=
          activeTag[activeTagTab].max
        )
          ? notEnoughBudgetText
          : step1Add || 'Voeg toe';
      }
      return '';
    }

    if (props.votes.voteType === 'budgeting') {
      return !isInSelected(resource) &&
        !(resource.budget <= props.votes.maxBudget - budgetUsed)
        ? notEnoughBudgetText
        : isInSelected(resource)
          ? step1Delete || 'Verwijder'
          : step1Add || 'Voeg toe';
    }
    return !isInSelected(resource) &&
      !((props.votes.maxResources || 0) > selectedResources.length)
      ? notEnoughBudgetText
      : isInSelected(resource)
        ? step1Delete || 'Verwijder'
        : step1Add || 'Voeg toe';
  };

  const steps = [
    step1Tab || 'Kies',
    step2Tab || 'Overzicht',
    step3Tab || 'Stemcode',
    step4Tab || 'Stem',
  ];

  const typeSelector = props.tagTypeSelector || 'tag';
  const tagsToDisplay =
    typeSelector === 'tag'
      ? allTags
          .filter((tag: { type: string }) => tag.type === props.tagTypeTag)
          .map((tag: { name: string }) => tag.name)
      : props?.tagTypeTagGroup || [];

  useEffect(() => {
    if (
      props?.votes?.voteType === 'countPerTag' ||
      props?.votes?.voteType === 'budgetingPerTag'
    ) {
      if (
        tagsToDisplay.length > 0 &&
        (!Array.isArray(tagCounter) ||
          (Array.isArray(tagCounter) && tagCounter.length === 0))
      ) {
        const numberOrDefault = (value: any, defaultValue: number) => {
          const parsedValue = Number(value);
          return !isNaN(parsedValue) ? parsedValue : defaultValue;
        };

        const tagCounterNew: Array<TagType> = tagsToDisplay.map(
          (tag: string) => {
            return {
              [tag]: {
                min:
                  props?.votes?.voteType === 'countPerTag'
                    ? numberOrDefault(props.votes.minResources, 1)
                    : numberOrDefault(props.votes.minBudget, 1),
                max:
                  props?.votes?.voteType === 'countPerTag'
                    ? props.votes.maxResources || 1
                    : props.votes.maxBudget || 1,
                current: 0,
                selectedResources: [],
              },
            };
          }
        );

        setTagCounter(tagCounterNew);
      }
    }
  }, [tagsToDisplay]);

  useEffect(() => {
    if (
      props?.votes?.voteType === 'countPerTag' ||
      props?.votes?.voteType === 'budgetingPerTag'
    ) {
      if (activeTagTab) {
        const activeTag = tagCounter.find((tagObj) => tagObj[activeTagTab]);
        if (activeTag) {
          setSelectedResources(activeTag[activeTagTab].selectedResources);
        }
      }
    }
  }, [activeTagTab]);

  const [filteredResources, setFilteredResources] = useState<any[]>([]);
  const resourcesToUse = filteredResources.length
    ? filteredResources
    : resources?.records || [];

  useEffect(() => {
    const shouldShowStep4 = voteCompletedStorage.consumeShowStep4AfterLogout();
    if (shouldShowStep4) {
      setCurrentStep(4);
      if (props.showConfetti) {
        fireConfetti();
      }
    }
  }, [voteCompletedStorage, props.showConfetti]);

  function clearPlanSelection() {
    votePendingStorage.clearAllVotePending();
    selectedResourcesStorage.clearSelectedResources();
    setSelectedResources([]);
    setTagCounter((prevTagCounter) =>
      prevTagCounter.map((tagObj) => {
        const tagName = Object.keys(tagObj)[0];
        return {
          [tagName]: {
            ...tagObj[tagName],
            current: 0,
            selectedResources: [],
          },
        };
      })
    );
  }

  async function moveToStep4AndLogout() {
    clearPlanSelection();

    if (!currentUser?.logout) {
      setCurrentStep(4);
      if (props.showConfetti) {
        fireConfetti();
      }
      return;
    }

    voteCompletedStorage.setState({ showStep4AfterLogout: true });

    const currentUrl = new URL(location.href);
    const params = currentUrl.searchParams;
    params.delete('openstadlogintoken');
    params.delete('openstadprojectid');

    const logoutUrlEndingAuthServerSession = props.multiProjectLogin
      ? props.logout?.url
      : undefined;
    const logoutUrl = logoutUrlEndingAuthServerSession || currentUrl.toString();

    await currentUser.logout({ url: logoutUrl });
  }

  const computeCanAddMore = useCallback((): boolean => {
    let canAddMore = true;

    if (
      props?.votes?.voteType === 'countPerTag' ||
      props?.votes?.voteType === 'budgetingPerTag'
    ) {
      const activeTagData = tagCounter.find((tagObj) => tagObj[activeTagTab]);
      if (!activeTagData) return false;

      const activeTag = activeTagData[activeTagTab];
      const maxLimit = activeTag.max;
      const currentCount = activeTag.current;

      if (props.votes.voteType === 'countPerTag') {
        canAddMore = currentCount < maxLimit;
      }

      if (props.votes.voteType === 'budgetingPerTag') {
        const notUsedResources = filteredResources.filter(
          (allR: { id: number }) =>
            !selectedResources.find((selectedR) => allR.id === selectedR.id)
        );

        canAddMore = notUsedResources.some(
          (r: { budget: number }) => r.budget <= maxLimit - currentCount
        );
      }
    } else {
      const notUsedResources = resources?.records.filter(
        (allR: { id: number }) =>
          !selectedResources.find((selectedR) => allR.id === selectedR.id)
      );

      canAddMore =
        props.votes.voteType === 'budgeting'
          ? notUsedResources.some(
              (r: { budget: number }) =>
                r.budget <= props.votes.maxBudget - budgetUsed
            )
          : Math.max(props.votes.maxResources - selectedResources.length, 0) >
            0;
    }

    return canAddMore;
  }, [
    props.votes.voteType,
    props.votes.maxBudget,
    props.votes.maxResources,
    tagCounter,
    activeTagTab,
    filteredResources,
    selectedResources,
    resources?.records,
    budgetUsed,
  ]);

  const step1ContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollToElement = () => {
    if (step1ContainerRef.current) {
      const targetPosition =
        step1ContainerRef.current.getBoundingClientRect().top +
        window.pageYOffset -
        100;

      window.scrollTo({
        top: targetPosition,
        behavior: 'smooth',
      });
    }
  };

  const scrollToTop = () => {
    const divElement = document.getElementById(
      'stem-begroot-resource-selections-list'
    );

    if (divElement) {
      divElement.scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  };

  const stepsRef = useRef<HTMLDivElement | null>(null);
  const scrollToSteps = () => {
    if (stepsRef.current) {
      const targetPosition =
        stepsRef.current.getBoundingClientRect().top + window.scrollY;

      window.scrollTo({
        top: targetPosition,
        behavior: 'smooth',
      });
    }
  };

  const prevStepRef = useRef(currentStep);
  useEffect(() => {
    if (prevStepRef.current !== currentStep) {
      prevStepRef.current = currentStep;
      scrollToSteps();
    }
  }, [currentStep]);

  const isInitialStepRef = useRef(true);
  useEffect(() => {
    if (isInitialStepRef.current) {
      isInitialStepRef.current = false;
      return;
    }

    const timer = setTimeout(() => {
      if (step1ContainerRef.current) {
        const heading = step1ContainerRef.current.querySelector(
          'h1, h2, h3, h4, h5, h6, [role="heading"]'
        );
        if (heading) {
          (heading as HTMLElement).setAttribute('tabindex', '-1');
          (heading as HTMLElement).focus();
        } else {
          step1ContainerRef.current.setAttribute('tabindex', '-1');
          step1ContainerRef.current.focus();
        }
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [currentStep]);

  // Keep previous totalPages while loading to prevent UI flicker
  const totalPagesRef = useRef(1);
  if (!isLoading && resources?.metadata?.pageCount) {
    totalPagesRef.current = resources.metadata.pageCount;
  }
  const totalPages = totalPagesRef.current;

  // Scroll to top after page change (skip initial render)
  const pendingScrollRef = useRef(false);
  const pageInitialised = useRef(false);
  useEffect(() => {
    if (!pageInitialised.current) {
      pageInitialised.current = true;
      return;
    }
    if (isLoading) {
      pendingScrollRef.current = true;
    } else {
      scrollToTop();
    }
  }, [page]);
  useEffect(() => {
    if (!isLoading && pendingScrollRef.current) {
      pendingScrollRef.current = false;
      scrollToTop();
    }
  }, [isLoading]);

  const scrollInitRef = useRef(false);
  useEffect(() => {
    if (isLoading) return;
    if (!scrollInitRef.current) {
      scrollInitRef.current = true;
      return;
    }
    if (!scrollWhenMaxReached) return;
    if (computeCanAddMore()) return;
    scrollToElement();
  }, [selectedResources, isLoading, scrollWhenMaxReached, computeCanAddMore]);

  // Reset to first page when filters change (skip initial render)
  const filtersInitialised = useRef(false);
  useEffect(() => {
    if (!filtersInitialised.current) {
      filtersInitialised.current = true;
      return;
    }
    setPage(0);
  }, [tags, search, sort, activeTagTab]);

  useEffect(() => {
    setVisitedTagTabs((prev) =>
      prev.includes(activeTagTab) ? prev : [...prev, activeTagTab]
    );
  }, [activeTagTab]);

  const voteLinkResourceId = voteLinkResult?.resource?.id;
  const showVoteLinkResult =
    currentStep === 0 &&
    !!voteLinkResult &&
    !(
      (voteLinkResult.outcome === 'added' ||
        voteLinkResult.outcome === 'alreadySelected') &&
      !selectedResources.some((r) => r.id === voteLinkResourceId)
    );
  const voteLinkResourceIndex = voteLinkResourceId
    ? resourcesToUse.findIndex(
        (r: { id: number }) => r.id === voteLinkResourceId
      )
    : -1;

  const minRemainingTitle = props.showMinResourcesRemaining
    ? props.minResourcesRemainingTitle || 'Kies nog minimaal'
    : '';

  return (
    <>
      <StemBegrootResourceDetailDialog
        headingLevel={hSection}
        areaId={props.map.areaId}
        displayPriceLabel={props.displayPriceLabel}
        displayRanking={props.displayRanking}
        showVoteCount={props.showVoteCount && !!props.votes?.isViewable}
        showOriginalResource={props.showOriginalResource ?? true}
        originalResourceUrl={props.originalResourceUrl}
        displayTitle={props.displayTitle ?? true}
        displaySummary={props.displaySummary ?? true}
        displayDescription={props.displayDescription ?? true}
        clickableImage={props.clickableImage ?? false}
        resources={resourcesToUse}
        resourceBtnEnabled={resourceSelectable}
        resourceBtnTextHandler={createItemBtnString}
        defineOriginalUrl={getOriginalResourceUrl}
        defineOriginalUrlText={getOriginalResourceUrlText}
        openDetailDialog={openDetailDialog}
        setOpenDetailDialog={setOpenDetailDialog}
        isSimpleView={Boolean(props.isSimpleView)}
        onPrimaryButtonClick={(resource) => {
          votePendingStorage.clearAllVotePending();
          selectedResourcesStorage.clearSelectedResources();

          let newTagCounter = [...tagCounter];

          if (
            props.votes.voteType === 'countPerTag' ||
            props.votes.voteType === 'budgetingPerTag'
          ) {
            newTagCounter = newTagCounter.map((tagObj) => {
              if (tagObj[activeTagTab]) {
                if (isInSelected(resource)) {
                  tagObj[activeTagTab].current -=
                    props.votes.voteType === 'budgetingPerTag'
                      ? resource.budget
                      : 1;
                  tagObj[activeTagTab].selectedResources = tagObj[
                    activeTagTab
                  ].selectedResources.filter(
                    (selectedResource: { id: number }) =>
                      selectedResource.id !== resource.id
                  );
                } else {
                  tagObj[activeTagTab].current +=
                    props.votes.voteType === 'budgetingPerTag'
                      ? resource.budget
                      : 1;
                  tagObj[activeTagTab].selectedResources.push(resource);
                }
              }
              return tagObj;
            });

            setTagCounter(newTagCounter);
          } else {
            const resourceIndex = selectedResources.findIndex(
              (r) => r.id === resource.id
            );
            if (resourceIndex === -1) {
              setSelectedResources([...selectedResources, resource]);
            } else {
              const updatedResources = [...selectedResources];
              updatedResources.splice(resourceIndex, 1);
              setSelectedResources(updatedResources);
            }
          }
        }}
        resourceDetailIndex={resourceDetailIndex}
        setFilteredResources={setFilteredResources}
        filteredResources={filteredResources}
        voteType={props?.votes?.voteType || 'likes'}
        typeSelector={typeSelector}
        activeTagTab={activeTagTab}
        displayModBreak={displayModBreak}
        modBreakTitle={props?.resources?.modbreakTitle || ''}
      />

      <div className="osc">
        <div ref={stepsRef}>
          <Stepper
            currentStep={currentStep}
            steps={steps}
            isSimpleView={props.isSimpleView}
          />
        </div>
        <Spacer size={1} />

        {voteLinkEnabled ? (
          <VoteLinkBanner
            result={showVoteLinkResult ? voteLinkResult : null}
            voteType={props.votes.voteType}
            onOpenResource={
              voteLinkResourceIndex > -1
                ? () => {
                    setResourceDetailIndex(voteLinkResourceIndex);
                    setOpenDetailDialog(true);
                  }
                : undefined
            }
          />
        ) : null}

        {(props.votes.voteType === 'budgeting' ||
          props?.votes?.voteType === 'budgetingPerTag') &&
        currentStep !== 4 ? (
          <>
            {usedBudgetList}
            <Spacer size={1.5} />
          </>
        ) : null}

        <section className="begroot-step-panel" ref={step1ContainerRef}>
          {currentStep === -1 && (
            <div className="vote-per-theme-container">
              <div
                className="vote-per-theme-intro"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(step0),
                }}></div>
              <div className="themes-container">
                {tagsToDisplay.map((tag: string) => (
                  <div className="theme" key={tag}>
                    <Button
                      appearance="primary-action-button"
                      onClick={() => {
                        setActiveTagTab(tag);
                        setCurrentStep(0);
                      }}>
                      {tag.charAt(0).toUpperCase() + tag.slice(1)}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {currentStep === 0 ? (
            <>
              <StemBegrootBudgetList
                panelTitle={props.panelTitle}
                budgetChosenTitle={props.budgetChosenTitle}
                budgetRemainingTitle={props.budgetRemainingTitle}
                step1Title={props.step1Title}
                headingLevel={hSection}
                resourceCardTitle={props.resourceCardTitle}
                introText={props.step1}
                showInfoMenu={props.showInfoMenu}
                maxBudget={props.votes.maxBudget}
                allResourceInList={resources?.records}
                selectedResources={selectedResources}
                maxNrOfResources={props.votes.maxResources || 0}
                minNrOfResources={props.votes.minResources || 0}
                minRemainingTitle={minRemainingTitle}
                typeIsBudgeting={
                  props.votes.voteType === 'budgeting' ||
                  props.votes.voteType === 'budgetingPerTag'
                }
                tagsToDisplay={tagsToDisplay}
                activeTagTab={activeTagTab}
                setActiveTagTab={setActiveTagTab}
                typeIsPerTag={
                  props?.votes?.voteType === 'countPerTag' ||
                  props?.votes?.voteType === 'budgetingPerTag'
                }
                tagCounter={tagCounter}
                step1MaxText={step1MaxText}
                onSelectedResourceRemove={(resource: {
                  id: number;
                  budget: number;
                }) => {
                  votePendingStorage.clearAllVotePending();
                  selectedResourcesStorage.clearSelectedResources();

                  let newTagCounter = [...tagCounter];

                  if (
                    props.votes.voteType === 'countPerTag' ||
                    props.votes.voteType === 'budgetingPerTag'
                  ) {
                    newTagCounter = newTagCounter.map((tagObj) => {
                      if (tagObj[activeTagTab]) {
                        if (isInSelected(resource)) {
                          tagObj[activeTagTab].current -=
                            props.votes.voteType === 'budgetingPerTag'
                              ? resource.budget
                              : 1;
                          tagObj[activeTagTab].selectedResources = tagObj[
                            activeTagTab
                          ].selectedResources.filter(
                            (selectedResource: { id: number }) =>
                              selectedResource.id !== resource.id
                          );
                        } else {
                          tagObj[activeTagTab].current +=
                            props.votes.voteType === 'budgetingPerTag'
                              ? resource.budget
                              : 1;
                          tagObj[activeTagTab].selectedResources.push(resource);
                        }
                      }
                      return tagObj;
                    });

                    setTagCounter(newTagCounter);
                  } else {
                    const resourceIndex = selectedResources.findIndex(
                      (r) => r.id === resource.id
                    );
                    if (resourceIndex === -1) {
                      setSelectedResources([...selectedResources, resource]);
                    } else {
                      const updatedResources = [...selectedResources];
                      updatedResources.splice(resourceIndex, 1);
                      setSelectedResources(updatedResources);
                    }
                  }
                }}
                decideCanAddMore={computeCanAddMore}
              />
            </>
          ) : null}

          {currentStep === 1 ? (
            <>
              <Spacer size={1.5} />
              <BegrotenSelectedOverview
                headingLevel={hSection}
                panelTitle={props.panelTitle}
                budgetChosenTitle={props.budgetChosenTitle}
                budgetRemainingTitle={props.budgetRemainingTitle}
                step2Title={props.step2Title}
                introText={props.step2}
                budgetUsed={budgetUsed}
                selectedResources={selectedResources}
                maxBudget={props.votes.maxBudget}
                maxNrOfResources={props.votes.maxResources || 0}
                minNrOfResources={props.votes.minResources || 0}
                minRemainingTitle={minRemainingTitle}
                typeIsBudgeting={
                  props.votes.voteType === 'budgeting' ||
                  props.votes.voteType === 'budgetingPerTag'
                }
                typeIsPerTag={
                  props?.votes?.voteType === 'countPerTag' ||
                  props?.votes?.voteType === 'budgetingPerTag'
                }
                tagCounter={tagCounter}
                showInfoMenu={props.showInfoMenu}
              />
            </>
          ) : null}

          {currentStep === 2 ? (
            <Step3
              headingLevel={hSection}
              loginUrl={`${props?.login?.url}`}
              step3={props.step3 || ''}
              stemCodeTitle={props.stemCodeTitle}
              step3Title={step3Title || ''}
              projectId={props.projectId}
              voteType={props.votes.voteType}
              apiUrl={props?.api?.url || ''}
              requireLogin={requireLogin}
              inlineLogin={props.votes.requiredUserRole !== 'anonymous'}
            />
          ) : null}

          {currentStep === 3 ? (
            <Step3Success
              headingLevel={hSection}
              step3success={props.step3success || ''}
            />
          ) : null}

          <Spacer size={1} />

          {currentStep === 4 ? (
            <Step4
              headingLevel={hSection}
              loginUrl={`${props?.login?.url}`}
              thankMessage={props.thankMessage || ''}
              voteMessage={props.voteMessage || ''}
            />
          ) : null}

          <div className="begroot-step-panel-navigation-section">
            {currentStep > 0 && currentStep < 3 ? (
              <Button
                appearance="secondary-action-button"
                onClick={() => {
                  if (currentStep === 3) {
                    setNavAfterLogin(true);
                    setCurrentStep(currentStep - 2);
                  } else {
                    setCurrentStep(currentStep - 1);
                  }
                }}>
                Vorige
              </Button>
            ) : null}

            {currentStep === 3 ? (
              <Button
                appearance="secondary-action-button"
                onClick={() => {
                  const loginUrl = new URL(`${props?.login?.url}`);
                  loginUrl.searchParams.set('forceNewLogin', '1');
                  document.location.href = loginUrl.toString();
                }}>
                {props.stemCodeTitleSuccess}
              </Button>
            ) : null}

            {/* Dont show on voting step if you are on step 2 your not logged in*/}
            {currentStep !== 2 && currentStep !== -1 ? (
              <>
                {currentStep === 4 && props.showNewsletterButton && (
                  <ButtonLink
                    href={props.newsLetterLink}
                    appearance="secondary-action-button"
                    rel="noopener noreferrer">
                    {props.newsLetterTitle}
                  </ButtonLink>
                )}
                <Button
                  appearance="primary-action-button"
                  onClick={async () => {
                    if (currentStep === 4) {
                      clearPlanSelection();
                      voteCompletedStorage.clearState();
                      setCurrentStep(startingStep);
                      return;
                    }

                    if (currentStep === 0) {
                      if (
                        props.votes.voteType === 'countPerTag' ||
                        props.votes.voteType === 'budgetingPerTag'
                      ) {
                        const unmetTags = tagCounter.filter((tagObj) => {
                          const key = Object.keys(tagObj)[0];

                          if (
                            tagObj[key].min === 0 &&
                            tagObj[key].current === 0 &&
                            key !== activeTagTab &&
                            !visitedTagTabs.includes(key)
                          ) {
                            return true;
                          }

                          return tagObj[key].current < tagObj[key].min;
                        });

                        const nextUnmetTag = unmetTags.find((tagObj) => {
                          const key = Object.keys(tagObj)[0];
                          return key !== activeTagTab;
                        });

                        if (nextUnmetTag) {
                          const tagName = Object.keys(nextUnmetTag)[0];
                          setActiveTagTab(tagName);
                          return;
                        }

                        const notOneTagSelected = tagCounter.every((tagObj) => {
                          const key = Object.keys(tagObj)[0];
                          return tagObj[key].current === 0;
                        });

                        if (notOneTagSelected) {
                          notifyVoteMessage(
                            'Maak een keuze om verder te kunnen gaan.',
                            true
                          );
                          return;
                        }
                      }

                      prepareForVote(null);
                    }

                    if (isAllowedToVote) {
                      setNavAfterLogin(true);
                    }

                    if (currentStep === 3) {
                      const submitted = await submitVoteAndCleanup();
                      if (submitted) {
                        await moveToStep4AndLogout();
                      }
                    } else {
                      setCurrentStep(currentStep + 1);
                    }
                  }}
                  disabled={(() => {
                    if (currentStep === 4) {
                      return false;
                    }

                    if (
                      props.votes.voteType === 'count' &&
                      selectedResources.length < props.votes.minResources
                    )
                      return true;

                    if (
                      props.votes.voteType === 'budgeting' &&
                      budgetUsed < props.votes.minBudget
                    )
                      return true;

                    if (
                      (props.votes.voteType === 'countPerTag' ||
                        props.votes.voteType === 'budgetingPerTag') &&
                      currentStep === 0
                    ) {
                      const unmetTags = tagCounter.filter((tagObj) => {
                        const key = Object.keys(tagObj)[0];
                        return tagObj[key].current < tagObj[key].min;
                      });

                      if (unmetTags.length === 0) {
                        return false;
                      }

                      if (
                        unmetTags.length === 1 &&
                        Object.keys(unmetTags[0])[0] === activeTagTab
                      ) {
                        return true;
                      }
                    }

                    return (
                      (props?.votes?.voteType === 'likes' ||
                        props?.votes?.voteType === 'budgeting') &&
                      selectedResources.length === 0 &&
                      currentStep === 0
                    );
                  })()}>
                  {(() => {
                    if (currentStep < 3) {
                      if (
                        props.votes.voteType === 'countPerTag' ||
                        props.votes.voteType === 'budgetingPerTag'
                      ) {
                        const unmetTags = tagCounter.filter((tagObj) => {
                          const key = Object.keys(tagObj)[0];

                          if (
                            tagObj[key].min === 0 &&
                            tagObj[key].current === 0 &&
                            key !== activeTagTab &&
                            !visitedTagTabs.includes(key)
                          ) {
                            return true;
                          }

                          return tagObj[key].current < tagObj[key].min;
                        });

                        const nextUnmetTag = unmetTags.find((tagObj) => {
                          const key = Object.keys(tagObj)[0];
                          return key !== activeTagTab;
                        });

                        if (nextUnmetTag) {
                          const tagName = Object.keys(nextUnmetTag)[0];
                          return `Kies voor ${
                            tagName.charAt(0).toUpperCase() + tagName.slice(1)
                          }`;
                        }
                      }
                      return 'Volgende';
                    }
                    if (currentStep === 3) return 'Stem indienen';
                    if (currentStep === 4) return 'Klaar';
                  })()}
                </Button>
              </>
            ) : null}
          </div>
        </section>

        {currentStep === 0 ? (
          <>
            <StemBegrootResourceList
              header={
                <>
                  <Heading level={hTitle} appearance="utrecht-heading-3">
                    {overviewTitle || 'Plannen'}
                  </Heading>
                  <Spacer size={1} />
                  {datastore ? (
                    <Filters
                      tagsLimitation={tagIdsToLimitResourcesTo}
                      dataStore={datastore}
                      sorting={props.sorting || []}
                      defaultSorting={props.defaultSorting || ''}
                      displaySorting={props.displaySorting || false}
                      displaySearch={props.displaySearch || false}
                      displayTagFilters={props.displayTagFilters || false}
                      searchLabel={props.searchLabel || 'Zoeken'}
                      displaySearchHint={props.displaySearchHint || false}
                      searchHint={props.searchHint || ''}
                      displaySearchPlaceholder={props.displaySearchPlaceholder}
                      searchPlaceholder={props.searchPlaceholder || 'Zoeken'}
                      resetText={props.resetText || 'Reset'}
                      applyText={props.applyText || 'Toepassen'}
                      tagGroups={props.tagGroups || []}
                      itemsPerPage={itemsPerPage}
                      resources={resources}
                      onUpdateFilter={(f) => {
                        setUserSelectedTags(f.tags);
                        if (f.tags.length === 0) {
                          setTags(tagIdsToLimitResourcesTo);
                        } else {
                          setTags(f.tags);
                        }
                        setSort(f.sort);
                        setSearch(f.search.text);
                      }}
                      preFilterTags={prefilterTagObj}
                    />
                  ) : null}

                  {props.displaySearchText &&
                    props.textActiveSearch &&
                    search && (
                      <Paragraph className="osc-searchtext" role="status">
                        {props.textActiveSearch
                          .replace('[search]', search)
                          .replace('[zoekterm]', search)}
                      </Paragraph>
                    )}

                  <Spacer size={1} />
                </>
              }
              defineOriginalUrl={getOriginalResourceUrl}
              resourceBtnEnabled={resourceSelectable}
              resourceBtnTextHandler={createItemBtnString}
              resources={resources?.records?.length ? resources?.records : []}
              selectedResources={selectedResources}
              onResourcePlainClicked={(resource, index) => {
                setResourceDetailIndex(index);
                setOpenDetailDialog(true);
              }}
              displayPriceLabel={props.displayPriceLabel}
              displayRanking={props.displayRanking}
              showVoteCount={props.showVoteCount && !!props.votes?.isViewable}
              showOriginalResource={props.showOriginalResource ?? true}
              originalResourceUrl={props.originalResourceUrl}
              displayTitle={props.displayTitle ?? true}
              displaySummary={props.displaySummary ?? true}
              clickableImage={props.clickableImage ?? false}
              resourceListColumns={resourceListColumns || 3}
              onResourcePrimaryClicked={(resource) => {
                votePendingStorage.clearAllVotePending();
                selectedResourcesStorage.clearSelectedResources();
                let newTagCounter = [...tagCounter];

                if (
                  props.votes.voteType === 'countPerTag' ||
                  props.votes.voteType === 'budgetingPerTag'
                ) {
                  newTagCounter = newTagCounter.map((tagObj) => {
                    if (tagObj[activeTagTab]) {
                      if (isInSelected(resource)) {
                        tagObj[activeTagTab].current -=
                          props.votes.voteType === 'budgetingPerTag'
                            ? resource.budget
                            : 1;
                        tagObj[activeTagTab].selectedResources = tagObj[
                          activeTagTab
                        ].selectedResources.filter(
                          (selectedResource: { id: number }) =>
                            selectedResource.id !== resource.id
                        );
                      } else {
                        tagObj[activeTagTab].current +=
                          props.votes.voteType === 'budgetingPerTag'
                            ? resource.budget
                            : 1;
                        tagObj[activeTagTab].selectedResources.push(resource);
                      }
                    }
                    return tagObj;
                  });

                  setTagCounter(newTagCounter);
                } else {
                  const resourceIndex = selectedResources.findIndex(
                    (r) => r.id === resource.id
                  );
                  if (resourceIndex === -1) {
                    setSelectedResources([...selectedResources, resource]);
                  } else {
                    const updatedResources = [...selectedResources];
                    updatedResources.splice(resourceIndex, 1);
                    setSelectedResources(updatedResources);
                  }
                }
              }}
              activeTagTab={activeTagTab}
              setFilteredResources={setFilteredResources}
              filteredResources={filteredResources}
              voteType={props?.votes?.voteType || 'likes'}
              typeSelector={typeSelector}
              hideTagsForResources={hideTagsForResources}
              hideReadMore={hideReadMore}
            />
            <Spacer size={3} />

            {props.displayPagination && (
              <div className="osc-stem-begroot-paginator">
                <Paginator
                  page={page || 0}
                  totalPages={totalPages || 1}
                  onPageChange={(newPage) => {
                    setPage(newPage);
                  }}
                />
              </div>
            )}

            <Spacer size={2} />
          </>
        ) : null}
        <NotificationProvider />
        <LoginDialog {...dialogProps} texts={loginDialogTexts} />
      </div>
    </>
  );
}

StemBegroot.loadWidget = loadWidget;
export { StemBegroot };
