import AuditLogTable from '@/components/audit-log-table';
import { PageLayout } from '@/components/ui/page-layout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import WidgetEditorPreview from '@/components/widget-editor-preview';
import WidgetPublish from '@/components/widget-publish';
import WidgetVersionHistory from '@/components/widget-version-history';
import { ignoreTabSubmit, useWidgetDraft } from '@/hooks/useWidgetDraft';
import {
  WithApiUrlProps,
  withApiUrl,
} from '@/lib/server-side-props-definition';
import { widgetBreadcrumbs } from '@/lib/widget-breadcrumbs';
import { FollowWidgetProps } from '@openstad-headless/follow/src/follow';
import { BaseProps, ProjectSettingProps } from '@openstad-headless/types';
import { useRouter } from 'next/router';
import React from 'react';

import FollowSettings from './settings';

export const getServerSideProps = withApiUrl;

// Use these props in the widget tabs
export type FollowWidgetTabProps = Omit<
  FollowWidgetProps,
  keyof Omit<BaseProps, 'projectId'> | keyof ProjectSettingProps
>;

export default function WidgetFollow({ apiUrl }: WithApiUrlProps) {
  const router = useRouter();
  const id = router.query.id;
  const projectId = router.query.project as string;

  const { widget, previewConfig, onFieldChanged } =
    useWidgetDraft<FollowWidgetTabProps>({
      projectId,
    });

  const tabUpdateConfig = ignoreTabSubmit;

  return (
    <div>
      <PageLayout
        breadcrumbs={widgetBreadcrumbs(
          projectId,
          'Volgen',
          `/projects/${projectId}/widgets/follow/${id}`,
          widget?.description
        )}>
        <div className="container py-6">
          <Tabs defaultValue="display">
            <TabsList className="w-full bg-white border-b-0 mb-4 rounded-md">
              <TabsTrigger value="display">Instellingen</TabsTrigger>
              <TabsTrigger value="publish">Publiceren</TabsTrigger>
              <TabsTrigger value="auditlog">Logboek</TabsTrigger>
              <TabsTrigger value="versions">Versiegeschiedenis</TabsTrigger>
            </TabsList>
            <TabsContent value="display" className="p-0">
              {previewConfig ? (
                <FollowSettings
                  {...previewConfig}
                  updateConfig={tabUpdateConfig}
                  onFieldChanged={onFieldChanged}
                />
              ) : null}
            </TabsContent>
            <TabsContent value="publish" className="p-0">
              <WidgetPublish apiUrl={apiUrl} />
            </TabsContent>
            <TabsContent value="auditlog" className="p-0">
              <AuditLogTable
                modelName="widgets"
                modelId={id as string}
                projectId={projectId as string}
              />
            </TabsContent>
            <TabsContent value="versions" className="p-0">
              <WidgetVersionHistory
                widgetId={id as string}
                projectId={projectId as string}
              />
            </TabsContent>
          </Tabs>

          <WidgetEditorPreview
            type="follow"
            config={previewConfig}
            projectId={projectId as string}
          />
        </div>
      </PageLayout>
    </div>
  );
}
