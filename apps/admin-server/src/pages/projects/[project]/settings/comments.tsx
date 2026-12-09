import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import InfoDialog from '@/components/ui/info-hover';
import { Input } from '@/components/ui/input';
import { PageLayout } from '@/components/ui/page-layout';
import {
  useRegisterFormSave,
  validateForSave,
} from '@/components/ui/save-controller';
import { Separator } from '@/components/ui/separator';
import { Heading } from '@/components/ui/typography';
import { useSyncFormDefaults } from '@/hooks/useSyncFormDefaults';
import { zodResolver } from '@hookform/resolvers/zod';
import * as Switch from '@radix-ui/react-switch';
import Link from 'next/link';
import { useRouter } from 'next/router';
import React, { useState } from 'react';
import { useCallback, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

import { useProject } from '../../../../hooks/use-project';

const formSchema = z.object({
  canComment: z.boolean().optional(),
  commentWithoutLogin: z.boolean().optional(),
  likeWithoutLogin: z.boolean().optional(),
  captcha: z.boolean().optional(),
  closedText: z.string().optional(),
  canReply: z.boolean().optional(),
  canLike: z.boolean().optional(),
  canDislike: z.boolean().optional(),
  descriptionMinLength: z.coerce.number().gt(0).optional(),
  descriptionMaxLength: z.coerce.number().gt(0).optional(),
  adminLabel: z.string().optional(),
  minCharactersWarning: z
    .string()
    .optional()
    .default('Nog minimaal {minCharacters} tekens'),
  maxCharactersWarning: z
    .string()
    .optional()
    .default('Je hebt nog {maxCharacters} tekens over'),
  minCharactersError: z
    .string()
    .optional()
    .default('De tekst mag niet korter zijn dan {minCharacters} tekens'),
  maxCharactersError: z
    .string()
    .optional()
    .default('De tekst mag niet langer zijn dan {maxCharacters} tekens'),
  editorLabel: z.string().optional(),
});

export default function ProjectSettingsComments() {
  const router = useRouter();
  const { project } = router.query;
  const { data, updateProject } = useProject();

  const [showCommentSettings, setShowCommentSettings] = useState(false);

  const defaults = useCallback(
    () => ({
      canComment: data?.config?.comments?.canComment,
      commentWithoutLogin:
        data?.config?.comments?.requiredUserRole === 'anonymous',
      likeWithoutLogin:
        data?.config?.comments?.likeRequiredUserRole === 'anonymous',
      captcha: data?.config?.comments?.captcha === true,
      closedText: data?.config?.comments?.closedText,
      canReply: data?.config?.comments?.canReply,
      canLike: data?.config?.comments?.canLike,
      canDislike: data?.config?.comments?.canDislike || false,
      descriptionMinLength: data?.config?.comments?.descriptionMinLength,
      descriptionMaxLength: data?.config?.comments?.descriptionMaxLength,
      adminLabel: data?.config?.comments?.adminLabel,
      minCharactersWarning:
        data?.config?.comments?.minCharactersWarning ||
        'Nog minimaal {minCharacters} tekens',
      maxCharactersWarning:
        data?.config?.comments?.maxCharactersWarning ||
        'Je hebt nog {maxCharacters} tekens over',
      minCharactersError:
        data?.config?.comments?.minCharactersError ||
        'De tekst mag niet korter zijn dan {minCharacters} tekens',
      maxCharactersError:
        data?.config?.comments?.maxCharactersError ||
        'De tekst mag niet langer zijn dan {maxCharacters} tekens',
      editorLabel: data?.config?.comments?.editorLabel,
    }),
    [data]
  );

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: defaults(),
  });

  useSyncFormDefaults(form, defaults, data);

  useEffect(() => {
    setShowCommentSettings(data?.config?.comments?.canComment);
  }, [data?.config?.comments?.canComment]);

  const save = useCallback(async () => {
    const valid = await validateForSave(form);
    if (!valid) {
      throw new Error('Controleer de gemarkeerde velden.');
    }
    const values = formSchema.parse(form.getValues());
    const result = await updateProject({
      comments: {
        canComment: values.canComment,
        requiredUserRole: values.commentWithoutLogin ? 'anonymous' : 'member',
        likeRequiredUserRole: values.likeWithoutLogin ? 'anonymous' : 'member',
        captcha: values.captcha,
        closedText: values.closedText,
        canReply: values.canReply,
        canLike: values.canLike,
        canDislike: values.canDislike,
        descriptionMinLength: values.descriptionMinLength,
        descriptionMaxLength: values.descriptionMaxLength,
        adminLabel: values.adminLabel,
        editorLabel: values.editorLabel,
        minCharactersWarning: values.minCharactersWarning,
        maxCharactersWarning: values.maxCharactersWarning,
        minCharactersError: values.minCharactersError,
        maxCharactersError: values.maxCharactersError,
      },
    });
    if (!result) {
      throw new Error('Er is helaas iets mis gegaan.');
    }
  }, [form, updateProject]);

  useRegisterFormSave(form, save);

  return (
    <div>
      <PageLayout
        breadcrumbs={[
          {
            name: 'Projecten',
            url: '/projects',
          },
          {
            name: 'Instellingen',
            url: `/projects/${project}/settings`,
          },
          {
            name: 'Reacties',
            url: `/projects/${project}/settings/comments`,
          },
        ]}>
        <div className="container py-6">
          <Form {...form} className="p-6 bg-white rounded-md">
            <Heading size="xl">Reacties</Heading>
            <Separator className="my-4" />
            <div className="w-5/6 grid grid-cols-1 lg:grid-cols-1 gap-x-4 gap-y-8">
              <FormField
                control={form.control}
                name="canComment"
                render={({ field }) => (
                  <FormItem className="col-span-1">
                    <FormLabel>
                      Is het mogelijk om reacties te plaatsen?
                    </FormLabel>
                    <Switch.Root
                      className="block w-[50px] h-[25px] bg-stone-300 rounded-full relative focus:shadow-[0_0_0_2px] focus:shadow-black data-[state=checked]:bg-primary outline-none cursor-default"
                      onCheckedChange={(e: boolean) => {
                        field.onChange(e);
                        setShowCommentSettings(e);
                      }}
                      checked={field.value}>
                      <Switch.Thumb className="block w-[21px] h-[21px] bg-white rounded-full transition-transform duration-100 translate-x-0.5 will-change-transform data-[state=checked]:translate-x-[27px]" />
                    </Switch.Root>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {showCommentSettings ? (
                <>
                  <FormField
                    control={form.control}
                    name="commentWithoutLogin"
                    render={({ field }) => (
                      <FormItem className="col-span-1">
                        <FormLabel>Reageren zonder inloggen</FormLabel>
                        <FormDescription>
                          Deelnemers reageren direct in de reactiewidget en op
                          de interactieve afbeelding, zonder eerst in te loggen.
                          Handig bij bijvoorbeeld participatie met jongeren. Bij
                          hun eerste reactie krijgen ze op de achtergrond een
                          anoniem account; er wordt geen e-mailadres gevraagd.
                          Welke gegevens anonieme deelnemers wel invullen, stelt
                          u in bij{' '}
                          <Link
                            href={`/projects/${project}/authentication/requiredfields`}
                            className="underline">
                            Authenticatie &gt; Verplichte velden &gt; Anonieme
                            gebruikers
                          </Link>
                          . Laat die lijst leeg om niets te vragen.
                        </FormDescription>
                        <Switch.Root
                          className="block w-[50px] h-[25px] bg-stone-300 rounded-full relative focus:shadow-[0_0_0_2px] focus:shadow-black data-[state=checked]:bg-primary outline-none cursor-default"
                          onCheckedChange={(e: boolean) => {
                            field.onChange(e);
                          }}
                          checked={field.value}>
                          <Switch.Thumb className="block w-[21px] h-[21px] bg-white rounded-full transition-transform duration-100 translate-x-0.5 will-change-transform data-[state=checked]:translate-x-[27px]" />
                        </Switch.Root>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="captcha"
                    render={({ field }) => (
                      <FormItem className="col-span-1">
                        <FormLabel>Spamcontrole bij reacties</FormLabel>
                        <FormDescription>
                          Houdt bots tegen zonder puzzels voor deelnemers: bij
                          het plaatsen van een reactie rekent de browser van de
                          deelnemer ongeveer een seconde aan een rekensom die de
                          server controleert. Er is geen externe dienst, geen
                          cookie en geen extra instelling op de server nodig.
                          Aan te raden als u reageren zonder inloggen aanzet.
                          Geldt voor reacties, antwoorden en likes; ingelogde
                          deelnemers liken zonder controle. Beheerders en
                          moderatoren slaan de controle over.
                        </FormDescription>
                        <Switch.Root
                          className="block w-[50px] h-[25px] bg-stone-300 rounded-full relative focus:shadow-[0_0_0_2px] focus:shadow-black data-[state=checked]:bg-primary outline-none cursor-default"
                          onCheckedChange={(e: boolean) => {
                            field.onChange(e);
                          }}
                          checked={field.value}>
                          <Switch.Thumb className="block w-[21px] h-[21px] bg-white rounded-full transition-transform duration-100 translate-x-0.5 will-change-transform data-[state=checked]:translate-x-[27px]" />
                        </Switch.Root>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="canReply"
                    render={({ field }) => (
                      <FormItem className="col-span-1">
                        <FormLabel>
                          Is het mogelijk om op reacties te reageren?
                        </FormLabel>
                        <Switch.Root
                          className="block w-[50px] h-[25px] bg-stone-300 rounded-full relative focus:shadow-[0_0_0_2px] focus:shadow-black data-[state=checked]:bg-primary outline-none cursor-default"
                          onCheckedChange={(e: boolean) => {
                            field.onChange(e);
                          }}
                          checked={field.value}>
                          <Switch.Thumb className="block w-[21px] h-[21px] bg-white rounded-full transition-transform duration-100 translate-x-0.5 will-change-transform data-[state=checked]:translate-x-[27px]" />
                        </Switch.Root>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="canLike"
                    render={({ field }) => (
                      <FormItem className="col-span-1">
                        <FormLabel>
                          Is het mogelijk om reacties te liken? (positieve
                          stemmen)
                        </FormLabel>
                        <Switch.Root
                          className="block w-[50px] h-[25px] bg-stone-300 rounded-full relative focus:shadow-[0_0_0_2px] focus:shadow-black data-[state=checked]:bg-primary outline-none cursor-default"
                          onCheckedChange={(e: boolean) => {
                            field.onChange(e);
                          }}
                          checked={field.value}>
                          <Switch.Thumb className="block w-[21px] h-[21px] bg-white rounded-full transition-transform duration-100 translate-x-0.5 will-change-transform data-[state=checked]:translate-x-[27px]" />
                        </Switch.Root>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="canDislike"
                    render={({ field }) => (
                      <FormItem className="col-span-1">
                        <FormLabel>
                          Is het mogelijk om reacties te disliken? (negatieve
                          stemmen)
                        </FormLabel>
                        <Switch.Root
                          className="block w-[50px] h-[25px] bg-stone-300 rounded-full relative focus:shadow-[0_0_0_2px] focus:shadow-black data-[state=checked]:bg-primary outline-none cursor-default"
                          onCheckedChange={(e: boolean) => {
                            field.onChange(e);
                          }}
                          checked={field.value}>
                          <Switch.Thumb className="block w-[21px] h-[21px] bg-white rounded-full transition-transform duration-100 translate-x-0.5 will-change-transform data-[state=checked]:translate-x-[27px]" />
                        </Switch.Root>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="likeWithoutLogin"
                    render={({ field }) => (
                      <FormItem className="col-span-1">
                        <FormLabel>Liken zonder inloggen</FormLabel>
                        <FormDescription>
                          Deelnemers kunnen reacties liken (en disliken, als dat
                          aan staat) zonder eerst in te loggen. Dit staat los
                          van reageren zonder inloggen. Bij hun eerste like
                          krijgen ze op de achtergrond een anoniem account, net
                          als bij reageren zonder inloggen. Let op: wie de
                          browsergegevens wist of een privévenster gebruikt,
                          krijgt een nieuw anoniem account en kan opnieuw liken;
                          zet daarom ook de spamcontrole aan.
                        </FormDescription>
                        <Switch.Root
                          className="block w-[50px] h-[25px] bg-stone-300 rounded-full relative focus:shadow-[0_0_0_2px] focus:shadow-black data-[state=checked]:bg-primary outline-none cursor-default"
                          onCheckedChange={(e: boolean) => {
                            field.onChange(e);
                          }}
                          checked={field.value}>
                          <Switch.Thumb className="block w-[21px] h-[21px] bg-white rounded-full transition-transform duration-100 translate-x-0.5 will-change-transform data-[state=checked]:translate-x-[27px]" />
                        </Switch.Root>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="descriptionMinLength"
                    render={({ field }) => (
                      <FormItem className="col-span-full md:col-span-1 flex flex-col">
                        <FormLabel>
                          Minimaal aantal karakters dat een bezoeker moet
                          invoeren bij een reactie
                        </FormLabel>
                        <FormControl>
                          <Input type="number" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="descriptionMaxLength"
                    render={({ field }) => (
                      <FormItem className="col-span-full md:col-span-1 flex flex-col">
                        <FormLabel>
                          Maximaal aantal karakters dat een bezoeker mag
                          invoeren bij een reactie
                        </FormLabel>
                        <FormControl>
                          <Input type="number" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              ) : (
                <FormField
                  control={form.control}
                  name="closedText"
                  render={({ field }) => (
                    <FormItem className="col-span-full md:col-span-1 flex flex-col">
                      <FormLabel>
                        Tekst &apos;U kunt nu niet reageren&apos;
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="typ een tekst" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name="adminLabel"
                render={({ field }) => (
                  <FormItem className="col-span-full md:col-span-1 flex flex-col">
                    <FormLabel>
                      Label bij reacties van beheerders
                      <InfoDialog
                        content={`Dit is de beschrijving die achter de gebruikersnaam van de beheerder komt te staan. Bijvoorbeeld 'webredactie'.`}
                      />
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="typ een tekst" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="editorLabel"
                render={({ field }) => (
                  <FormItem className="col-span-full md:col-span-1 flex flex-col">
                    <FormLabel>
                      Label bij reacties van Editors
                      <InfoDialog
                        content={`Dit is de beschrijving die achter de gebruikersnaam van de Editor komt te staan. Bijvoorbeeld 'redactie'.`}
                      />
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="typ een tekst" {...field} />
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
            </div>
          </Form>
        </div>
      </PageLayout>
    </div>
  );
}
