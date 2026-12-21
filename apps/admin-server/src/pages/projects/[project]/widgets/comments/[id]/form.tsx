import {
  Form,
  FormControl,
  FormDescription,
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
import * as Switch from '@radix-ui/react-switch';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

import { ArgumentWidgetTabProps } from '.';

const formSchema = z.object({
  formIntro: z.string(),
  placeholder: z.string(),
  loginText: z.string().optional(),
  allowCommentImages: z.boolean().optional(),
});

export default function ArgumentsForm(
  props: ArgumentWidgetTabProps & EditFieldProps<ArgumentWidgetTabProps>
) {
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: {
      formIntro: props.formIntro ?? '',
      loginText: props.loginText ?? '',
      placeholder: props?.placeholder ?? '',
      allowCommentImages: props.allowCommentImages || false,
    },
  });

  function onSubmit(values: z.infer<typeof formSchema>) {
    props.updateConfig({ ...props, ...values });
  }

  const { onFieldChange } = useFieldDebounce(props.onFieldChanged);
  useSyncDraftForm(form, props.onFieldChanged, {
    schema: formSchema,
    label: props.customTitle || 'Formulier',
  });

  return (
    <div className="p-6 bg-white rounded-md">
      <Form {...form}>
        <Heading size="xl">{props.customTitle || 'Formulier'}</Heading>
        <Separator className="my-4" />
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={form.control}
            name="formIntro"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Formulier intro</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Typ hier de intro tekst"
                    {...field}
                    onChange={(e) => {
                      onFieldChange(field.name, e.target.value);
                      field.onChange(e);
                    }}
                  />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="placeholder"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Placeholder tekst</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Dit wordt weergegeven wanneer er nog niets is ingevuld door de gebruiker."
                    {...field}
                    onChange={(e) => {
                      onFieldChange(field.name, e.target.value);
                      field.onChange(e);
                    }}
                  />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="loginText"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Inlogtekst</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Dit wordt weergegeven wanneer de gebruiker nog niet is ingelogd."
                    {...field}
                    onChange={(e) => {
                      onFieldChange(field.name, e.target.value);
                      field.onChange(e);
                    }}
                  />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="allowCommentImages"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Afbeelding toevoegen bij een reactie toestaan
                </FormLabel>
                <FormDescription>
                  Bezoekers kunnen bij hun reactie of antwoord één afbeelding
                  uploaden (JPG, PNG of WebP, maximaal 10 MB).
                </FormDescription>
                <FormControl>
                  <Switch.Root
                    className="block w-[50px] h-[25px] bg-stone-300 rounded-full relative focus:shadow-[0_0_0_2px] focus:shadow-black data-[state=checked]:bg-primary outline-none cursor-default"
                    onCheckedChange={(e: boolean) => {
                      props.onFieldChanged(field.name, e);
                      field.onChange(e);
                    }}
                    checked={field.value}>
                    <Switch.Thumb className="block w-[21px] h-[21px] bg-white rounded-full transition-transform duration-100 translate-x-0.5 will-change-transform data-[state=checked]:translate-x-[27px]" />
                  </Switch.Root>
                </FormControl>
              </FormItem>
            )}
          />
        </form>
      </Form>
    </div>
  );
}
