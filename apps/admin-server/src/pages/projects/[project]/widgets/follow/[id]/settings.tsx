import { FormObjectSelectField } from '@/components/ui/form-object-select-field';
import { Separator } from '@/components/ui/separator';
import { Heading } from '@/components/ui/typography';
import useResources from '@/hooks/use-resources';
import useTags from '@/hooks/use-tags';
import { useFieldDebounce } from '@/hooks/useFieldDebounce';
import { useSyncDraftForm } from '@/hooks/useWidgetDraft';
import { EditFieldProps } from '@/lib/form-widget-helpers/EditFieldProps';
import { zodResolver } from '@hookform/resolvers/zod';
import React from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

import { FollowWidgetTabProps } from '.';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '../../../../../../components/ui/form';
import { Input } from '../../../../../../components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../../../../../components/ui/select';

const formSchema = z.object({
  targetType: z.enum(['resource', 'tag']),
  resourceId: z.string().optional(),
  tagId: z.string().optional(),
  followLabel: z.string().optional(),
  followingLabel: z.string().optional(),
  description: z.string().optional(),
  loginText: z.string().optional(),
});
type FormData = z.infer<typeof formSchema>;

const textFields: Array<{
  name: keyof FormData;
  label: string;
  description?: string;
}> = [
  {
    name: 'followLabel',
    label: 'Tekst op de knop',
    description: 'Laat leeg voor "Volg deze inzending" of "Volg dit thema".',
  },
  {
    name: 'followingLabel',
    label: 'Tekst op de knop als je al volgt',
    description: 'Laat leeg voor "Je volgt dit".',
  },
  { name: 'description', label: 'Uitleg boven de knop' },
  {
    name: 'loginText',
    label: 'Tekst voor bezoekers die niet zijn ingelogd',
    description:
      'Laat leeg voor "Log in om te volgen en e-mails te ontvangen."',
  },
];

export default function FollowSettings(
  props: FollowWidgetTabProps & EditFieldProps<FollowWidgetTabProps>
) {
  const { onFieldChange } = useFieldDebounce(props.onFieldChanged);
  const { data: resourceData } = useResources(props.projectId);
  const resources: Array<{ id: string | number; title: string }> =
    resourceData || [];
  const { data: tagData } = useTags(props.projectId);
  const tags: Array<{ id: string | number; name: string; type?: string }> =
    Array.isArray(tagData) ? tagData : [];

  function onSubmit(values: FormData) {
    props.updateConfig({ ...props, ...values });
  }

  const form = useForm<FormData>({
    resolver: zodResolver<any>(formSchema),
    defaultValues: {
      targetType: props?.targetType || 'resource',
      resourceId: props?.resourceId ? String(props.resourceId) : '',
      tagId: props?.tagId ? String(props.tagId) : '',
      followLabel: props?.followLabel || '',
      followingLabel: props?.followingLabel || '',
      description: props?.description || '',
      loginText: props?.loginText || '',
    },
  });

  useSyncDraftForm(form, props.onFieldChanged, {
    schema: formSchema,
    label: 'Instellingen',
  });

  const targetType = form.watch('targetType');

  return (
    <Form {...form} className="p-6 bg-white rounded-md">
      <Heading size="xl" className="mb-4">
        Instellingen
      </Heading>
      <Separator className="mb-4" />
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4 lg:w-1/2">
        <FormField
          control={form.control}
          name="targetType"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Wat volgt de deelnemer?</FormLabel>
              <Select
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value);
                  props.onFieldChanged?.(field.name, value);
                }}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Kies wat gevolgd wordt" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="resource">Een inzending</SelectItem>
                  <SelectItem value="tag">Een thema (tag)</SelectItem>
                </SelectContent>
              </Select>
              <FormDescription>
                Volgers krijgen een e-mail bij nieuwe reacties en
                statuswijzigingen (inzending) of nieuwe inzendingen (thema). Na
                5 e-mails op een dag worden de berichten gebundeld tot één
                e-mail per 2 uur. Een heel project volgen kan niet. Deelnemers
                kiezen in de accountgegevens-widget welke e-mails ze willen
                ontvangen.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {targetType === 'resource' ? (
          <FormObjectSelectField
            form={form}
            fieldName="resourceId"
            fieldLabel="Koppel aan een specifieke inzending"
            items={resources}
            keyForValue="id"
            label={(resource) => `${resource.id} ${resource.title}`}
            onFieldChanged={props.onFieldChanged}
            noSelection="Niet koppelen (gebruik queryparam openstadResourceId)"
          />
        ) : null}

        {targetType === 'tag' ? (
          <FormObjectSelectField
            form={form}
            fieldName="tagId"
            fieldLabel="Thema"
            items={tags}
            keyForValue="id"
            label={(tag) => (tag.type ? `${tag.name} (${tag.type})` : tag.name)}
            onFieldChanged={props.onFieldChanged}
            noSelection="Kies een thema"
          />
        ) : null}

        {textFields.map((textField) => (
          <FormField
            key={textField.name}
            control={form.control}
            name={textField.name}
            render={({ field }) => (
              <FormItem>
                <FormLabel>{textField.label}</FormLabel>
                <FormControl>
                  <Input
                    defaultValue={field.value}
                    onChange={(e) => {
                      field.onChange(e);
                      onFieldChange(field.name, e.target.value);
                    }}
                  />
                </FormControl>
                {textField.description ? (
                  <FormDescription>{textField.description}</FormDescription>
                ) : null}
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
      </form>
    </Form>
  );
}
