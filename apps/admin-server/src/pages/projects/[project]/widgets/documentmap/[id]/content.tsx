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
import { useSyncDraftForm } from '@/hooks/useWidgetDraft';
import { EditFieldProps } from '@/lib/form-widget-helpers/EditFieldProps';
import { zodResolver } from '@hookform/resolvers/zod';
import { DocumentMapProps } from '@openstad-headless/document-map/src/document-map';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

const formSchema = z.object({
  headingLevel: z.coerce.number().optional(),
  addCommentText: z.string().optional(),
  addMarkerText: z.string().optional(),
  submitCommentText: z.string().optional(),
  displayResourceInfo: z.string().optional(),
  displayResourceDescription: z.string().optional(),
  displayMapSide: z.string().optional(),
  infoPopupContent: z.string().optional(),
  emptyListText: z.string().optional(),
  loginText: z.string().optional(),
  closedText: z.string().optional(),
  largeDoc: z.boolean().optional(),
  infoPopupButtonText: z.string().optional(),
  openInfoPopupOnInit: z.string().optional(),
  relativePathPrepend: z.string().optional(),
  popupNotLoggedInText: z.string().optional(),
  popupNotLoggedInButton: z.string().optional(),
  minCharactersWarning: z
    .string()
    .optional()
    .default('Nog minimaal {minCharacters} karakters'),
  maxCharactersWarning: z
    .string()
    .optional()
    .default('Je hebt {maxCharacters} karakters teveel'),
  minCharactersError: z
    .string()
    .optional()
    .default('De tekst mag niet korter zijn dan {minCharacters} tekens'),
  maxCharactersError: z
    .string()
    .optional()
    .default('De tekst mag niet langer zijn dan {maxCharacters} tekens'),
  displayResourceTitle: z.string().optional(),
  displayResourceSummary: z.string().optional(),
});

export default function DocumentContent(
  props: DocumentMapProps & EditFieldProps<DocumentMapProps>
) {
  type FormData = z.infer<typeof formSchema>;

  async function onSubmit(values: FormData) {
    props.updateConfig({ ...props, ...values });
  }

  const form = useForm<FormData>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: {
      headingLevel: props?.headingLevel || 2,
      addCommentText: props?.addCommentText || 'Voeg een opmerking toe',
      addMarkerText: props?.addMarkerText || 'Toon markers',
      submitCommentText: props?.submitCommentText || 'Versturen',
      displayResourceInfo: props?.displayResourceInfo || 'left',
      displayMapSide: props?.displayMapSide || 'left',
      displayResourceDescription: props?.displayResourceDescription || 'no',
      openInfoPopupOnInit: props?.openInfoPopupOnInit || 'no',
      infoPopupContent:
        props?.infoPopupContent ||
        'Op deze afbeelding kun je opmerkingen plaatsen. Klik op de afbeelding om een opmerking toe te voegen. Klik op een marker om de bijbehorende opmerkingen te bekijken.',
      emptyListText: props?.emptyListText || 'Nog geen reacties geplaatst',
      loginText:
        props?.loginText || 'Inloggen om deel te nemen aan de discussie',
      closedText:
        props?.closedText ||
        'Het insturen van reacties is gesloten, u kunt niet meer reageren',
      largeDoc: props?.largeDoc || false,
      infoPopupButtonText: props?.infoPopupButtonText || '',
      relativePathPrepend: props?.relativePathPrepend || '',
      popupNotLoggedInText:
        props?.popupNotLoggedInText ||
        'Om een reactie te plaatsen, moet je ingelogd zijn.',
      popupNotLoggedInButton: props?.popupNotLoggedInButton || 'Inloggen',
      minCharactersWarning:
        props?.minCharactersWarning || 'Nog minimaal {minCharacters} karakters',
      maxCharactersWarning:
        props?.maxCharactersWarning ||
        'Je hebt {maxCharacters} karakters teveel',
      minCharactersError:
        props?.minCharactersError ||
        'De tekst mag niet korter zijn dan {minCharacters} tekens',
      maxCharactersError:
        props?.maxCharactersError ||
        'De tekst mag niet langer zijn dan {maxCharacters} tekens',
      displayResourceTitle: props?.displayResourceTitle || 'yes',
      displayResourceSummary: props?.displayResourceSummary || 'yes',
    },
  });

  useSyncDraftForm(form, props.onFieldChanged, {
    schema: formSchema,
    label: 'Content',
  });

  return (
    <div className="p-6 bg-white rounded-md">
      <Form {...form}>
        <Heading size="xl">Extra Velden</Heading>
        <Separator className="my-4" />
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="lg:w-full grid grid-cols-1 gap-4">
          <Heading size="lg" className="mt-4 mb-2">
            Reactie Gerelateerd
          </Heading>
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
                    <SelectItem value="2">Kop 2 (h2)</SelectItem>
                    <SelectItem value="3">Kop 3 (h3)</SelectItem>
                    <SelectItem value="4">Kop 4 (h4)</SelectItem>
                  </SelectContent>
                </Select>
                <FormDescription>
                  Kies zo dat de titel aansluit op de koppen eromheen. De widget
                  produceert nooit een h1; die hoort bij de pagina zelf.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="addCommentText"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Als de gebruiker een reactie kan toevoegen, wat is de tekst
                  die boven het veld staat?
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
            name="submitCommentText"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Wat is de tekst in de knop voor het insturen van een reactie?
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
            name="closedText"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Welke tekst wil je tonen wanneer het niet meer mogelijk is om
                  te reageren?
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
            name="addMarkerText"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Wat is de tekst in de knop voor het insturen van een reactie?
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
            name="emptyListText"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Wat is de tekst bij het reactie overzicht wanneer er nog geen
                  reacties zijn?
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
            name="loginText"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Wat is de tekst bij het reactie overzicht wanneer je niet bent
                  ingelogd?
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
            name="popupNotLoggedInText"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Welke tekst staat in de pop-up wanneer je niet bent ingelogd?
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
            name="popupNotLoggedInButton"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Welke tekst heeft de knop in de pop-up wanneer je niet bent
                  ingelogd?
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
            name="minCharactersWarning"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Waarschuwing voor minimaal aantal karakters
                </FormLabel>
                <FormDescription>
                  {`Dit is de tekst die getoond wordt als het aantal karakters onder de minimum waarde ligt. Gebruik {minCharacters} zodat het aantal karakters automatisch wordt ingevuld.`}
                </FormDescription>
                <Input {...field} />
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="maxCharactersWarning"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Waarschuwing voor maximaal aantal karakters
                </FormLabel>
                <FormDescription>
                  {`Dit is de tekst die getoond wordt als het aantal karakters boven de maximum waarde ligt. Gebruik {maxCharacters} zodat het aantal karakters automatisch wordt ingevuld.`}
                </FormDescription>
                <Input {...field} />
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="minCharactersError"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Foutmelding voor minimaal aantal karakters
                </FormLabel>
                <FormDescription>
                  {`Dit is de tekst van de foutmelding die getoond wordt als het aantal karakters onder de minimum waarde ligt na het versturen van het formulier. Gebruik {minCharacters} zodat het aantal karakters automatisch wordt ingevuld.`}
                </FormDescription>
                <Input {...field} />
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="maxCharactersError"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Foutmelding voor maximaal aantal karakters
                </FormLabel>
                <FormDescription>
                  {`Dit is de tekst van de foutmelding die getoond wordt als het aantal karakters boven de maximum waarde ligt na het versturen van het formulier. Gebruik {maxCharacters} zodat het aantal karakters automatisch wordt ingevuld.`}
                </FormDescription>
                <Input {...field} />
                <FormMessage />
              </FormItem>
            )}
          />

          <Heading size="lg" className="mt-8 mb-2">
            Marker Gerelateerd
          </Heading>

          <FormField
            control={form.control}
            name="addMarkerText"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  De gebruiker kan de markers aan- of uitzetten. Wat is de tekst
                  van de knop?
                </FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Heading size="lg" className="mt-8 mb-2">
            Resource Informatie
          </Heading>

          <FormField
            control={form.control}
            name="displayResourceInfo"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Aan welke kant wil je de info van de resource tonen?
                </FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value || 'left'}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Links" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="left">
                      Zelfde kant als de kaart
                    </SelectItem>
                    <SelectItem value="right">
                      Zelfde kant als de reacties
                    </SelectItem>
                    <SelectItem value="above">
                      Boven (volledige breedte, boven kaart en reacties)
                    </SelectItem>
                    <SelectItem value="below">
                      Onder (volledige breedte, onder kaart en reacties)
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="displayResourceTitle"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Wil je de titel van de resource tonen?</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value || 'yes'}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="yes" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="no">Nee</SelectItem>
                    <SelectItem value="yes">Ja</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="displayResourceSummary"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Wil je de samenvatting van de resource tonen?
                </FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value || 'yes'}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="yes" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="no">Nee</SelectItem>
                    <SelectItem value="yes">Ja</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="displayResourceDescription"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Wil je de beschrijving van de resource tonen?
                </FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value || 'no'}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="no" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="no">Nee</SelectItem>
                    <SelectItem value="yes">Ja</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <Heading size="lg" className="mt-8 mb-2">
            Map Instellingen
          </Heading>

          <FormField
            control={form.control}
            name="displayMapSide"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Aan welke kant wil je de map tonen?</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value || 'left'}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Links" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="left">Links</SelectItem>
                    <SelectItem value="right">Rechts</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <Heading size="lg" className="mt-8 mb-2">
            Pop-up Info
          </Heading>

          <FormField
            control={form.control}
            name="openInfoPopupOnInit"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Wil je dat de info pop-up standaard open staat wanneer de
                  widget wordt ingeladen?
                </FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value || 'no'}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Nee" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="no">Nee</SelectItem>
                    <SelectItem value="yes">Ja</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="infoPopupContent"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Wat is de helptekst die in de info pop-up staat?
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
            name="infoPopupButtonText"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Wat is de tekst voor de knop die de info pop-up opent?
                </FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Heading size="lg" className="mt-8 mb-2">
            Doorverwijzing
          </Heading>

          <FormField
            control={form.control}
            name="relativePathPrepend"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Relatief pad naar document</FormLabel>
                <FormDescription>
                  Mist er een gedeelte van de URL? Voeg het hier toe
                  (Bijvoorbeeld: /projecten). Dit wordt gebruikt bij het
                  doorverwijzen naar de inzending. Dit is vooral belangrijk als
                  de homepagina een &quot;/&quot; bevat, zoals bijvoorbeeld
                  https://openstad.nl/projecten
                </FormDescription>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </form>
      </Form>
    </div>
  );
}
