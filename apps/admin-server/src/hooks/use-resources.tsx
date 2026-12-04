import { throwApiError } from '@/lib/api-error';
import { validateProjectNumber } from '@/lib/validateProjectNumber';
import { useMemo } from 'react';
import useSWR from 'swr';

export type ResourceListOptions = {
  sort?: string;
  searchField?: string;
  searchTerm?: string;
  tags?: Array<number>;
};

type UseResourcesConfig = {
  includeGlobalTags?: boolean;
  skipFetch?: boolean;
};

export default function useResources(
  projectId?: string,
  configOrIncludeGlobalTags?: boolean | UseResourcesConfig,
  page?: number,
  pageSize?: number,
  options?: ResourceListOptions
) {
  const includeGlobalTags =
    typeof configOrIncludeGlobalTags === 'object'
      ? configOrIncludeGlobalTags?.includeGlobalTags
      : configOrIncludeGlobalTags;
  const skipFetch =
    typeof configOrIncludeGlobalTags === 'object'
      ? configOrIncludeGlobalTags?.skipFetch
      : false;

  const projectNumber: number | undefined = validateProjectNumber(projectId);
  const baseUrl = `/api/openstad/api/project/${projectNumber}/resource`;
  const params = new URLSearchParams({
    includeUser: '1',
    includeVoteCount: '1',
    includeTags: '1',
  });

  if (page !== undefined && pageSize !== undefined) {
    params.set('page', page.toString());
    params.set('pageSize', pageSize.toString());
  }
  if (options?.sort?.trim()) {
    params.set('sort', options.sort.trim());
  }
  if (options?.searchTerm?.trim()) {
    const searchField =
      options.searchField && options.searchField !== ''
        ? options.searchField
        : 'text';
    params.set(`search[${searchField}]`, options.searchTerm.trim());
  }
  options?.tags?.forEach((tagId) => params.append('tags', String(tagId)));

  const url = `${baseUrl}?${params.toString()}`;

  const resourcesListSwr = useSWR(!skipFetch && projectNumber ? url : null);

  const records = useMemo(
    () => resourcesListSwr.data?.records || resourcesListSwr.data || [],
    [resourcesListSwr.data]
  );
  const pagination = resourcesListSwr.data?.metadata || null;

  function getExistingRecords(): any[] {
    return Array.isArray(resourcesListSwr.data)
      ? resourcesListSwr.data
      : resourcesListSwr.data?.records || [];
  }

  async function create(body: any) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...body }),
    });

    if (res.ok) {
      const data = await res.json();
      resourcesListSwr.mutate([...getExistingRecords(), data]);
      return data;
    } else {
      console.error('Creating the resource failed', res.status, res.statusText);
      throw new Error(
        'De inzending kon niet worden aangemaakt. Probeer het opnieuw.'
      );
    }
  }

  async function update(id: number, body: any) {
    let updateUrl = `/api/openstad/api/project/${projectNumber}/resource/${id}?includeUserVote=1`;

    if (includeGlobalTags) {
      updateUrl += '&includeGlobalTags=true';
    }

    const res = await fetch(updateUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...body }),
    });

    if (res.ok) {
      const data = await res.json();
      const updatedList = getExistingRecords().filter(
        (ed: any) => ed.id !== data.id
      );
      updatedList.push(data);
      resourcesListSwr.mutate(updatedList);
      return data;
    } else {
      await throwApiError(res, 'De inzending kon niet worden opgeslagen.');
    }
  }

  async function remove(id: number, multiple?: boolean, ids?: number[]) {
    const deleteUrl = multiple
      ? `/api/openstad/api/project/${projectNumber}/resource/delete`
      : `/api/openstad/api/project/${projectNumber}/resource/${id}?includeUserVote=1`;

    const res = await fetch(deleteUrl, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
      body: multiple ? JSON.stringify({ ids }) : undefined,
    });

    if (res.ok) {
      const updatedList = getExistingRecords().filter(
        (ed: any) => ed.id !== id
      );
      resourcesListSwr.mutate(updatedList);
      return updatedList;
    } else {
      throw new Error('Could not remove the plan');
    }
  }

  async function duplicate(ids: number[]) {
    const duplicateUrl = `/api/openstad/api/project/${projectNumber}/resource/duplicate`;

    const res = await fetch(duplicateUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids }),
    });

    if (res.ok) {
      const data = await res.json();

      resourcesListSwr.mutate([...getExistingRecords(), ...data]);
      return data;
    } else {
      throw new Error('Could not duplicate the widgets');
    }
  }

  async function fetchAll() {
    const fetchAllParams = new URLSearchParams({
      includeUser: '1',
      includeVoteCount: '1',
      includeTags: '1',
      noPagination: 'true',
    });
    const response = await fetch(`${baseUrl}?${fetchAllParams.toString()}`);
    const results = await response.json();
    return results?.records || [];
  }

  return {
    ...resourcesListSwr,
    data: records,
    pagination,
    create,
    update,
    remove,
    duplicate,
    fetchAll,
  };
}
