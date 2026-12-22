import { CheckboxList } from '@/components/checkbox-list';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Heading } from '@/components/ui/typography';
import useTags from '@/hooks/use-tags';
import { useFieldDebounce } from '@/hooks/useFieldDebounce';
import { useSyncDraftForm } from '@/hooks/useWidgetDraft';
import { YesNoSelect, undefinedToTrueOrProp } from '@/lib/form-widget-helpers';
import { EditFieldProps } from '@/lib/form-widget-helpers/EditFieldProps';
import { zodResolver } from '@hookform/resolvers/zod';
import { ResourceDetailWidgetProps } from '@openstad-headless/resource-detail/src/resource-detail';
import { useRouter } from 'next/router';
import React from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

type ShareOption =
  'facebook' | 'x' | 'mail' | 'whatsapp' | 'linkedin' | 'copylink';
const shareOptions: [ShareOption, ...ShareOption[]] = [
  'facebook',
  'x',
  'mail',
  'whatsapp',
  'linkedin',
  'copylink',
];

const shareOptionLabels: Record<ShareOption, string> = {
  facebook: 'Facebook',
  x: 'X',
  mail: 'E-mail',
  whatsapp: 'WhatsApp',
  linkedin: 'LinkedIn',
  copylink: 'Kopieer link',
};

type ShareItem = { value: ShareOption; label: string };

const shareItems: ShareItem[] = shareOptions.map((value) => ({
  value,
  label: shareOptionLabels[value],
}));

const formSchema = z.object({
  headingLevel: z.coerce.number().optional(),
  displayImage: z.boolean(),
  displayImageDescription: z.boolean(),
  displayTitle: z.boolean(),
  displayModBreak: z.boolean().optional(),
  displayDescription: z.boolean(),
  displayDescriptionExpandable: z.boolean(),
  displayDescriptionExpandable_expandBeforeText: z.string().optional(),
  displayDescriptionExpandable_expandAfterText: z.string().optional(),
  displayDescriptionExpandable_visibleLines: z.string().optional(),
  descriptionHeadingLevel: z.string().optional(),
  displaySummary: z.boolean(),
  displayUser: z.boolean(),
  displayDate: z.boolean(),
  displayBudget: z.boolean(),
  displayLocation: z.boolean(),
  displayLocationAddress: z.boolean().optional(),
  displayTags: z.boolean(),
  displaySocials: z.boolean(),
  displayStatus: z.boolean(),
  displayStatusBar: z.boolean(),
  displayLikes: z.boolean(),
  displayDocuments: z.boolean(),
  displayEditResourceButton: z.boolean().optional(),
  documentsTitle: z.string().optional(),
  documentsDesc: z.string().optional(),
  clickableImage: z.boolean(),
  urlWithResourceFormForEditing: z.string().optional(),
  displayDeleteButton: z.boolean().optional(),
  displayDeleteEditButtonOnTop: z.boolean().optional(),
  displayTimeline: z.boolean().optional(),
  collapseTagType: z.string().optional(),
  collapseTagLabel: z.string().optional(),
  selectedSocialShareOptions: z.array(z.enum(shareOptions)).optional(),
  displayVoteLinkButton: z.boolean().optional(),
  voteLinkPageUrl: z.string().optional(),
  voteLinkTitle: z.string().optional(),
  voteLinkButtonText: z.string().optional(),
});

const defaultShareValues: ShareOption[] = [...shareOptions];

export default function WidgetResourceDetailDisplay(
  props: ResourceDetailWidgetProps & EditFieldProps<ResourceDetailWidgetProps>
) {
  type FormData = z.infer<typeof formSchema>;

  async function onSubmit(values: FormData) {
    props.updateConfig({ ...props, ...values });
  }

  const router = useRouter();
  const { project } = router.query;
  const { data: allTags } = useTags(project as string);
  const tagTypes: string[] = Array.isArray(allTags)
    ? allTags.reduce((types: string[], tag: any) => {
        if (tag?.type && !types.includes(tag.type)) types.push(tag.type);
        return types;
      }, [])
    : [];

  const { onFieldChange } = useFieldDebounce(props.onFieldChanged);

  const form = useForm<FormData>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: {
      headingLevel: props?.headingLevel || 2,
      displayImage: undefinedToTrueOrProp(props?.displayImage),
      displayImageDescription: undefinedToTrueOrProp(
        props?.displayImageDescription
      ),
      displayDescriptionExpandable:
        props?.displayDescriptionExpandable || false,
      displayDescriptionExpandable_expandBeforeText:
        props?.displayDescriptionExpandable_expandBeforeText || 'Lees meer',
      displayDescriptionExpandable_expandAfterText:
        props?.displayDescriptionExpandable_expandAfterText || 'Lees minder',
      displayDescriptionExpandable_visibleLines:
        props?.displayDescriptionExpandable_visibleLines || '4',
      descriptionHeadingLevel: props?.descriptionHeadingLevel || '3',
      displayTitle: undefinedToTrueOrProp(props?.displayTitle),
      displayModBreak: undefinedToTrueOrProp(props?.displayModBreak),
      displaySummary: undefinedToTrueOrProp(props?.displaySummary),
      displayDescription: undefinedToTrueOrProp(props?.displayDescription),
      displayUser: undefinedToTrueOrProp(props?.displayUser),
      displayDate: undefinedToTrueOrProp(props?.displayDate),
      displayBudget: undefinedToTrueOrProp(props?.displayBudget),
      displayLocation: undefinedToTrueOrProp(props?.displayLocation),
      displayLocationAddress: props?.displayLocationAddress || false,
      displayTags: undefinedToTrueOrProp(props?.displayTags),
      displaySocials: undefinedToTrueOrProp(props?.displaySocials),
      displayStatus: undefinedToTrueOrProp(props?.displayStatus),
      displayStatusBar: undefinedToTrueOrProp(props?.displayStatusBar),
      displayLikes: undefinedToTrueOrProp(props?.displayLikes),
      displayDocuments: undefinedToTrueOrProp(props?.displayDocuments),
      clickableImage: props?.clickableImage || false,
      documentsTitle: props?.documentsTitle || '',
      documentsDesc: props?.documentsDesc || '',
      displayEditResourceButton: props?.displayEditResourceButton || false,
      displayDeleteButton: undefinedToTrueOrProp(props?.displayDeleteButton),
      urlWithResourceFormForEditing: props?.urlWithResourceFormForEditing || '',
      displayDeleteEditButtonOnTop:
        props?.displayDeleteEditButtonOnTop || false,
      displayTimeline: props?.displayTimeline || false,
      collapseTagType: props?.collapseTagType ?? '',
      collapseTagLabel: props?.collapseTagLabel ?? '',
      selectedSocialShareOptions:
        typeof props?.selectedSocialShareOptions === 'undefined'
          ? defaultShareValues
          : props?.selectedSocialShareOptions || [],
      displayVoteLinkButton: props?.displayVoteLinkButton || false,
      voteLinkPageUrl: props?.voteLinkPageUrl ?? '',
      voteLinkTitle: props?.voteLinkTitle ?? 'Steun dit plan!',
      voteLinkButtonText: props?.voteLinkButtonText ?? 'Ga naar de stempagina',
    },
  });

  useSyncDraftForm(form, props.onFieldChanged, {
    schema: formSchema,
    label: 'Weergave',
  });

  return (
    <div className="p-6 bg-white rounded-md">
      <Form {...form}>
        <Heading size="xl">Weergave</Heading>
        <Separator className="my-4" />
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="lg:w-3/4 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="headingLevel"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Kopniveau van de titel</FormLabel>
                <Select
                  value={String(field.value ?? 2)}
                  onValueChange={(e) => field.onChange(Number(e))}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Kies kopniveau" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="1">Kop 1 (h1)</SelectItem>
                    <SelectItem value="2">Kop 2 (h2)</SelectItem>
                    <SelectItem value="3">Kop 3 (h3)</SelectItem>
                    <SelectItem value="4">Kop 4 (h4)</SelectItem>
                  </SelectContent>
                </Select>
                <FormDescription>
                  Kies zo dat de titel aansluit op de koppen eromheen. Kop 1
                  alleen als deze widget de hoofdinhoud van de pagina is — dat
                  is bijvoorbeeld het geval als &quot;Inzending titel gebruiken
                  als paginatitel&quot; aanstaat. Er mag maar één h1 per pagina
                  zijn, dus niet doen als de pagina zelf al een titelkop heeft
                  of als er meerdere van deze widgets op één pagina staan.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="displayImage"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Afbeelding weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="displayImageDescription"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Beschrijving van de afbeelding tonen</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="displayTitle"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Titel weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="displayModBreak"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Officiële reactie weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="displayUser"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Gebruiker weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="displayDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Publicatiedatum weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="displayBudget"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Budget weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="displaySummary"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Samenvatting weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          <div>
            <FormField
              control={form.control}
              name="displayDescription"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Beschrijving weergeven</FormLabel>
                  {YesNoSelect(field, props)}
                  <FormMessage />
                </FormItem>
              )}
            />
            {form.watch('displayDescription') && (
              <div className="bg-stone-100 p-4 mt-4 rounded-md border border-stone-200">
                <FormField
                  control={form.control}
                  name="displayDescriptionExpandable"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Uitklapbaar</FormLabel>
                      <FormDescription>
                        Als je dit aanzet, wordt de beschrijving standaard
                        ingeklapt weergegeven met een &apos;Lees meer&apos;
                        knop.
                      </FormDescription>
                      {YesNoSelect(field, props)}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {form.watch('displayDescriptionExpandable') && (
                  <>
                    <div className="flex gap-4 mt-4 mb-4">
                      <FormField
                        control={form.control}
                        name="displayDescriptionExpandable_expandBeforeText"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              Tekst voor de &apos;Lees meer&apos; knop
                            </FormLabel>
                            <FormControl>
                              <Input {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="displayDescriptionExpandable_expandAfterText"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              Tekst voor de &apos;Lees minder&apos; knop
                            </FormLabel>
                            <FormControl>
                              <Input {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <FormField
                      control={form.control}
                      name="displayDescriptionExpandable_visibleLines"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            Aantal zichtbare regels (0 - 10)
                          </FormLabel>
                          <FormControl>
                            <Input {...field} min={0} max={10} type="number" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </>
                )}
              </div>
            )}
            {form.watch('displayDescription') && (
              <FormField
                control={form.control}
                name="descriptionHeadingLevel"
                render={({ field }) => (
                  <FormItem className="mt-4">
                    <FormLabel>Heading-niveau opmaak in beschrijving</FormLabel>
                    <FormDescription>
                      Bepaalt als welk kopniveau een &apos;Heading&apos; uit de
                      tekstopmaak van de inzender wordt weergegeven.
                    </FormDescription>
                    <Select
                      onValueChange={(value) => {
                        field.onChange(value);
                        props.onFieldChanged(field.name, value);
                      }}
                      value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecteer een optie" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={'2'}>Heading 2 (H2)</SelectItem>
                        <SelectItem value={'3'}>Heading 3 (H3)</SelectItem>
                        <SelectItem value={'4'}>Heading 4 (H4)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
          </div>
          <FormField
            control={form.control}
            name="displayLocation"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Plaats weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="displayLocationAddress"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Adres (straat en woonplaats) weergeven bij plaats
                </FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="displayTags"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Gekoppelde tags weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          {form.watch('displayTags') && (
            <div className="bg-stone-100 p-4 rounded-md border border-stone-200 col-span-full lg:w-3/4 grid grid-cols-1 lg:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="collapseTagType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Tag type samenvouwen bij volledige selectie
                    </FormLabel>
                    <FormDescription>
                      Wanneer een inzending álle tags van dit type heeft, wordt
                      in plaats van alle losse tags één label getoond.
                    </FormDescription>
                    <Select
                      value={field.value || ''}
                      onValueChange={(value) => {
                        const next = value === 'none' ? '' : value;
                        field.onChange(next);
                        props.onFieldChanged?.('collapseTagType', next);
                      }}>
                      <SelectTrigger>
                        <SelectValue placeholder="Geen" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Geen</SelectItem>
                        {tagTypes.map((type) => (
                          <SelectItem key={type} value={type}>
                            {type}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {!!form.watch('collapseTagType') && (
                <FormField
                  control={form.control}
                  name="collapseTagLabel"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Label bij volledige selectie (terugval)
                      </FormLabel>
                      <FormDescription>
                        Standaard wordt het &apos;Selecteer alles&apos;-label
                        uit het formulier gebruikt. Dit veld wordt alleen
                        gebruikt als dat formulier-label niet is ingesteld.
                      </FormDescription>
                      <FormControl>
                        <Input
                          type="text"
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
              )}
            </div>
          )}

          <FormField
            control={form.control}
            name="displayStatus"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Gekoppelde statussen weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="displayStatusBar"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  De balk met statussen weergeven bij de afbeelding?
                </FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="displaySocials"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Delen via social media opties weergeven</FormLabel>
                {YesNoSelect(field, props)}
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
            name="displayDocuments"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Geüploade documenten weergeven</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="clickableImage"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Moet de afbeelding in de dialog klikbaar zijn?
                </FormLabel>
                <FormDescription>
                  Als je dit aanvinkt, wordt de afbeelding in de dialog klikbaar
                  en wordt de afbeelding geopend in een nieuw tabblad.
                </FormDescription>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="displayTimeline"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tijdlijn weergeven</FormLabel>
                <FormDescription>
                  Tijdlijn items worden per resource beheerd in het tabblad
                  Tijdlijn bij de resource. Toont ook de tijdlijn die de
                  indiener heeft ingevuld via een tijdlijn-vraag in het
                  inzendingformulier.
                </FormDescription>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          {form.watch('displayDocuments') && (
            <>
              <FormField
                control={form.control}
                name="documentsTitle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Welke titel moet er boven de download knop(pen) komen?
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="text"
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

              <FormField
                control={form.control}
                name="documentsDesc"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Welke beschrijving moet er boven de download knop(pen)
                      komen?
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="text"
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
            </>
          )}

          <FormField
            control={form.control}
            name="displayEditResourceButton"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Toon de knop om de inzending te bewerken</FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          {form.watch('displayEditResourceButton') && (
            <FormField
              control={form.control}
              name="urlWithResourceFormForEditing"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Wat is de URL van de pagina waar het formulier staat?
                  </FormLabel>
                  <FormDescription>
                    Vul hier de URL in van de pagina waar het inzendingformulier
                    staat. Op die pagina kan de gebruiker zijn inzending
                    bewerken. Er wordt automatisch ?openstadResourceId=[id] aan
                    de URL toegevoegd.
                  </FormDescription>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}

          <FormField
            control={form.control}
            name="displayDeleteButton"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Toon de knop om de inzending te verwijderen
                </FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="displayDeleteEditButtonOnTop"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Toon de bewerk- en verwijderknoppen bovenaan in plaats van
                  onderaan
                </FormLabel>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="displayVoteLinkButton"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Toon een knop naar de stempagina</FormLabel>
                <FormDescription>
                  Toont rechts een blok met een knop naar de pagina met de
                  begrootmodule. De inzending staat daar dan al in de selectie
                  van de bezoeker. Zet in de begrootmodule ook
                  &apos;Stemlinks&apos; aan.
                </FormDescription>
                {YesNoSelect(field, props)}
                <FormMessage />
              </FormItem>
            )}
          />

          {form.watch('displayVoteLinkButton') && (
            <>
              <FormField
                control={form.control}
                name="voteLinkPageUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Wat is de URL van de pagina met de begrootmodule?
                    </FormLabel>
                    <FormDescription>
                      Er wordt automatisch ?openstadResourceId=[id] aan de URL
                      toegevoegd.
                    </FormDescription>
                    <FormControl>
                      <Input
                        placeholder="https://www.gemeente.nl/stemmen"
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
              <FormField
                control={form.control}
                name="voteLinkTitle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Titel boven de knop</FormLabel>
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
              <FormField
                control={form.control}
                name="voteLinkButtonText"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tekst op de knop</FormLabel>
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
            </>
          )}

          {form.watch('displaySocials') && (
            <FormField
              control={form.control}
              name="selectedSocialShareOptions"
              render={({ field }) => (
                <FormItem>
                  <CheckboxList<ShareItem>
                    form={form}
                    fieldName="selectedSocialShareOptions"
                    fieldLabel="Gedeelde social media opties"
                    label={(t) => t.label}
                    keyPerItem={(t) => `${t.value}`}
                    layout={'vertical'}
                    items={shareItems}
                    selectedPredicate={(t) =>
                      // @ts-ignore
                      form
                        ?.getValues('selectedSocialShareOptions')
                        ?.findIndex((tg) => tg === `${t.value}`) > -1
                    }
                    onValueChange={(
                      share: { value: ShareOption; label: string },
                      checked
                    ) => {
                      const ids =
                        form.getValues('selectedSocialShareOptions') ?? [];

                      const rank = (id: ShareOption) =>
                        shareItems.findIndex(
                          (item) => `${item.value}` === `${id}`
                        );
                      const insertAt = ids.findIndex(
                        (id) => rank(id) > rank(share.value)
                      );
                      const idsToSave = checked
                        ? insertAt === -1
                          ? [...ids, share.value]
                          : [
                              ...ids.slice(0, insertAt),
                              share.value,
                              ...ids.slice(insertAt),
                            ]
                        : ids.filter((id) => id !== `${share.value}`);

                      form.setValue('selectedSocialShareOptions', idsToSave);
                      props.onFieldChanged(
                        'selectedSocialShareOptions',
                        idsToSave
                      );
                    }}
                  />
                </FormItem>
              )}
            />
          )}
        </form>
      </Form>
    </div>
  );
}
