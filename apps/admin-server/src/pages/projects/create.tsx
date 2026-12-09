import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { PageLayout } from '@/components/ui/page-layout';
import { Separator } from '@/components/ui/separator';
import { Heading } from '@/components/ui/typography';
import { useProject } from '@/hooks/use-project';
import {
  MissingPart,
  NotImportedPart,
  ProjectImportError,
  buildProjectImportPayload,
} from '@/lib/project-import';
import { zodResolver } from '@hookform/resolvers/zod';
import router from 'next/router';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import * as z from 'zod';

const formSchema = z.object({
  projectName: z.string().min(6, {
    message: 'Het project moet minimaal uit zes karakters bestaan!',
  }),
});

const importFormSchema = z.object({
  importedProjectName: z.string().min(6, {
    message: 'Het project moet minimaal uit zes karakters bestaan!',
  }),
});

const MISSING_LABELS: Record<MissingPart, string> = {
  config: 'instellingen',
  emailConfig: 'e-mailinstellingen',
};

const NOT_IMPORTED_LABELS: Record<NotImportedPart, string> = {
  statuses: 'statussen',
  resources: 'inzendingen',
};

export default function CreateProject() {
  const { createProject, importProject } = useProject();
  const [file, setFile] = React.useState('');

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: {},
  });

  const importForm = useForm<z.infer<typeof importFormSchema>>({
    resolver: zodResolver<any, any, any>(importFormSchema),
    defaultValues: {},
  });

  function handleChange(e: any) {
    const fileReader = new FileReader();
    fileReader.readAsText(e.target.files[0], 'UTF-8');
    fileReader.onload = (e) => {
      if (typeof e?.target?.result === 'string') {
        setFile(e.target?.result);
      }
    };
  }

  async function onSubmit(values: z.infer<typeof formSchema>) {
    const project = await createProject(values.projectName);

    if (project && project?.status === 500) {
      toast.error('Je hebt geen toegang tot deze actie.');
      return;
    }

    if (project) {
      toast.success('Project aangemaakt!');
      const projectId = project?.id || project;

      router.push(`/projects/${projectId}/settings`);
    } else {
      toast.error('Er is helaas iets mis gegaan.');
    }
  }

  async function onImport(values: z.infer<typeof importFormSchema>) {
    let built;
    try {
      built = buildProjectImportPayload(file, values.importedProjectName);
    } catch (e) {
      if (e instanceof ProjectImportError && e.code === 'not-a-project') {
        toast.error('Dit bestand is geen projectexport.');
      } else {
        toast.error('Dit bestand is geen geldig JSON-bestand.');
      }
      return;
    }

    try {
      const { ok, body } = await importProject(built.payload);

      if (ok && body?.id) {
        const lines: string[] = [];
        if (built.missing.length > 0) {
          lines.push(
            `Niet in het bestand, overgeslagen: ${built.missing
              .map((part) => MISSING_LABELS[part])
              .join(', ')}.`
          );
        }
        if (built.notImported.length > 0) {
          lines.push(
            `Niet overgenomen: ${built.notImported
              .map((part) => NOT_IMPORTED_LABELS[part])
              .join(', ')}.`
          );
        }

        if (lines.length === 0) {
          toast.success('Project aangemaakt!');
        } else {
          toast(['Project aangemaakt.', ...lines].join('\n'), {
            icon: '⚠️',
            duration: 10000,
          });
        }
        router.push(`/projects/${body.id}/settings`);
        return;
      }

      const partialId = body?.duplicatedData?.projectId;
      if (partialId) {
        toast.error(
          `Importeren is deels mislukt. Project ${partialId} is wel aangemaakt; controleer of verwijder het.`
        );
      } else {
        toast.error('Importeren is mislukt.');
      }
    } catch (e) {
      toast.error('Importeren is mislukt.');
    }
  }

  return (
    <div>
      <PageLayout
        pageHeader="Projecten"
        breadcrumbs={[
          {
            name: 'Projecten',
            url: '/projects',
          },
        ]}>
        <div className="container py-6">
          <Form {...form} className="p-6 bg-white rounded-md">
            <Heading size="xl">Project toevoegen</Heading>
            <Separator className="my-4" />
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="lg:w-2/3 grid grid-cols-1 lg:grid-cols-1 gap-x-4 gap-y-8">
              <FormField
                control={form.control}
                name="projectName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Projectnaam</FormLabel>
                    <FormControl>
                      <Input placeholder="Naam" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button variant="default" type="submit" className="w-fit">
                Opslaan
              </Button>
            </form>
          </Form>
          <Form {...importForm} className="p-6 bg-white rounded-md mt-4">
            <Heading size="xl" className="mb-4">
              Importeer project
            </Heading>
            <Separator className="mb-4" />
            <form
              onSubmit={importForm.handleSubmit(onImport)}
              className="lg:w-2/3 grid grid-cols-1 gap-x-4 gap-y-8">
              <FormField
                control={importForm.control}
                name="importedProjectName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Projectnaam</FormLabel>
                    <FormControl>
                      <Input placeholder="Naam" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Input type="file" onChange={handleChange} />
              <Button variant="default" type="submit" className="w-fit">
                Importeren
              </Button>
            </form>
          </Form>
        </div>
      </PageLayout>
    </div>
  );
}
