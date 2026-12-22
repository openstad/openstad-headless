import { ImageUploader } from '@/components/image-uploader';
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
import {
  useRegisterFormSave,
  validateForSave,
} from '@/components/ui/save-controller';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Heading } from '@/components/ui/typography';
import useDatalayer from '@/hooks/use-datalayer';
import { useSyncFormDefaults } from '@/hooks/useSyncFormDefaults';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useRouter } from 'next/router';
import { useCallback } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import * as z from 'zod';

const formSchema = z.object({
  name: z.string(),
  layer: z.string(),
  icon: z
    .array(z.object({ url: z.string() }))
    .or(z.object({}))
    .optional()
    .default([]),
  iconUploader: z.string(),
});

export default function ProjectDatalayerEdit() {
  const router = useRouter();
  const { project, id } = router.query;
  const { data, isLoading, updateDatalayer } = useDatalayer(id as string);

  const defaults = useCallback(
    () => ({
      name: data?.name || null,
      layer: JSON.stringify(data?.layer),
      icon: data?.icon || [],
      iconUploader: '',
    }),
    [data]
  );

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: {},
  });

  useSyncFormDefaults(form, defaults, data);

  const save = useCallback(async () => {
    const valid = await validateForSave(form);
    if (!valid) {
      throw new Error('Controleer de gemarkeerde velden.');
    }
    const values = formSchema.parse(form.getValues());
    const datalayer = await updateDatalayer(
      values.name,
      values.layer,
      values.icon
    );
    if (!datalayer) {
      throw new Error(
        'De kaartlaag die is meegegeven lijkt niet helemaal te kloppen.'
      );
    }
  }, [form, updateDatalayer]);

  useRegisterFormSave(form, save);

  const { fields: iconField, remove: removeImage } = useFieldArray({
    control: form.control,
    name: 'icon',
  });

  return (
    <div>
      <PageLayout
        breadcrumbs={[
          {
            name: 'Projecten',
            url: '/projects',
          },
          {
            name: 'Polygonen',
            url: `/projects/${project}/areas`,
          },
          {
            name: 'Kaartlaag aanpassen',
            url: `/projects/${project}/areas/layers/${id}`,
          },
        ]}>
        <div className="p-6 bg-white rounded-md">
          <Form {...form}>
            <Heading size="xl">Aanpassen</Heading>
            <Separator className="my-4" />
            <div className="lg:w-1/2 grid grid-cols-1 gap-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Naam</FormLabel>
                    <FormControl>
                      <Input placeholder="" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <ImageUploader
                form={form}
                fieldName="iconUploader"
                imageLabel="Icoon op de kaart"
                description="De ideale afmetingen voor een icoon zijn 30x40 pixels."
                allowedTypes={['image/*']}
                onImageUploaded={(imageResult) => {
                  form.setValue('icon', [imageResult], { shouldDirty: true });
                  form.resetField('iconUploader');
                  form.trigger('icon');
                }}
                project={project as string}
              />
              <div className="space-y-2 col-span-full md:col-span-1 flex flex-col">
                {iconField.length > 0 && (
                  <>
                    <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                      Geüpload icoon
                    </label>
                    <section className="grid col-span-full grid-cols-3 gap-x-4 gap-y-8 ">
                      {iconField.map(({ id, url }, index) => {
                        return (
                          <div key={id} className="relative">
                            <img src={url} alt={url} />
                            <Button
                              color="red"
                              onClick={() => {
                                removeImage(index);
                              }}
                              className="absolute right-0 top-0">
                              <X size={24} />
                            </Button>
                          </div>
                        );
                      })}
                    </section>
                  </>
                )}
              </div>

              <FormField
                control={form.control}
                name="layer"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Kaartlaag</FormLabel>
                    <FormControl>
                      <Textarea placeholder="" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </Form>
        </div>
      </PageLayout>
    </div>
  );
}
