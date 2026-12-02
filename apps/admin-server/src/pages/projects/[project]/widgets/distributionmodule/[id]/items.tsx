import { Button } from '@/components/ui/button';
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Heading } from '@/components/ui/typography';
import { useDraftItems } from '@/hooks/useDraftItems';
import { useOpenItemDraft } from '@/hooks/useOpenItemDraft';
import { EditFieldProps } from '@/lib/form-widget-helpers/EditFieldProps';
import { mergeSelectedItem } from '@/lib/open-item-merge';
import { generateId } from '@/lib/widget-item-helpers';
import { zodResolver } from '@hookform/resolvers/zod';
import { DistributionModuleProps } from '@openstad-headless/distribution-module/src/distribution-module';
import {
  Item,
  Option,
} from '@openstad-headless/enquete/src/types/enquete-props';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

const formSchema = z.object({
  trigger: z.string(),
  title: z.string().optional(),
  key: z.string(),
  description: z.string().optional(),
  placeholder: z.string().optional(),
});

export default function WidgetDistributionModuleItems(
  props: DistributionModuleProps & EditFieldProps<DistributionModuleProps>
) {
  type FormData = z.infer<typeof formSchema>;
  const [items, commitItems] = useDraftItems<Item>(
    props.items,
    props.onFieldChanged
  );
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const selectedItem = selectedItemId
    ? items.find((i) => i.id === selectedItemId) || null
    : null;

  // adds item to items array if no item is selected, otherwise updates the selected item
  async function onSubmit(values: FormData) {
    if (selectedItem) {
      const { trigger: _formTrigger, ...valuesWithoutTrigger } = values;

      commitItems((currentItems) =>
        currentItems.map((item) =>
          item.id === selectedItem.id
            ? { ...item, ...valuesWithoutTrigger }
            : item
        )
      );
      setSelectedItemId(null);
    } else {
      commitItems((currentItems) => {
        const maxTrigger = currentItems.reduce(
          (max, i) => Math.max(max, parseInt(i.trigger) || 0),
          0
        );
        return [
          ...currentItems,
          {
            id: generateId(),
            trigger: `${maxTrigger + 1}`,
            title: values.title,
            key: values.key,
            description: values.description,
            placeholder: values.placeholder || '',
          },
        ];
      });
    }

    form.reset(defaults);
  }

  const defaults = () => ({
    trigger: '0',
    title: '',
    key: '',
    description: '',
    placeholder: '',
  });

  const form = useForm<FormData>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: defaults(),
  });

  function mergeOpenItem(
    currentItems: Item[],
    selectedId: string,
    values: FormData
  ) {
    const { trigger: _formTrigger, ...valuesWithoutTrigger } = values;
    return mergeSelectedItem(
      currentItems,
      selectedId,
      valuesWithoutTrigger as Partial<Item>
    );
  }

  const { releaseOpenItem } = useOpenItemDraft<Item, FormData, null>({
    form,
    openId: selectedItem?.id ?? null,
    state: null,
    items,
    commitItems,
    merge: mergeOpenItem,
    label: 'Items',
  });

  function openItem(item: Item) {
    form.reset({
      trigger: item.trigger,
      title: item.title || '',
      key: item.key || '',
      description: item.description || '',
      placeholder: item.placeholder || '',
    });
    setSelectedItemId(item.id ?? null);
  }

  const handleAction = (
    actionType: 'moveUp' | 'moveDown' | 'delete',
    clickedTrigger: string,
    isItemAction: boolean // Determines if the action is for items or options
  ) => {
    if (isItemAction) {
      commitItems((currentItems) => {
        return handleMovementOrDeletion(
          currentItems,
          actionType,
          clickedTrigger
        ) as Item[];
      });
    }
  };

  // This is a helper function to handle moving up, moving down, or deleting an entry
  function handleMovementOrDeletion(
    list: Array<Item | Option>,
    actionType: 'moveUp' | 'moveDown' | 'delete',
    trigger: string
  ) {
    if (actionType === 'delete') {
      return list
        .filter((entry) => entry.trigger !== trigger)
        .sort((a, b) => parseInt(a.trigger) - parseInt(b.trigger));
    }

    const sorted = [...list].sort(
      (a, b) => parseInt(a.trigger) - parseInt(b.trigger)
    );
    const index = sorted.findIndex((entry) => entry.trigger === trigger);

    if (
      (actionType === 'moveUp' && index > 0) ||
      (actionType === 'moveDown' && index < sorted.length - 1)
    ) {
      const swapIndex = actionType === 'moveUp' ? index - 1 : index + 1;
      const triggerA = sorted[index].trigger;
      const triggerB = sorted[swapIndex].trigger;
      return sorted
        .map((entry) => {
          if (entry.trigger === triggerA)
            return { ...entry, trigger: triggerB };
          if (entry.trigger === triggerB)
            return { ...entry, trigger: triggerA };
          return entry;
        })
        .sort((a, b) => parseInt(a.trigger) - parseInt(b.trigger));
    }

    return sorted;
  }

  function resetForm() {
    form.reset(defaults());
    setSelectedItemId(null);
  }

  return (
    <div>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="w-full grid gap-x-4 gap-y-8">
          <div className="lg:w-full grid grid-cols-1 gap-x-6 lg:grid-cols-3">
            <div className="p-6 bg-white rounded-md flex flex-col justify-between">
              <div>
                <Heading size="xl">Lijst van huidige items</Heading>
                <Separator className="my-4" />
                <div className="flex flex-col gap-1">
                  {items.length > 0
                    ? items
                        .sort(
                          (a, b) => parseInt(a.trigger) - parseInt(b.trigger)
                        )
                        .map((item, index) => (
                          <div
                            key={index}
                            className={`flex cursor-pointer justify-between border border-secondary ${
                              item.id === selectedItem?.id && 'bg-secondary'
                            }`}>
                            <span className="flex gap-2 py-3 px-2">
                              <ArrowUp
                                className="cursor-pointer"
                                onClick={() =>
                                  handleAction('moveUp', item.trigger, true)
                                }
                              />
                              <ArrowDown
                                className="cursor-pointer"
                                onClick={() =>
                                  handleAction('moveDown', item.trigger, true)
                                }
                              />
                            </span>
                            <span
                              className="gap-2 py-3 px-2 w-full"
                              onClick={() => {
                                if (selectedItem?.id === item.id) return;
                                if (!releaseOpenItem()) return;
                                openItem(item);
                              }}>
                              {`${item.title || 'Geen titel'}`}
                            </span>
                            <span className="gap-2 py-3 px-2">
                              <X
                                className="cursor-pointer"
                                onClick={() =>
                                  handleAction('delete', item.trigger, true)
                                }
                              />
                            </span>
                          </div>
                        ))
                    : 'Geen items'}
                </div>
              </div>
            </div>

            <div className="p-6 bg-white rounded-md flex flex-col justify-between col-span-2">
              <div>
                <Heading size="xl">Items</Heading>
                <Separator className="my-4" />
                <div className="w-full lg:w-2/3 flex flex-col grid gap-y-4">
                  <FormField
                    control={form.control}
                    name="trigger"
                    render={({ field }) => (
                      <FormItem>
                        <Input type="hidden" {...field} />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Titel/Vraag</FormLabel>
                        <Input {...field} />
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Beschrijving</FormLabel>
                        <Textarea rows={6} {...field} />
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="placeholder"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Placeholder</FormLabel>
                        <Input {...field} />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              <div>
                <div className="flex gap-2">
                  {selectedItem && (
                    <>
                      <Button
                        className="w-fit mt-4 bg-secondary text-black hover:text-white"
                        type="button"
                        onClick={() => {
                          resetForm();
                        }}>
                        Annuleer
                      </Button>
                      <Button
                        className="w-fit mt-4"
                        type="button"
                        onClick={() => {
                          if (!releaseOpenItem()) return;
                          resetForm();
                        }}>
                        Nieuw item
                      </Button>
                    </>
                  )}

                  {!selectedItem && (
                    <Button
                      className="w-fit mt-4"
                      type="submit"
                      onClick={(e) => {
                        e.preventDefault();
                        onSubmit(form.getValues());
                      }}>
                      Voeg item toe aan lijst
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </form>
      </Form>
    </div>
  );
}
