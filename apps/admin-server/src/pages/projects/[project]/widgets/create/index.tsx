import { Button } from '@/components/ui/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageLayout } from '@/components/ui/page-layout';
import { useWidgetDefinitions } from '@/hooks/use-widget-definitions';
import { useWidgetsHook } from '@/hooks/use-widgets';
import {
  WithApiUrlProps,
  withApiUrl,
} from '@/lib/server-side-props-definition';
import { useRouter } from 'next/router';
import React, { useState } from 'react';
import toast from 'react-hot-toast';

export const getServerSideProps = withApiUrl;

const maxNameLength = 255;

export default function CreateWidget({}: WithApiUrlProps) {
  const router = useRouter();
  const id = router.query.id;
  const projectId = router.query.project as string;
  const widgetDefinitions = useWidgetDefinitions();
  const widgetTypes = Object.entries(widgetDefinitions);
  const { createWidget } = useWidgetsHook(projectId);

  const [name, setName] = useState<string>('');
  const [nameError, setNameError] = useState<string>('');
  const [filterSearchType, setFilterSearchType] = useState<string>('');

  const filteredWidgets = widgetTypes.filter(
    (widget) =>
      !widget[1].hidden &&
      widget[1].name.toLowerCase().includes(filterSearchType.toLowerCase())
  );

  function nameErrorFor(description: string) {
    if (!description.trim()) return 'Vul een naam in voor de widget.';
    if (description.length > maxNameLength)
      return `De naam mag maximaal ${maxNameLength} tekens lang zijn.`;
    return '';
  }

  async function submit(type: any, description: any) {
    if (!projectId) return;
    const error = nameErrorFor(description);
    if (error) {
      setNameError(error);
      return;
    }
    try {
      const widget = await createWidget(type, description);
      if (widget) {
        toast.success(
          'Widget aangemaakt! Je wordt nu doorgestuurd naar de widget.'
        );
        setTimeout(() => {
          router.push(
            `/projects/${projectId}/widgets/${widget.type}/${widget.id}`
          );
        }, 1500);
      }
    } catch (error) {
      toast.error('Widget kon niet worden aangemaakt!');
    }
  }

  return (
    <div>
      <PageLayout
        breadcrumbs={[
          {
            name: 'Projecten',
            url: '/projects',
          },
          {
            name: 'Widgets',
            url: `/projects/${projectId}/widgets`,
          },
          {
            name: 'Overzicht',
            url: `/projects/${projectId}/widgets/create`,
          },
        ]}>
        <div className="container py-6">
          <div className="float-right mb-4 flex gap-4">
            <p className="text-xs font-medium text-muted-foreground self-center">
              Filter op:
            </p>
            <input
              type="text"
              className="p-2 rounded"
              placeholder="Zoeken..."
              onChange={(e) => setFilterSearchType(e.target.value)}
            />
          </div>

          <div className="grid xl:grid-cols-4 lg:grid-cols-3 md:grid-cols-2 grid-cols-1 gap-3 clear-right widgets-admin-overview-container">
            {filteredWidgets.map((type, key) => (
              <Card
                key={key}
                className={
                  type[0] === 'multiprojectresourceoverview' ? 'beta' : ''
                }>
                <CardHeader>
                  <img src={type[1].image} />
                  <h2 className="text-lg font-regular">{type[1].name}</h2>
                  <CardDescription>{type[1].description}</CardDescription>
                </CardHeader>
                <CardFooter>
                  <Dialog
                    onOpenChange={(open) => {
                      if (open) {
                        setName('');
                        setNameError('');
                      }
                    }}>
                    <DialogTrigger className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 gap-3 bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2">
                      Widget kiezen
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <br />
                        <img src={type[1].image} alt="" />
                        <DialogTitle>{type[1].name}</DialogTitle>
                        <DialogDescription>
                          <p className="mb-4">
                            Geef de widget hier een logische naam, zodat deze
                            makkelijk terug te vinden is.
                          </p>
                          <div
                            className="grid w-full items-center gap-2 mt-4"
                            style={{
                              background: '#f4f4f4',
                              margin: '20px -24px -24px -24px',
                              padding: '34px 24px',
                              width: 'calc(100% + 48px)',
                            }}>
                            <Label htmlFor="name">Naam</Label>
                            <Input
                              type="text"
                              id="name"
                              placeholder={type[1].name}
                              value={name}
                              aria-invalid={nameError ? true : undefined}
                              aria-describedby={
                                nameError ? 'widget-name-error' : undefined
                              }
                              onChange={(e) => {
                                setName(e.target.value);
                                setNameError('');
                              }}
                            />
                            {nameError ? (
                              <p
                                id="widget-name-error"
                                className="text-sm font-medium text-destructive">
                                {nameError}
                              </p>
                            ) : null}

                            <div className="flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 mt-4">
                              <DialogTrigger>Annuleren</DialogTrigger>
                              <Button onClick={() => submit(type[0], name)}>
                                Aanmaken
                              </Button>
                            </div>
                          </div>
                        </DialogDescription>
                      </DialogHeader>
                    </DialogContent>
                  </Dialog>
                </CardFooter>
              </Card>
            ))}
          </div>
        </div>
      </PageLayout>
    </div>
  );
}
