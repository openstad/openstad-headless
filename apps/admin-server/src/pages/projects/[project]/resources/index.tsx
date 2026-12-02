import { ConfirmActionDialog } from '@/components/dialog-confirm-action';
import { RemoveResourceDialog } from '@/components/dialog-resource-remove';
import { ImportButton } from '@/components/importButton';
import ResourcesMap from '@/components/maps/resources-map';
import { TagFilter } from '@/components/tag-filter';
import { Checkbox } from '@/components/ui/checkbox';
import InfoDialog from '@/components/ui/info-hover';
import { ListHeading, Paragraph } from '@/components/ui/typography';
import useResourceMarkers from '@/hooks/use-resource-markers';
import useResources from '@/hooks/use-resources';
import useTags from '@/hooks/use-tags';
import { getRuntimeSpamFilterEnabled } from '@/lib/export-helpers/get-runtime-spam-flag';
import { exportToXLSX } from '@/lib/export-helpers/xlsx-export';
import { keyMap } from '@/lib/keyMap';
import { toMapPoints } from '@/lib/resource-map-points';
import { Paginator } from '@openstad-headless/ui/src';
import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useDebouncedValue } from 'rooks';

import { Button } from '../../../../components/ui/button';
import { PageLayout } from '../../../../components/ui/page-layout';

type SortDirection = 'asc' | 'desc';

const RESOURCE_SORT_MAP: Record<string, string> = {
  id: 'id',
  resource: 'title',
  'voted-yes': 'yes',
  'voted-no': 'no',
  score: 'score',
  'date-added': 'createdAt',
};

const RESOURCE_SEARCH_FIELD_MAP: Record<string, string> = {
  title: 'text',
  id: 'text',
  yes: 'text',
  no: 'text',
  createdAt: 'text',
};

const prepareDataForExport = (data: any[]) => {
  const allResources: any[] = [];

  data.forEach((resource) => {
    for (const [key, values] of Object.entries(resource)) {
      if (key === 'tags' && Array.isArray(values)) {
        const tagsByType: Record<string, string[]> = {};

        values.forEach((tag: any) => {
          const columnName = `tags.${tag.type}`;
          if (!tagsByType[columnName]) {
            tagsByType[columnName] = [];
          }
          tagsByType[columnName].push(tag.name);
        });

        Object.entries(tagsByType).forEach(([columnName, names]) => {
          resource[columnName] = names.join(' | ');
        });
      }
      if (key.startsWith('statuses') && Array.isArray(values)) {
        try {
          const createString = values
            .map((value: any) => {
              return value.name;
            })
            .filter(Boolean)
            .join(' | ');

          resource[key] = createString || '';
        } catch (e) {}
      }

      if (
        (key.startsWith('images') || key.startsWith('documents')) &&
        Array.isArray(values)
      ) {
        try {
          const createString = values
            .map((value: any) => {
              return key.startsWith('images')
                ? `${value.url}${
                    value.description ? ` (${value.description})` : ''
                  }`
                : `${value.url}${value.name ? ` (${value.name})` : ''}`;
            })
            .filter(Boolean)
            .join(' | ');

          resource[key] = createString || '';
        } catch (e) {}
      }
    }

    allResources.push(resource);
  });

  return allResources;
};

export default function ProjectResources() {
  const router = useRouter();
  const { project } = router.query;

  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [pageLimit, setPageLimit] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [filterSearchType, setFilterSearchType] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<string>('date-added');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [apiSearchTerm] = useDebouncedValue(searchTerm, 400);
  const [filterTagId, setFilterTagId] = useState<number | null>(null);
  const [selectedWidgets, setSelectedWidgets] = useState<number[]>([]);
  const { data: tags } = useTags(project as string);
  const [view, setView] = useState<'list' | 'map'>('list');
  const { data: markers } = useResourceMarkers(project as string, {
    searchTerm: apiSearchTerm || undefined,
    tags: filterTagId ? [filterTagId] : undefined,
    enabled: view === 'map',
  });
  const mapPoints = useMemo(() => toMapPoints(markers), [markers]);

  const { data, pagination, remove, duplicate, fetchAll } = useResources(
    project as string,
    false,
    page,
    pageLimit,
    {
      sort: `${RESOURCE_SORT_MAP[sortField] || 'createdAt'}_${sortDirection}`,
      searchField: RESOURCE_SEARCH_FIELD_MAP[filterSearchType] || 'text',
      searchTerm: apiSearchTerm || undefined,
      tags: filterTagId ? [filterTagId] : undefined,
    }
  );

  async function transform() {
    const today = new Date();
    const projectId = router.query.project;
    const formattedDate = today.toISOString().split('T')[0].replace(/-/g, '');

    const allData = await fetchAll();
    const preparedData = prepareDataForExport(allData);
    const includeSpamColumn = await getRuntimeSpamFilterEnabled();
    const exportKeyMap = includeSpamColumn
      ? keyMap
      : Object.fromEntries(
          Object.entries(keyMap).filter(([key]) => key !== 'isSpam')
        );

    exportToXLSX(
      preparedData,
      `${projectId}_resources_${formattedDate}.xlsx`,
      exportKeyMap
    );
  }

  useEffect(() => {
    if (pagination) {
      const count = pagination.totalCount || 0;
      const pageCount = Math.ceil(count / pageLimit);
      setTotalPages(pageCount);
      setTotalCount(count);
    }
  }, [pagination, pageLimit]);

  useEffect(() => {
    setPage(0);
  }, [apiSearchTerm, filterSearchType, filterTagId]);

  const handleSort = (field: string) => {
    if (field === sortField) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
    setPage(0);
  };

  const getSortButtonClass = (field: string) => {
    if (field !== sortField) return 'filter-button';
    return `filter-button font-bold text-black ${sortDirection === 'asc' ? '--up' : ''}`;
  };

  if (!data) return null;

  return (
    <>
      <style jsx global>{`
        .osc-paginator {
          justify-content: center;
          margin-top: 30px;
        }
        .osc-paginator .osc-icon-button .icon p {
          display: none;
        }
      `}</style>
      <div>
        <PageLayout
          breadcrumbs={[
            {
              name: 'Projecten',
              url: '/projects',
            },
            {
              name: 'Inzendingen',
              url: `/projects/${project}/resources`,
            },
          ]}
          action={
            <div className="flex flex-row w-full md:w-auto my-auto gap-4">
              <Link href={`/projects/${project}/resources/create`}>
                <Button variant="default" className="text-xs p-2 w-fit">
                  <Plus size="20" className="hidden lg:flex" />
                  Inzending toevoegen
                </Button>
              </Link>
              <Button
                className="text-xs p-2 w-fit"
                type="submit"
                onClick={transform}>
                Exporteer inzendingen
              </Button>
              <ImportButton project={project as string} />
            </div>
          }>
          <div className="container py-6">
            <div className="mb-2 flex justify-between items-center">
              <span className="text-sm text-gray-500">
                {selectedWidgets.length > 0
                  ? `${selectedWidgets.length} van ${totalCount} ${
                      totalCount === 1 ? 'inzending' : 'inzendingen'
                    } geselecteerd`
                  : `${totalCount} ${
                      totalCount === 1 ? 'inzending' : 'inzendingen'
                    }`}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-pressed={view === 'list'}
                  onClick={() => setView('list')}
                  className={`p-2 rounded text-sm ${
                    view === 'list' ? 'bg-white font-medium' : ''
                  }`}>
                  Lijst
                </button>
                <button
                  type="button"
                  aria-pressed={view === 'map'}
                  onClick={() => setView('map')}
                  className={`p-2 rounded text-sm ${
                    view === 'map' ? 'bg-white font-medium' : ''
                  }`}>
                  Kaart
                </button>
              </div>
            </div>
            <div className="flex justify-between mb-4 gap-4">
              <div className="flex gap-4">
                <Button
                  variant={'default'}
                  className="flex items-center gap-2"
                  onClick={(e) => e.preventDefault()}
                  disabled={selectedWidgets.length === 0}>
                  <ConfirmActionDialog
                    buttonText="Dupliceren"
                    header="Inzendingen dupliceren"
                    message="Weet je zeker dat je de geselecteerde inzendingen wilt dupliceren?"
                    confirmButtonText="Dupliceren"
                    cancelButtonText="Annuleren"
                    onConfirmAccepted={() => {
                      duplicate(selectedWidgets)
                        .then(() => {
                          toast.success('Inzendingen succesvol gedupliceerd');
                          setSelectedWidgets([]);
                        })
                        .catch(() =>
                          toast.error(
                            'Inzendingen konden (gedeeltelijk) niet worden gedupliceerd'
                          )
                        );
                    }}
                    confirmButtonVariant="default"
                  />
                </Button>
                <Button
                  variant={'destructive'}
                  className="flex items-center gap-2"
                  onClick={(e) => e.preventDefault()}
                  disabled={selectedWidgets.length === 0}>
                  <ConfirmActionDialog
                    buttonText="Verwijderen"
                    header="Inzendingen verwijderen"
                    message="Weet je zeker dat je de geselecteerde inzendingen wilt verwijderen?"
                    confirmButtonText="Verwijderen"
                    cancelButtonText="Annuleren"
                    onConfirmAccepted={() => {
                      remove(0, true, selectedWidgets)
                        .then(() => {
                          toast.success('Inzendingen succesvol verwijderd');
                          setSelectedWidgets([]);
                        })
                        .catch(() =>
                          toast.error(
                            'Inzendingen konden (gedeeltelijk) niet worden verwijderd'
                          )
                        );
                    }}
                    confirmButtonVariant="destructive"
                  />
                </Button>
              </div>
              <div className="flex flex-wrap gap-4">
                <p className="text-xs font-medium text-muted-foreground self-center">
                  Filter op:
                </p>
                <select
                  className="p-2 rounded"
                  value={filterSearchType}
                  onChange={(e) => setFilterSearchType(e.target.value)}>
                  <option value="">Alles</option>
                  <option value="id">Stem ID</option>
                  <option value="title">Inzendingen</option>
                  <option value="yes">Gestemd op ja</option>
                  <option value="no">Gestemd op nee</option>
                  <option value="createdAt">Datum aangemaakt</option>
                </select>
                <input
                  type="text"
                  className="p-2 rounded"
                  placeholder="Zoeken..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <TagFilter
                  tags={tags || []}
                  selectedTagId={filterTagId}
                  onChange={setFilterTagId}
                />
              </div>
            </div>

            <div
              className={
                view === 'list'
                  ? 'p-6 bg-white rounded-md overflow-x-auto'
                  : 'hidden'
              }>
              <div className="grid items-center py-2 px-2 border-b border-border grid-cols-[50px_50px_minmax(160px,_3fr)_minmax(50px,_1fr)_minmax(50px,_1fr)_minmax(70px,_1fr)_minmax(170px,_1fr)_44px_0px] xl:grid-cols-[50px_50px_minmax(180px,_3fr)_minmax(56px,_1fr)_minmax(56px,_1fr)_minmax(80px,_1fr)_minmax(190px,_1fr)_minmax(110px,_1fr)_60px]">
                <Checkbox
                  className="my-auto"
                  checked={
                    data?.length > 0 &&
                    data.every((r: any) => selectedWidgets.includes(r.id))
                  }
                  onCheckedChange={(checked) => {
                    const currentPageIds = data?.map((r: any) => r.id) || [];
                    if (checked) {
                      setSelectedWidgets((prev) =>
                        Array.from(new Set([...prev, ...currentPageIds]))
                      );
                    } else {
                      setSelectedWidgets((prev) =>
                        prev.filter((id) => !currentPageIds.includes(id))
                      );
                    }
                  }}
                />
                <ListHeading className="hidden lg:flex">
                  <button
                    className={getSortButtonClass('id')}
                    onClick={() => handleSort('id')}>
                    ID
                  </button>
                </ListHeading>
                <ListHeading className="hidden lg:flex">
                  <button
                    className={getSortButtonClass('resource')}
                    onClick={() => handleSort('resource')}>
                    Inzendingen
                  </button>
                </ListHeading>
                <ListHeading className="hidden lg:flex lg:col-span-1">
                  <button
                    className={getSortButtonClass('voted-yes')}
                    onClick={() => handleSort('voted-yes')}>
                    Gestemd op ja
                  </button>
                </ListHeading>
                <ListHeading className="hidden lg:flex lg:col-span-1">
                  <button
                    className={getSortButtonClass('voted-no')}
                    onClick={() => handleSort('voted-no')}>
                    Gestemd op nee
                  </button>
                </ListHeading>
                <div className="hidden lg:flex lg:col-span-1 items-center gap-1 flex-wrap">
                  <ListHeading>
                    <button
                      className={getSortButtonClass('score')}
                      onClick={() => handleSort('score')}>
                      Populariteit
                    </button>
                  </ListHeading>
                  <InfoDialog content="Populariteit is gebaseerd op het Wilson score interval. Dit houdt rekening met zowel het aandeel positieve stemmen als het totale aantal stemmen, zodat items met weinig stemmen niet onterecht hoog scoren." />
                </div>
                <ListHeading className="hidden lg:flex lg:col-span-1">
                  <button
                    className={getSortButtonClass('date-added')}
                    onClick={() => handleSort('date-added')}>
                    Datum aangemaakt
                  </button>
                </ListHeading>
                <ListHeading className="hidden lg:flex lg:col-span-1 ml-auto"></ListHeading>
              </div>
              <ul className="admin-overview">
                {data?.map((resource: any) => (
                  <li
                    key={resource.id}
                    className="grid py-3 px-2 hover:bg-muted hover:cursor-pointer transition-all duration-200 border-b grid-cols-[50px_50px_minmax(160px,_3fr)_minmax(50px,_1fr)_minmax(50px,_1fr)_minmax(70px,_1fr)_minmax(170px,_1fr)_44px_0px] xl:grid-cols-[50px_50px_minmax(180px,_3fr)_minmax(56px,_1fr)_minmax(56px,_1fr)_minmax(80px,_1fr)_minmax(190px,_1fr)_minmax(110px,_1fr)_60px]"
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      router.push(
                        `/projects/${project}/resources/${resource.id}`
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        router.push(
                          `/projects/${project}/resources/${resource.id}`
                        );
                      }
                    }}>
                    <div onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        className="my-auto"
                        checked={selectedWidgets.includes(resource.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setSelectedWidgets((prev) => [
                              ...prev,
                              resource.id,
                            ]);
                          } else {
                            setSelectedWidgets((prev) =>
                              prev.filter((id) => id !== resource.id)
                            );
                          }
                        }}
                      />
                    </div>
                    <Paragraph className="my-auto -mr-16 lg:mr-0">
                      {resource.id}
                    </Paragraph>
                    <Paragraph className="my-auto -mr-16 lg:mr-0 min-w-0 [overflow-wrap:anywhere]">
                      <span className="inline-flex items-center gap-2">
                        {resource.title}
                        {resource.isSpam ? (
                          <span className="inline-flex items-center rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
                            Waarschijnlijk spam
                          </span>
                        ) : null}
                      </span>
                      {resource.user?.displayName || resource.user?.name ? (
                        <span className="block text-xs text-muted-foreground">
                          {resource.user.displayName || resource.user.name}
                        </span>
                      ) : null}
                    </Paragraph>
                    <Paragraph className="hidden lg:flex truncate my-auto">
                      {resource.yes || 0}
                    </Paragraph>
                    <Paragraph className="hidden lg:flex truncate my-auto">
                      {resource.no || 0}
                    </Paragraph>
                    <Paragraph className="hidden lg:flex truncate my-auto">
                      {new Intl.NumberFormat('nl-NL', {
                        style: 'percent',
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      }).format(resource.score || 0)}
                    </Paragraph>
                    <Paragraph className="hidden lg:flex truncate my-auto">
                      {resource.createDateHumanized}
                    </Paragraph>

                    <div
                      className="hidden lg:flex ml-auto"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}>
                      <RemoveResourceDialog
                        header="Inzending verwijderen"
                        message="Weet je zeker dat je deze inzending wilt verwijderen?"
                        labelClassName="hidden xl:inline"
                        onDeleteAccepted={() =>
                          remove(resource.id)
                            .then(() =>
                              toast.success('Inzending successvol verwijderd')
                            )
                            .catch((e) =>
                              toast.error(
                                'Inzending kon niet worden verwijderd'
                              )
                            )
                        }
                      />
                    </div>
                    <Link
                      href={`/projects/${project}/resources/${resource.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="hidden xl:flex">
                      <ChevronRight
                        strokeWidth={1.5}
                        className="w-5 h-5 my-auto ml-auto"
                      />
                    </Link>
                  </li>
                ))}
              </ul>

              {totalPages > 0 && (
                <div className="flex flex-col items-center gap-4 mt-4">
                  <Paginator
                    page={page || 0}
                    totalPages={totalPages || 1}
                    onPageChange={(newPage) => setPage(newPage)}
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-600">
                      Rijen per pagina:
                    </span>
                    <select
                      className="p-2 rounded border"
                      value={pageLimit}
                      onChange={(e) => {
                        setPageLimit(Number(e.target.value));
                        setPage(0);
                      }}>
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                      <option value={250}>250</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {view === 'map' ? (
              <div className="p-6 bg-white rounded-md">
                <ResourcesMap
                  points={mapPoints}
                  onSelect={(id) =>
                    router.push(`/projects/${project}/resources/${id}`)
                  }
                />
                <p className="text-sm text-muted-foreground mt-2">
                  {mapPoints.length} van {markers.length} inzendingen hebben een
                  locatie op de kaart.
                </p>
              </div>
            ) : null}
          </div>
        </PageLayout>
      </div>
    </>
  );
}
