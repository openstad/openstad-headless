import { FormObjectSelectField } from '@/components/ui/form-object-select-field';
import InfoDialog from '@/components/ui/info-hover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Heading } from '@/components/ui/typography';
import useResources from '@/hooks/use-resources';
import { useFieldDebounce } from '@/hooks/useFieldDebounce';
import { useSyncDraftForm } from '@/hooks/useWidgetDraft';
import { YesNoSelect } from '@/lib/form-widget-helpers';
import { EditFieldProps } from '@/lib/form-widget-helpers/EditFieldProps';
import type { DocumentMapProps } from '@openstad-headless/document-map/src/document-map';
import * as Switch from '@radix-ui/react-switch';
import { useEffect, useState } from 'react';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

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

const formSchema = z.object({
  resourceId: z.string().optional(),
  entireDocumentVisible: z.enum(['entirely', 'onlyTop']).optional(),
  markerClickBehavior: z.enum(['sidebar', 'popup']).optional(),
  zoom: z.number().optional(),
  minZoom: z.number().optional(),
  maxZoom: z.number().optional(),
  itemsPerPage: z.coerce.number().optional(),
  displayPagination: z.boolean().optional(),
  displaySearchBar: z.boolean().optional(),
  onlyAllowClickOnImage: z.boolean().optional(),
  allowCommentImages: z.boolean().optional(),
  hideCommentsList: z.boolean().optional(),
  hideFilters: z.boolean().optional(),
  hideToggleMarkers: z.boolean().optional(),
  displayLikes: z.boolean().optional(),
  largeDoc: z.boolean().optional(),
});
type FormData = z.infer<typeof formSchema>;

const zoomNumber = z
  .union([z.literal(''), z.coerce.number()], {
    error: 'Vul een getal in.',
  })
  .optional();
const draftSchema = z
  .object({
    zoom: zoomNumber,
    minZoom: zoomNumber,
    maxZoom: zoomNumber,
    itemsPerPage: zoomNumber,
  })
  .passthrough()
  .superRefine((values, ctx) => {
    const { zoom, minZoom, maxZoom } = values;
    if (
      typeof zoom !== 'number' ||
      typeof minZoom !== 'number' ||
      typeof maxZoom !== 'number'
    )
      return;
    if (minZoom >= maxZoom) {
      ctx.addIssue({
        code: 'custom',
        path: ['minZoom'],
        message: 'Waarde kan niet hoger zijn dan het uitzoom niveau',
      });
    }
    if (zoom > maxZoom || zoom < minZoom) {
      ctx.addIssue({
        code: 'custom',
        path: ['zoom'],
        message: 'Waarde moet tussen het in- en uitzoom niveau liggen',
      });
    }
  });

export default function DocumentGeneral(
  props: DocumentMapProps & EditFieldProps<DocumentMapProps>
) {
  const { onFieldChange } = useFieldDebounce(props.onFieldChanged);
  const [accessibilityUrlVisible, setAccessibilityUrlVisible] = useState(
    props.accessibilityUrlVisible || false
  );
  const [definitiveUrlVisible, setDefinitiveUrlVisible] = useState(
    props.definitiveUrlVisible || false
  );

  function onSubmit(values: FormData) {
    props.updateConfig({ ...props, ...values });
  }

  const { data } = useResources(props.projectId);
  const resources: Array<{ id: string | number; title: string }> = data || [];

  const form = useForm<DocumentMapProps>({
    defaultValues: {
      resourceId: props.resourceId || undefined,
      resourceIdRelativePath: props.resourceIdRelativePath ?? '',

      zoom: props.zoom || 1,
      minZoom: props.minZoom || -6,
      maxZoom: props.maxZoom || 10,
      entireDocumentVisible: props.entireDocumentVisible || 'entirely',
      markerClickBehavior: props.markerClickBehavior || 'sidebar',
      itemsPerPage: props?.itemsPerPage || 9999,
      displayPagination: props?.displayPagination || false,
      onlyAllowClickOnImage: props?.onlyAllowClickOnImage || false,
      allowCommentImages: props?.allowCommentImages || false,
      displaySearchBar: props?.displaySearchBar || false,
      hideCommentsList: props?.hideCommentsList || false,
      hideFilters: props?.hideFilters || false,
      hideToggleMarkers: props?.hideToggleMarkers || false,
      displayLikes: props?.displayLikes || false,
      largeDoc: props?.largeDoc || false,
    },
  });

  useSyncDraftForm(form, props.onFieldChanged, {
    schema: draftSchema,
    label: 'Algemeen',
  });

  useEffect(() => {
    const minZoomValue = form.watch('minZoom');
    const maxZoomValue = form.watch('maxZoom');
    const zoomValue = form.watch('zoom');

    if (minZoomValue && maxZoomValue && zoomValue) {
      const minZoom =
        typeof minZoomValue == 'string' ? parseInt(minZoomValue) : minZoomValue;
      const maxZoom =
        typeof maxZoomValue == 'string' ? parseInt(maxZoomValue) : maxZoomValue;
      const zoom =
        typeof zoomValue == 'string' ? parseInt(zoomValue) : zoomValue;

      if (zoom > maxZoom || zoom < minZoom) {
        form.setError('zoom', {
          type: 'manual',
          message: 'Waarde moet tussen het in- en uitzoom niveau liggen',
        });
      } else {
        form.clearErrors('zoom');
      }

      if (minZoom >= maxZoom) {
        form.setError('minZoom', {
          type: 'manual',
          message: 'Waarde kan niet hoger zijn dan het uitzoom niveau',
        });
        form.setError('maxZoom', {
          type: 'manual',
          message: 'Waarde kan niet lager zijn dan het inzoom niveau',
        });
      } else {
        form.clearErrors(['minZoom', 'maxZoom']);
      }
    }
  }, [form.watch('minZoom'), form.watch('maxZoom'), form.watch('zoom')]);

  const resourceIdValue = form.watch('resourceId');

  return (
    <Form {...form} className="p-6 bg-white rounded-md">
      <Heading size="xl" className="mb-4">
        Document instellingen
      </Heading>
      <Separator className="mb-4" />
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4 lg:w-1/2">
        <FormObjectSelectField
          form={form}
          fieldName="resourceId"
          fieldLabel="Koppel aan een specifieke inzending"
          items={resources}
          keyForValue="id"
          label={(resource) => `${resource.id} ${resource.title}`}
          onFieldChanged={props.onFieldChanged}
          noSelection="Niet koppelen - beschrijf het path of gebruik queryparam openstadResourceId"
        />
        {!resourceIdValue ? (
          <FormField
            control={form.control}
            name="resourceIdRelativePath"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Geen specifieke inzending gekoppeld?</FormLabel>
                <em className="text-xs">
                  Beschrijf hoe de inzending gehaald wordt uit de url:
                  (/pad/naar/[id]) of laat leeg om terug te vallen op
                  ?openstadResourceId
                </em>
                <FormControl>
                  <Input
                    {...field}
                    onChange={(e) => {
                      onFieldChange(field.name, e.target.value);
                      field.onChange(e);
                    }}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ) : null}

        <FormField
          control={form.control}
          name="minZoom"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Maximale zoomniveau voor uitzoomen
                <InfoDialog content="Dit is het maximale niveau waarop gebruikers kunnen uitzoomen op de kaart. Hoe kleiner het ingevulde getal, hoe verder gebruikers kunnen uitzoomen om meer detail te zien." />
              </FormLabel>
              <FormControl>
                <Input
                  placeholder="-6"
                  defaultValue={field.value}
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
          name="maxZoom"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Maximale zoomniveau voor inzoomen
                <InfoDialog content="Dit is het maximale niveau waarop gebruikers kunnen inzoomen op de kaart. Hoe hoger het ingevulde getal, hoe verder gebruikers kunnen inzoomen om meer detail te zien." />
              </FormLabel>
              <FormControl>
                <Input
                  placeholder="10"
                  defaultValue={field.value}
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
          name="displayLikes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Toon de likes widget</FormLabel>
              {YesNoSelect(field, props)}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="largeDoc"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Grotere weergave voor het document</FormLabel>
              {YesNoSelect(field, props)}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="entireDocumentVisible"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Welk gedeelte van de afbeelding moet zichtbaar zijn als de
                widget is ingeladen?
              </FormLabel>
              <Select
                onValueChange={(value) => {
                  field.onChange(value);
                  props.onFieldChanged(field.name, value);
                }}
                value={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Standaard" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="entirely">
                    Hele afbeelding zichtbaar
                  </SelectItem>
                  <SelectItem value="onlyTop">Focus op de bovenkant</SelectItem>
                </SelectContent>
              </Select>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="markerClickBehavior"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Gedrag bij klikken op een marker</FormLabel>
              <FormDescription>
                Kies hoe een reactie opent wanneer iemand op een marker klikt.
                In de pop-up weergave wordt dezelfde reactie getoond als in de
                zijbalk, zonder antwoorden of antwoordknop.
              </FormDescription>
              <Select
                onValueChange={(value) => {
                  field.onChange(value);
                  props.onFieldChanged(field.name, value);
                }}
                value={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Standaard" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="sidebar">
                    Toon reactie in de zijbalk
                  </SelectItem>
                  <SelectItem value="popup">
                    Toon reactie in een pop-up
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormItem>
          )}
        />

        {form.watch('markerClickBehavior') === 'popup' && (
          <FormField
            control={form.control}
            name="hideCommentsList"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Reactielijst verbergen</FormLabel>
                <FormDescription>
                  Gebruik dit als reacties alleen via de marker pop-up zichtbaar
                  moeten zijn en niet meer in de zijbalk hoeven te staan.
                </FormDescription>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        {form.watch('markerClickBehavior') === 'popup' &&
          form.watch('hideCommentsList') && (
            <>
              <FormField
                control={form.control}
                name="hideFilters"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Filter-, zoek- en sorteeropties verbergen
                    </FormLabel>
                    <FormDescription>
                      Verberg de balk met filters, zoekfunctie en
                      sorteermogelijkheden.
                    </FormDescription>
                    {YesNoSelect(field, props)}
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="hideToggleMarkers"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Markers aan/uit-knop verbergen</FormLabel>
                    <FormDescription>
                      Verberg de knop waarmee markers aan of uit kunnen worden
                      gezet.
                    </FormDescription>
                    {YesNoSelect(field, props)}
                    <FormMessage />
                  </FormItem>
                )}
              />
            </>
          )}

        <FormField
          control={form.control}
          name="onlyAllowClickOnImage"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Alleen markers op de afbeelding toelaten?</FormLabel>
              <FormDescription>
                Als dit aan staat kunnen gebruikers alleen op de afbeelding
                klikken en niet op de ruimte er omheen.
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
              <FormMessage />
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
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="displayPagination"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Paginering tonen</FormLabel>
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
              <FormMessage />
            </FormItem>
          )}
        />
        {!!form.watch('displayPagination') && (
          <FormField
            control={form.control}
            name="itemsPerPage"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Hoeveelheid items per pagina</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    {...field}
                    placeholder="9999"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="displaySearchBar"
          render={({ field }) => (
            <FormItem className="col-span-1">
              <FormLabel>Zoekbalk tonen</FormLabel>
              {YesNoSelect(field, props)}
              <FormMessage />
            </FormItem>
          )}
        />
      </form>
    </Form>
  );
}
