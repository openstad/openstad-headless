import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Heading } from '@/components/ui/typography';
import { useFieldDebounce } from '@/hooks/useFieldDebounce';
import { useSyncDraftForm } from '@/hooks/useWidgetDraft';
import { YesNoSelect } from '@/lib/form-widget-helpers';
import { EditFieldProps } from '@/lib/form-widget-helpers/EditFieldProps';
import { zodResolver } from '@hookform/resolvers/zod';
import { AccountWidgetProps } from '@openstad-headless/account/src/account';
import React from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

const formSchema = z.object({
  allowNickname: z.boolean(),
  allowUserEdit: z.boolean().optional(),
  loginButtonText: z.string().optional(),
  loginRequiredText: z.string().optional(),
  showLogoutButton: z.boolean().optional(),
  showEmailConsentField: z.boolean().optional(),
  allowAvatar: z.boolean().optional(),
  showNotificationSettings: z.boolean().optional(),
  showFollows: z.boolean().optional(),
});
type Formdata = z.infer<typeof formSchema>;

export default function AccountDisplay(
  props: AccountWidgetProps & EditFieldProps<AccountWidgetProps>
) {
  function onSubmit(values: Formdata) {
    props.updateConfig({ ...props, ...values });
  }

  const form = useForm<Formdata>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: {
      allowNickname: props.allowNickname || false,
      allowUserEdit: props.allowUserEdit,
      showLogoutButton: props.showLogoutButton || false,
      loginButtonText:
        typeof props.loginButtonText === 'undefined'
          ? 'Inloggen'
          : props.loginButtonText,
      loginRequiredText:
        typeof props.loginRequiredText === 'undefined'
          ? 'Je moet ingelogd zijn om verder te gaan.'
          : props.loginRequiredText,
      showEmailConsentField: props.showEmailConsentField || false,
      allowAvatar: props.allowAvatar || false,
      showNotificationSettings: props.showNotificationSettings || false,
      showFollows: props.showFollows || false,
    },
  });

  const { onFieldChange } = useFieldDebounce(props.onFieldChanged);
  useSyncDraftForm(form, props.onFieldChanged, {
    schema: formSchema,
    label: 'Instellingen',
  });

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
          name="allowNickname"
          render={({ field }) => (
            <FormItem className="col-span-1">
              <FormLabel>Gebruikersnaam toestaan</FormLabel>
              {YesNoSelect(field, props)}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="allowUserEdit"
          render={({ field }) => (
            <FormItem className="col-span-1">
              <FormLabel>Bewerken toestaan</FormLabel>
              {YesNoSelect(field, props)}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="showEmailConsentField"
          render={({ field }) => (
            <FormItem className="col-span-1">
              <FormLabel>Toon veld voor e-mail toestemming</FormLabel>
              <FormDescription>
                Hiermee kan een gebruiker aangeven e-mails te willen ontvangen
                wanneer iemand reageert op zijn of haar inzending of reactie.
                Dit werkt alleen als e-mailnotificaties ook zijn ingeschakeld in
                de instellingen van de inzending- en reactie-widgets.
              </FormDescription>
              {YesNoSelect(field, props)}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="allowAvatar"
          render={({ field }) => (
            <FormItem className="col-span-1">
              <FormLabel>Profielfoto toestaan</FormLabel>
              <FormDescription>
                Deelnemers kunnen een foto uploaden. Die wordt getoond bij hun
                naam in reacties en inzendingen.
              </FormDescription>
              {YesNoSelect(field, props)}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="showNotificationSettings"
          render={({ field }) => (
            <FormItem className="col-span-1">
              <FormLabel>Toon meldingen-instellingen</FormLabel>
              <FormDescription>
                Deelnemers kiezen per groep (mijn bijdragen, wat ik volg) en per
                onderwerp welke e-mails ze willen ontvangen. Vervangt het veld
                voor e-mail toestemming hierboven.
              </FormDescription>
              {YesNoSelect(field, props)}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="showFollows"
          render={({ field }) => (
            <FormItem className="col-span-1">
              <FormLabel>Toon &quot;Wat ik volg&quot;</FormLabel>
              <FormDescription>
                Een lijst van gevolgde projecten, thema&apos;s en inzendingen,
                met een knop om te stoppen met volgen. Volgen gaat met de
                Volgen-widget.
              </FormDescription>
              {YesNoSelect(field, props)}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="showLogoutButton"
          render={({ field }) => (
            <FormItem className="col-span-1">
              <FormLabel>Toon uitlogknop</FormLabel>
              {YesNoSelect(field, props)}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="loginButtonText"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Tekst voor de inlogknop</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  onChange={(e) => {
                    field.onChange(e);
                    onFieldChange(field.name, e.target.value);
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="loginRequiredText"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Tekst die getoond wordt boven de inlogknop</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  onChange={(e) => {
                    field.onChange(e);
                    onFieldChange(field.name, e.target.value);
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </form>
    </Form>
  );
}
