import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Heading } from '@/components/ui/typography';
import { useFieldDebounce } from '@/hooks/useFieldDebounce';
import { useSyncDraftForm } from '@/hooks/useWidgetDraft';
import { EditFieldProps } from '@/lib/form-widget-helpers/EditFieldProps';
import { zodResolver } from '@hookform/resolvers/zod';
import { AccountWidgetProps } from '@openstad-headless/account/src/account';
import { useRouter } from 'next/router';
import React from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

const formSchema = z.object({
  overview_title: z.string().optional(),
  overview_description: z.string().optional(),
  info_title: z.string().optional(),
  info_description: z.string().optional(),
  user_title: z.string().optional(),
  user_description: z.string().optional(),
  notifications_title: z.string().optional(),
  notifications_description: z.string().optional(),
  follows_title: z.string().optional(),
  follows_description: z.string().optional(),
  noFollowsText: z.string().optional(),
});

// Texts for the notifications and follows sections; empty means the widget's
// own default text.
const sectionTextFields: Array<{ name: keyof Formdata; label: string }> = [
  { name: 'notifications_title', label: 'Meldingen titel' },
  { name: 'notifications_description', label: 'Meldingen beschrijving' },
  { name: 'follows_title', label: '"Wat ik volg" titel' },
  { name: 'follows_description', label: '"Wat ik volg" beschrijving' },
  { name: 'noFollowsText', label: 'Tekst als iemand nog niets volgt' },
];
type Formdata = z.infer<typeof formSchema>;

export default function AccountContent(
  props: AccountWidgetProps & EditFieldProps<AccountWidgetProps>
) {
  const { onFieldChange } = useFieldDebounce(props.onFieldChanged);

  const router = useRouter();

  const projectId = router.query.project as string;

  function onSubmit(values: Formdata) {
    props.updateConfig({ ...props, ...values });
  }

  const form = useForm<Formdata>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: {
      overview_title: props.overview_title,
      overview_description: props.overview_description,
      info_title: props.info_title,
      info_description: props.info_description,
      user_title: props.user_title || 'Mijn gegevens voor deze site',
      user_description:
        props.user_description ||
        'Deze gegevens zijn alleen van toepassing op deze website.',
      notifications_title: props.notifications_title || '',
      notifications_description: props.notifications_description || '',
      follows_title: props.follows_title || '',
      follows_description: props.follows_description || '',
      noFollowsText: props.noFollowsText || '',
    },
  });

  useSyncDraftForm(form, props.onFieldChanged, {
    schema: formSchema,
    label: 'Content',
  });

  return (
    <Form {...form} className="p-6 bg-white rounded-md">
      <Heading size="xl" className="mb-4">
        Content
      </Heading>
      <Separator className="mb-4" />
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4 lg:w-1/2">
        <FormField
          control={form.control}
          name="overview_title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Overzicht titel</FormLabel>
              <FormControl>
                <Input
                  defaultValue={field.value}
                  onChange={(e) => {
                    field.onChange(e);
                    onFieldChange(field.name, e.target.value);
                  }}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="overview_description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Overzicht beschrijving</FormLabel>
              <FormControl>
                <Input
                  defaultValue={field.value}
                  onChange={(e) => {
                    field.onChange(e);
                    onFieldChange(field.name, e.target.value);
                  }}
                />
              </FormControl>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="info_title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Persoonlijke gegevens titel</FormLabel>
              <FormControl>
                <Input
                  defaultValue={field.value}
                  onChange={(e) => {
                    field.onChange(e);
                    onFieldChange(field.name, e.target.value);
                  }}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="info_description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Persoonlijke gegevens beschrijving</FormLabel>
              <FormControl>
                <Input
                  defaultValue={field.value}
                  onChange={(e) => {
                    field.onChange(e);
                    onFieldChange(field.name, e.target.value);
                  }}
                />
              </FormControl>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="user_title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Gebruikersnaam titel </FormLabel>
              <FormControl>
                <Input
                  defaultValue={field.value}
                  onChange={(e) => {
                    field.onChange(e);
                    onFieldChange(field.name, e.target.value);
                  }}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="user_description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Gebruikersnaam beschrijving</FormLabel>
              <FormControl>
                <Input
                  defaultValue={field.value}
                  onChange={(e) => {
                    field.onChange(e);
                    onFieldChange(field.name, e.target.value);
                  }}
                />
              </FormControl>
            </FormItem>
          )}
        />
        {sectionTextFields.map((textField) => (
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
              </FormItem>
            )}
          />
        ))}
      </form>
    </Form>
  );
}
