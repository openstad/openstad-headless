import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import { Heading } from '@/components/ui/typography';
import useComment from '@/hooks/use-comment';
import useComments from '@/hooks/use-comments';
import { waitForNotificationStatus } from '@/lib/notification-status';
import { validateProjectNumber } from '@/lib/validateProjectNumber';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/router';
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import * as z from 'zod';

const formSchema = z.object({
  description: z.string().min(1, 'Reactie is verplicht'),
  sentiment: z.enum(['for', 'no sentiment', 'against']),
  confirmation: z.boolean().optional(),
  parentId: z.string().optional(),
});
type Formdata = z.infer<typeof formSchema>;
type CreateCommentData = {
  description: string;
  sentiment: 'for' | 'no sentiment' | 'against';
  confirmation?: boolean;
  projectId: string;
  resourceId: number;
  parentId?: string;
  confirmationReplies?: boolean;
};

export default function ProjectResourceCreateArgument() {
  const router = useRouter();
  const { project } = router.query;
  const editCommentId = router.query.editCommentId as string | undefined;
  const isEditMode = !!editCommentId;
  const { data, createComment } = useComments(project as string);
  const { data: editingComment, updateComment } = useComment(
    project as string,
    editCommentId
  );
  const [disableSubmit, setDisableSubmit] = useState(false);

  const notifySuccess = () => toast.success('Reactie succesvol geplaatst');
  const notifyFailed = (err?: string) =>
    toast.error(err || 'Reactie plaatsen mislukt');
  const notifyError = () => toast.error('Er is een fout opgetreden');
  const notify = (message: string, icon: any) =>
    toast(message, { icon, duration: 8000 });

  async function reportNotificationStatus(
    projectNumber: number,
    notificationId: number
  ) {
    const status = await waitForNotificationStatus(
      projectNumber,
      notificationId
    );
    if (status === 'sent') {
      notify('Notificatie naar gebruiker is verzonden', '✅');
    } else if (status === 'failed') {
      notify('Notificatie naar gebruiker kon niet worden verzonden', '❌');
    } else {
      notify(
        'Notificatie wordt nog verzonden. Controleer later of de gebruiker hem heeft ontvangen.',
        '⏳'
      );
    }
  }

  async function onSubmit(values: Formdata) {
    setDisableSubmit(false);

    if (isEditMode) {
      try {
        const updated = await updateComment({
          description: values.description,
          sentiment: values.sentiment,
        });

        if (!updated?.error) {
          toast.success('Reactie succesvol aangepast');
          const { editCommentId: _editCommentId, ...restQuery } = router.query;
          router.push({ query: { ...restQuery, tab: 'comments' } }, undefined, {
            shallow: true,
          });
        } else {
          notifyFailed(updated?.error);
        }
      } catch (err: any) {
        console.log(err);
        notifyError();
      } finally {
        setDisableSubmit(false);
      }
      return;
    }

    let commentData: CreateCommentData = {
      ...values,
      projectId: project as string,
      resourceId: Number(router.query.id),
    };

    if (values.confirmation) {
      commentData.confirmationReplies = true;
    }

    try {
      const newComment = await createComment(commentData);

      if (!newComment?.error) {
        notifySuccess();

        const projectNumber = validateProjectNumber(project);
        if (
          values.confirmation &&
          newComment.confirmationNotificationId &&
          projectNumber
        ) {
          notify('Notificatie naar gebruiker wordt verzonden', '⏳');
          reportNotificationStatus(
            projectNumber,
            newComment.confirmationNotificationId
          );
        } else if (values.confirmation) {
          let icon = '✅',
            text = 'Notificatie naar gebruiker is verzonden';
          if (newComment.confirmationSent === false) {
            ((icon = '⚠️'),
              (text =
                'Notificatie naar gebruiker is niet verzonden, omdat de gebruiker geen toestemming heeft gegeven voor e-mailnotificaties.'));
          } else if (newComment.confirmationSent === undefined) {
            ((icon = '❌'),
              (text = 'Notificatie naar gebruiker kon niet worden verzonden'));
          }

          notify(text, icon);
        }

        const { parentId: _parentId, ...restQuery } = router.query;
        router.push({ query: { ...restQuery, tab: 'comments' } }, undefined, {
          shallow: true,
        });
      } else {
        notifyFailed(newComment?.error);
      }
    } catch (err: unknown) {
      console.log(err);
      notifyError();
    } finally {
      setDisableSubmit(false);
    }
  }

  const form = useForm<Formdata>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: {
      description: '',
      sentiment: 'no sentiment',
      confirmation: false,
      parentId: '',
    },
  });

  useEffect(() => {
    if (router.query.parentId) {
      form.setValue('parentId', router.query.parentId as string);
    }
  }, [router.query.parentId]);

  useEffect(() => {
    if (isEditMode && editingComment) {
      form.reset({
        description: editingComment.description,
        sentiment: editingComment.sentiment,
        confirmation: false,
        parentId: '',
      });
    }
  }, [isEditMode, editingComment]);

  return (
    <div className="p-6 bg-white rounded-md">
      <Form {...form}>
        <Heading size="xl">
          {isEditMode ? 'Reactie bewerken' : 'Plaats een reactie'}
        </Heading>
        <Separator className="my-4" />
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4 lg:w-2/3">
          <FormField
            control={form.control}
            name="sentiment"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Soort reactie</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value || 'no sentiment'}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Neutraal" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="for">Voor</SelectItem>
                    <SelectItem value="no sentiment">Neutraal</SelectItem>
                    <SelectItem value="against">Tegen</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {!isEditMode && (
            <FormField
              control={form.control}
              name="confirmation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Bevestingingsmail verzenden?</FormLabel>
                  <FormDescription>
                    Wil je een bevestigingsmail sturen naar de gebruiker die de
                    inzending heeft ingediend? De gebruiker ontvangt dit alleen
                    als hij/zij toestemming heeft gegeven voor
                    e-mailnotificaties.
                  </FormDescription>
                  <Select
                    onValueChange={(e: string) => field.onChange(e === 'true')}
                    value={field.value ? 'true' : 'false'}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Nee" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="false">Nee</SelectItem>
                      <SelectItem value="true">Ja</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}

          {!isEditMode && (
            <FormField
              control={form.control}
              name="parentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reageer op reactie ID</FormLabel>
                  <FormDescription>
                    Vul hier het ID in van de reactie waarop je wilt reageren.
                  </FormDescription>
                  <FormControl>
                    <Input {...field} type="number" placeholder="0" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem className="col-span-full sm:col-span-2 md:col-span-2 lg:col-span-2">
                <FormLabel>Reactie</FormLabel>
                <FormControl>
                  <Textarea rows={6} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button
            className="w-fit col-span-full"
            type="submit"
            disabled={disableSubmit}>
            Reactie plaatsen
          </Button>
        </form>
      </Form>
    </div>
  );
}
