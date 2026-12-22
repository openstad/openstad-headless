import { CheckboxList } from '@/components/checkbox-list';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import {
  Select,
  SelectContent,
  SelectContentScrollable,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Heading } from '@/components/ui/typography';
import usePluginCapabilities from '@/hooks/use-plugin-capabilities';
import useStatuses from '@/hooks/use-statuses';
import useTags from '@/hooks/use-tags';
import { useDraftItems } from '@/hooks/useDraftItems';
import { useOpenItemDraft } from '@/hooks/useOpenItemDraft';
import { usePanelSwitchFocus } from '@/hooks/usePanelSwitchFocus';
import { YesNoSelect } from '@/lib/form-widget-helpers';
import { EditFieldProps } from '@/lib/form-widget-helpers/EditFieldProps';
import { fromCsvIds, toggleCsvId } from '@/lib/link-settings';
import {
  applySelectedMatrixEdit,
  applySelectedOptionEdit,
  fieldKeyError,
  keepPendingMatrixEntries,
  mergeSelectedItem,
} from '@/lib/open-item-merge';
import { generateId, withId } from '@/lib/widget-item-helpers';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Matrix,
  MatrixOption,
} from '@openstad-headless/enquete/src/types/enquete-props';
import { sanitizeHtml } from '@openstad-headless/lib/sanitize';
import { defaultFormValues } from '@openstad-headless/resource-form/src/parts/default-values';
import {
  Item,
  Option,
  ResourceFormWidgetProps,
} from '@openstad-headless/resource-form/src/props';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { Fragment, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod';

const TrixEditor = dynamic(
  () =>
    import('@openstad-headless/ui/src/form-elements/text/index').then(
      (mod) => mod.TrixEditor
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-32 bg-gray-100 animate-pulse rounded border" />
    ),
  }
);

const stripHtml = (html: string): string =>
  html?.replace(/<[^>]*>/g, '').trim() || '';

const formSchema = z.object({
  trigger: z.string(),
  fieldType: z.string(),
  title: z.string().optional(),
  description: z.string().optional(),
  type: z.string().optional(),
  tags: z.string().optional(),
  fieldKey: z.string(),
  fieldRequired: z.boolean().optional(),
  onlyForModerator: z.boolean().optional(),
  enableAddressSearch: z.boolean().optional(),
  minCharacters: z.string().optional(),
  maxCharacters: z.string().optional(),
  maxChoices: z.string().optional(),
  maxChoicesMessage: z.string().optional(),
  variant: z.string().optional(),
  multiple: z.boolean().optional(),
  maxUploadSizeMB: z.preprocess(
    (val) => (val === '' || val === null ? undefined : val),
    z.coerce.number().positive().optional()
  ),
  imageCropEnabled: z.boolean().optional(),
  imageCropRequired: z.boolean().optional(),
  imageCropRatioWidth: z.preprocess(
    (val) => (val === '' || val === null ? undefined : val),
    z.coerce.number().int().positive().optional()
  ),
  imageCropRatioHeight: z.preprocess(
    (val) => (val === '' || val === null ? undefined : val),
    z.coerce.number().int().positive().optional()
  ),
  allowImageDescription: z.boolean().optional(),
  imageDescriptionLabel: z.string().optional(),
  prevPageText: z.string().optional(),
  nextPageText: z.string().optional(),
  placeholder: z.string().optional(),
  defaultValue: z.string().optional(),
  images: z
    .array(z.object({ image: z.any().optional(), src: z.string() }))
    .optional(),
  options: z
    .array(
      z.object({
        trigger: z.string(),
        titles: z.array(
          z.object({
            text: z.string().optional(),
            key: z.string(),
            isOtherOption: z.boolean().optional(),
            defaultValue: z.boolean().optional(),
          })
        ),
        images: z
          .array(z.object({ image: z.any().optional(), src: z.string() }))
          .optional(),
      })
    )
    .optional(),
  matrix: z
    .object({
      columns: z.array(
        z.object({
          trigger: z.string(),
          text: z.string().optional(),
        })
      ),
      rows: z.array(
        z.object({
          trigger: z.string(),
          text: z.string().optional(),
        })
      ),
    })
    .optional(),
  matrixMultiple: z.boolean().optional(),
  routingInitiallyHide: z.boolean().optional(),
  routingSelectedQuestion: z.string().optional(),
  routingSelectedAnswer: z.union([z.string(), z.array(z.string())]).optional(),
  selectAll: z.boolean().optional(),
  selectAllLabel: z.string().optional(),
  linkSource: z.string().optional(),
  linkTags: z.string().optional(),
});

const matrixDefault = {
  columns: [],
  rows: [],
};

const matrixList: {
  type: 'rows' | 'columns';
  heading: string;
  description: string;
}[] = [
  {
    type: 'rows',
    heading: 'Lijst van onderwerpen',
    description:
      'Dit zijn de onderwerpen die in de matrix worden weergegeven. Deze komen in de eerste kolom (verticaal) van de matrix.',
  },
  {
    type: 'columns',
    heading: 'Lijst van kopjes',
    description:
      'Dit zijn de kopjes die gekozen kunnen worden per onderwerp. Deze komen in de eerste rij (horizontaal) van de matrix.',
  },
];

export default function WidgetResourceFormItems(
  props: ResourceFormWidgetProps & EditFieldProps<ResourceFormWidgetProps>
) {
  type FormData = z.infer<typeof formSchema>;
  const [items, commitItems] = useDraftItems<Item>(
    props.items,
    props.onFieldChanged
  );
  const [options, setOptions] = useState<Option[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const selectedItem = selectedItemId
    ? items.find((i) => i.id === selectedItemId) || null
    : null;
  const [selectedOption, setOption] = useState<Option | null>(null);
  const [settingOptions, setSettingOptions] = useState<boolean>(false);
  const panelRef = usePanelSwitchFocus(settingOptions);
  const [file, setFile] = useState<File>();
  const [isFieldKeyUnique, setIsFieldKeyUnique] = useState(true);
  const [isModbreakTypeUnique, setIsModbreakTypeUnique] = useState(true);
  const [matrixOptions, setMatrixOptions] = useState<Matrix>(matrixDefault);
  const [matrixOption, setMatrixOption] = useState<
    (MatrixOption & { type: 'rows' | 'columns' }) | null
  >(null);

  const router = useRouter();
  const { project } = router.query;

  const { data: allStatuses } = useStatuses(project as string);
  const { data: allTags } = useTags(project as string);
  const firstTagType = allTags?.[0]?.type ?? '';
  const { capabilities, error: capabilitiesError } = usePluginCapabilities();

  type OpenItemState = {
    options: Option[];
    matrixOptions: Matrix;
    selectedOption: Option | null;
    matrixOption: (MatrixOption & { type: 'rows' | 'columns' }) | null;
  };

  const optionFields = { titles: [], images: [] };

  function mergeOpenItem(
    currentItems: Item[],
    selectedId: string,
    values: FormData,
    state: OpenItemState
  ) {
    const { trigger: _formTrigger, ...valuesWithoutTrigger } = values;
    return mergeSelectedItem(currentItems, selectedId, {
      ...valuesWithoutTrigger,
      options: applySelectedOptionEdit(
        state.options,
        state.selectedOption,
        values.options,
        optionFields
      ),
      matrix: applySelectedMatrixEdit(
        state.matrixOptions,
        state.matrixOption,
        values.matrix
      ),
    } as Partial<Item>);
  }

  // adds item to items array if no item is selected, otherwise updates the selected item
  async function onSubmit(values: FormData) {
    if (selectedItem) {
      const { trigger: _formTrigger, ...valuesWithoutTrigger } = values;

      const oldOptions = selectedItem.options || [];
      const newOptions = options || [];
      const triggerMap: Record<string, string> = {};
      for (let i = 0; i < Math.min(oldOptions.length, newOptions.length); i++) {
        if (oldOptions[i].trigger !== newOptions[i].trigger) {
          triggerMap[oldOptions[i].trigger] = newOptions[i].trigger;
        }
      }
      const hasTriggerChanges = Object.keys(triggerMap).length > 0;

      commitItems((currentItems) =>
        currentItems.map((item) => {
          if (item.id === selectedItem.id) {
            return { ...item, ...valuesWithoutTrigger };
          }
          if (
            hasTriggerChanges &&
            item.routingSelectedQuestion === selectedItem.trigger
          ) {
            const answers = Array.isArray(item.routingSelectedAnswer)
              ? item.routingSelectedAnswer
              : item.routingSelectedAnswer
                ? [item.routingSelectedAnswer]
                : [];
            const updated = answers.map(
              (answer) => triggerMap[answer] || answer
            );
            return { ...item, routingSelectedAnswer: updated };
          }
          return item;
        })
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
            description: values.description,
            placeholder: values.placeholder,
            defaultValue: values.defaultValue,
            type: values.type,
            tags: values.tags || firstTagType,
            fieldType: values.fieldType,
            fieldKey: values.fieldKey || '',
            fieldRequired: values.fieldRequired || false,
            onlyForModerator: values.onlyForModerator || false,
            enableAddressSearch: values.enableAddressSearch || false,
            minCharacters: values.minCharacters,
            maxCharacters: values.maxCharacters,
            maxChoices: values.maxChoices || '',
            maxChoicesMessage: values.maxChoicesMessage || '',
            variant: values.variant || 'text input',
            multiple: values.multiple || false,
            maxUploadSizeMB: values.maxUploadSizeMB || 25,
            imageCropEnabled: values.imageCropEnabled || false,
            imageCropRequired: values.imageCropRequired || false,
            imageCropRatioWidth: values.imageCropRatioWidth,
            imageCropRatioHeight: values.imageCropRatioHeight,
            allowImageDescription: values.allowImageDescription || false,
            imageDescriptionLabel: values.imageDescriptionLabel || '',
            prevPageText: values.prevPageText || '',
            nextPageText: values.nextPageText || '',
            options: values.options || [],
            matrix: values.matrix || matrixDefault,
            matrixMultiple: values.matrixMultiple || false,
            routingInitiallyHide: values.routingInitiallyHide || false,
            routingSelectedQuestion: values.routingSelectedQuestion || '',
            routingSelectedAnswer: values.routingSelectedAnswer || '',
            selectAll: values.selectAll || false,
            selectAllLabel: values.selectAllLabel || '',
            linkSource: values.linkSource || '',
            linkTags: values.linkTags || '',
          },
        ];
      });
    }
    form.reset(defaults);
    setOptions([]);
    setMatrixOptions(matrixDefault);
  }

  // adds link to options array if no option is selected, otherwise updates the selected option
  function handleAddOption(values: FormData) {
    if (selectedOption) {
      setOptions((currentOptions) =>
        currentOptions.map((option) =>
          option.id === selectedOption.id
            ? {
                ...option,
                titles:
                  values.options?.find((o) => o.trigger === option.trigger)
                    ?.titles || [],
                images:
                  values.options?.find((o) => o.trigger === option.trigger)
                    ?.images || [],
              }
            : option
        )
      );
      setOption(null);
    } else {
      const maxTrigger = options.reduce(
        (max, o) => Math.max(max, parseInt(o.trigger) || 0),
        -1
      );
      const newOption = {
        id: generateId(),
        trigger: `${maxTrigger + 1}`,
        titles: values.options?.[values.options.length - 1].titles || [],
        images: values.options?.[values.options.length - 1].images || [],
      };
      setOptions((currentOptions) => [...currentOptions, newOption]);
    }
  }

  function handleAddMatrixOption(
    values: FormData,
    updatedMatrixOption: 'rows' | 'columns'
  ) {
    if (matrixOption?.type === updatedMatrixOption) {
      setMatrixOptions((currentMatrix) => {
        const updatedMatrix = { ...currentMatrix };

        if (updatedMatrixOption === 'rows') {
          updatedMatrix.rows = updatedMatrix.rows.map((row) =>
            row.id === matrixOption.id
              ? {
                  ...row,
                  text:
                    values.matrix?.rows?.find((r) => r.trigger === row.trigger)
                      ?.text || '',
                }
              : row
          );
        } else {
          updatedMatrix.columns = updatedMatrix.columns.map((column) =>
            column.id === matrixOption.id
              ? {
                  ...column,
                  text:
                    values.matrix?.columns?.find(
                      (c) => c.trigger === column.trigger
                    )?.text || '',
                }
              : column
          );
        }

        return updatedMatrix;
      });

      setMatrixOption(null);
    } else {
      const newTrigger =
        values?.matrix && values?.matrix?.[updatedMatrixOption]?.length > 0
          ? values?.matrix?.[updatedMatrixOption].reduce((max, option) => {
              return parseInt(option?.trigger || '0') > max
                ? parseInt(option?.trigger || '0')
                : max;
            }, 0) + 1
          : '0';

      const newTextObj =
        values?.matrix && values?.matrix?.[updatedMatrixOption]?.length > 0
          ? values?.matrix?.[updatedMatrixOption]?.find(
              (option: { trigger?: string }) =>
                typeof option?.trigger === 'undefined'
            )
          : { text: '' };

      const newText = newTextObj?.text || '';

      const newMatrixOption: MatrixOption = {
        id: generateId(),
        trigger: newTrigger.toString(),
        text: newText,
      };

      setMatrixOptions((currentMatrix) => {
        const editedMatrix = applySelectedMatrixEdit(
          currentMatrix,
          matrixOption,
          values.matrix
        );
        return {
          rows:
            updatedMatrixOption === 'rows'
              ? [...editedMatrix.rows, newMatrixOption]
              : editedMatrix.rows,
          columns:
            updatedMatrixOption === 'columns'
              ? [...editedMatrix.columns, newMatrixOption]
              : editedMatrix.columns,
        };
      });
    }
  }

  const defaults = () => ({
    trigger: '0',
    title: '',
    description: '',
    placeholder: '',
    defaultValue: '',
    type: '',
    tags: firstTagType,
    fieldType: '',
    fieldKey: '',
    fieldRequired: false,
    onlyForModerator: false,
    enableAddressSearch: false,
    minCharacters: '',
    maxCharacters: '',
    maxChoices: '',
    maxChoicesMessage: '',
    variant: 'text input',
    multiple: false,
    maxUploadSizeMB: 25,
    imageCropEnabled: false,
    imageCropRequired: false,
    imageCropRatioWidth: undefined,
    imageCropRatioHeight: undefined,
    allowImageDescription: false,
    imageDescriptionLabel: '',
    prevPageText: '',
    nextPageText: '',
    options: [],
    matrix: matrixDefault,
    matrixMultiple: false,
    routingInitiallyHide: false,
    routingSelectedQuestion: '',
    routingSelectedAnswer: '',
    selectAll: false,
    selectAllLabel: '',
    linkSource: '',
    linkTags: '',
  });

  const form = useForm<FormData>({
    resolver: zodResolver<any, any, any>(formSchema),
    defaultValues: defaults(),
  });

  const { releaseOpenItem } = useOpenItemDraft<Item, FormData, OpenItemState>({
    form,
    openId: selectedItem?.id ?? null,
    state: { options, matrixOptions, selectedOption, matrixOption },
    items,
    commitItems,
    merge: mergeOpenItem,
    validate: (currentItems, selectedId, values) => {
      if (values.type === 'tags' && !allTags?.length) {
        return 'Geen tags gevonden om te selecteren';
      }
      if (!isModbreakTypeUnique) {
        return 'Er kan maar één veld voor officiële reacties per formulier zijn';
      }
      if (['none', 'pagination'].includes(values.type || '')) return undefined;
      return fieldKeyError(currentItems, selectedId, values.fieldKey);
    },
    label: 'Formulier velden',
  });

  function buildFormValues(item: Item) {
    return {
      trigger: item.trigger,
      title: item.title || '',
      description: item.description || '',
      placeholder: item.placeholder || '',
      defaultValue: item.defaultValue || '',
      type: item.type || '',
      tags: item.tags || firstTagType,
      fieldType: item.fieldType || '',
      options: item.options || [],
      fieldKey: item.fieldKey || '',
      fieldRequired: item.fieldRequired || false,
      onlyForModerator: item.onlyForModerator || false,
      enableAddressSearch: item.enableAddressSearch || false,
      minCharacters: item.minCharacters || '',
      maxCharacters: item.maxCharacters || '',
      maxChoices: item.maxChoices || '',
      maxChoicesMessage: item.maxChoicesMessage || '',
      variant: item.variant || '',
      multiple: item.multiple || false,
      maxUploadSizeMB: item.maxUploadSizeMB || 25,
      imageCropEnabled: item.imageCropEnabled || false,
      imageCropRequired: item.imageCropRequired || false,
      imageCropRatioWidth: item.imageCropRatioWidth,
      imageCropRatioHeight: item.imageCropRatioHeight,
      allowImageDescription: item.allowImageDescription || false,
      imageDescriptionLabel: item.imageDescriptionLabel || '',
      prevPageText: item.prevPageText || '',
      nextPageText: item.nextPageText || '',
      matrix: item.matrix || matrixDefault,
      matrixMultiple: item.matrixMultiple || false,
      routingInitiallyHide: item.routingInitiallyHide || false,
      routingSelectedQuestion: item.routingSelectedQuestion || '',
      routingSelectedAnswer: item.routingSelectedAnswer || '',
      selectAll: item.selectAll || false,
      selectAllLabel:
        typeof item.selectAllLabel === 'undefined'
          ? 'Selecteer alles'
          : item.selectAllLabel,
      linkSource: item.linkSource || '',
      linkTags: item.linkTags || '',
    };
  }

  function openItem(item: Item) {
    form.reset(buildFormValues(item));
    setOptions((item.options || []).map(withId));
    const matrix = item.matrix || matrixDefault;
    setMatrixOptions({
      ...matrix,
      rows: (matrix.rows || []).map(withId),
      columns: (matrix.columns || []).map(withId),
    });
    setOption(null);
    setMatrixOption(null);
    setSelectedItemId(item.id ?? null);
  }

  useEffect(() => {
    if (selectedOption) {
      const updatedOptions = [...options];
      const index = options.findIndex(
        (option) => option.id === selectedOption.id
      );
      updatedOptions[index] = { ...selectedOption };

      // Use form.reset to update the entire form state
      form.reset({
        ...form.getValues(), // Retains the current values of other fields
        options: updatedOptions,
      });
    }
  }, [selectedOption, form, options]);

  useEffect(() => {
    form.reset({
      ...form.getValues(),
      matrix: keepPendingMatrixEntries(
        matrixOptions,
        form.getValues('matrix'),
        matrixOption?.type
      ),
    });
  }, [matrixOption, form, matrixOptions]);

  const handleAction = (
    actionType: 'moveUp' | 'moveDown' | 'delete',
    clickedTrigger: string,
    isItemAction: boolean, // Determines if the action is for items or options
    isMatrixAction: boolean = false,
    matrixType: 'rows' | 'columns' = 'rows'
  ) => {
    if (isItemAction) {
      commitItems((currentItems) => {
        const index = currentItems.findIndex(
          (entry) => entry.trigger === clickedTrigger
        );
        const swapIndex = actionType === 'moveUp' ? index - 1 : index + 1;
        const triggerA = currentItems[index]?.trigger;
        const triggerB = currentItems[swapIndex]?.trigger;

        const newItems = handleMovementOrDeletion(
          currentItems,
          actionType,
          clickedTrigger
        ) as Item[];

        if (actionType !== 'delete' && triggerA && triggerB) {
          for (const item of newItems) {
            if (item.routingSelectedQuestion === triggerA) {
              item.routingSelectedQuestion = triggerB;
            } else if (item.routingSelectedQuestion === triggerB) {
              item.routingSelectedQuestion = triggerA;
            }
          }
        }

        return newItems;
      });
    } else if (isMatrixAction) {
      let newMatrixOptions: Matrix;

      const updatedRows =
        matrixType === 'rows'
          ? (handleMovementOrDeletion(
              matrixOptions.rows,
              actionType,
              clickedTrigger
            ) as MatrixOption[])
          : matrixOptions.rows;

      const updatedColumns =
        matrixType === 'columns'
          ? (handleMovementOrDeletion(
              matrixOptions.columns,
              actionType,
              clickedTrigger
            ) as MatrixOption[])
          : matrixOptions.columns;

      newMatrixOptions = {
        ...matrixOptions,
        rows: updatedRows,
        columns: updatedColumns,
      };
      setMatrixOptions(newMatrixOptions);

      form.setValue(
        'matrix',
        keepPendingMatrixEntries(
          newMatrixOptions,
          form.getValues('matrix'),
          matrixOption?.type
        )
      );
    } else {
      setOptions((currentLinks) => {
        return handleMovementOrDeletion(
          currentLinks,
          actionType,
          clickedTrigger
        ) as Option[];
      });
    }
  };

  // This is a helper function to handle moving up, moving down, or deleting an entry
  function handleMovementOrDeletion(
    list: Array<Item | Option | MatrixOption>,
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

  const hasOptions = () => {
    switch (form.watch('type')) {
      case 'checkbox':
      case 'select':
      case 'radiobox':
      case 'matrix':
        return true;
      default:
        return false;
    }
  };

  const hasList = () => {
    switch (form.watch('type')) {
      case 'checkbox':
      case 'select':
      case 'radiobox':
        return true;
      default:
        return false;
    }
  };

  function resetForm() {
    form.reset(defaults());
    setOptions([]);
    setMatrixOptions(matrixDefault);
    setSelectedItemId(null);
  }

  function startNewItem() {
    if (!releaseOpenItem()) return;
    resetForm();
    setSettingOptions(false);
    setOption(null);
    setMatrixOption(null);
  }

  function selectOption(option: Option) {
    if (option.id === selectedOption?.id) return;
    setOptions((currentOptions) =>
      applySelectedOptionEdit(
        currentOptions,
        selectedOption,
        form.getValues('options'),
        optionFields
      )
    );
    setOption(option);
  }

  function selectMatrixOption(
    option: MatrixOption & { type: 'rows' | 'columns' }
  ) {
    if (option.id === matrixOption?.id && option.type === matrixOption?.type) {
      return;
    }
    setMatrixOptions((currentMatrix) =>
      applySelectedMatrixEdit(
        currentMatrix,
        matrixOption,
        form.getValues('matrix')
      )
    );
    setMatrixOption(option);
  }

  function handleSaveOptions() {
    const editedOptions = applySelectedOptionEdit(
      options,
      selectedOption,
      form.getValues('options'),
      optionFields
    );
    setOptions(editedOptions);
    form.setValue('options', editedOptions);
    setSettingOptions(false);
    setOption(null);
  }

  function handleSaveMatrixOptions() {
    const editedMatrix = applySelectedMatrixEdit(
      matrixOptions,
      matrixOption,
      form.getValues('matrix')
    );
    setMatrixOptions(editedMatrix);
    form.setValue('matrix', editedMatrix);
    setSettingOptions(false);
    setMatrixOption(null);
  }

  useEffect(() => {
    const defaultFormItem = defaultFormValues.find(
      (item) => item.type === form.watch('type')
    );

    if (defaultFormItem) {
      const savedFieldKey =
        selectedItem?.type === defaultFormItem.type
          ? selectedItem.fieldKey
          : '';
      form.setValue(
        'fieldKey',
        savedFieldKey || defaultFormItem.fieldKey || ''
      );
      if (form.watch('title') === '') {
        form.setValue('title', defaultFormItem.title || '');
      }
      if (form.watch('description') === '') {
        form.setValue('description', defaultFormItem.description || '');
      }
      if (form.watch('fieldType') === '') {
        form.setValue('fieldType', defaultFormItem.fieldType || '');
      }

      if (defaultFormItem.fieldType === 'text' && !form.watch('variant')) {
        const variant =
          defaultFormItem.type === 'summary' ||
          defaultFormItem.type === 'description'
            ? 'textarea'
            : 'text input';
        form.setValue('variant', variant);
      }
    } else if (form.watch('type') === 'pagination') {
      form.setValue('fieldType', 'pagination');
      form.setValue('fieldKey', '');
      form.setValue('title', '');
      form.setValue('description', '');
    } else if (
      form.watch('type') === 'documentUpload' ||
      form.watch('type') === 'imageUpload'
    ) {
      const recommendedFieldKey =
        form.watch('type') === 'documentUpload'
          ? 'documents'
          : form.watch('type') === 'imageUpload'
            ? 'images'
            : '';

      form.setValue('fieldKey', recommendedFieldKey);
    } else if (form.watch('type') === 'timeline') {
      if (form.watch('fieldKey') === '') {
        form.setValue('fieldKey', 'timeline');
      }
      form.setValue('fieldType', 'timeline');
    } else if (form.watch('type') === 'resourceLink') {
      form.setValue('fieldType', 'resourceLink');
      if (!form.watch('linkSource')) {
        form.setValue('linkSource', 'openstad');
      }
    } else if (form.watch('type') === 'modbreak') {
      if (form.watch('fieldKey') === '') {
        form.setValue('fieldKey', 'modBreaks');
      }
      form.setValue('fieldType', 'modbreak');
      form.setValue('fieldRequired', false);
      form.setValue('onlyForModerator', false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.watch('type')]);

  useEffect(() => {
    const subscription = form.watch((values, { name, type }) => {
      if (name !== 'type' || type !== 'change') return;
      const defaultItem = defaultFormValues.find(
        (item) => item.type === values.type
      );
      if (defaultItem?.fieldType === 'text' && defaultItem.variant) {
        form.setValue('variant', defaultItem.variant);
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  useEffect(() => {
    const type = form.watch('type');
    if (type === 'pagination' || type === 'none') {
      setIsFieldKeyUnique(true);
      return;
    }

    const key = form.watch('fieldKey');

    if (key) {
      const isUnique = items.every(
        (item) =>
          (selectedItem && item.id === selectedItem.id) || item.fieldKey !== key
      );

      setIsFieldKeyUnique(isUnique);
    } else {
      setIsFieldKeyUnique(false);
    }

    if (type === 'modbreak') {
      const isTypeUnique = items.every(
        (item) =>
          (selectedItem && item.id === selectedItem.id) ||
          item.type !== 'modbreak'
      );
      setIsModbreakTypeUnique(isTypeUnique);
    } else {
      setIsModbreakTypeUnique(true);
    }
  }, [form.watch('fieldKey'), form.watch('type'), selectedItem]);

  return (
    <div>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="w-full grid gap-4">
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
                                setSettingOptions(false);
                              }}>
                              <span
                                dangerouslySetInnerHTML={{
                                  __html: sanitizeHtml(
                                    item.type === 'pagination'
                                      ? '--- Nieuwe pagina ---'
                                      : item.title || 'Geen titel'
                                  ),
                                }}
                              />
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
                {selectedItem && (
                  <Button
                    className="w-full mt-4"
                    type="button"
                    onClick={startNewItem}>
                    Nieuw item
                  </Button>
                )}
              </div>
            </div>

            {settingOptions ? (
              <div
                ref={panelRef}
                tabIndex={-1}
                role="group"
                aria-label="Antwoordopties"
                className="p-6 bg-white rounded-md col-span-2 grid grid-cols-1 lg:grid-cols-2 gap-x-6">
                {form.watch('type') === 'matrix' ? (
                  matrixList.map((matrixItem) => (
                    <>
                      <div className="flex flex-col justify-between">
                        <div className="flex flex-col gap-y-2">
                          <Heading size="xl">{matrixItem.heading}</Heading>
                          <FormDescription>
                            {matrixItem.description}
                          </FormDescription>
                          <Separator className="mt-2" />

                          <div className="flex flex-col gap-1">
                            {matrixOptions?.[matrixItem.type]?.length > 0
                              ? matrixOptions?.[matrixItem.type]
                                  .sort(
                                    (a, b) =>
                                      parseInt(a.trigger) - parseInt(b.trigger)
                                  )
                                  .map((option, index) => (
                                    <div
                                      key={index}
                                      className={`flex cursor-pointer justify-between border border-secondary ${
                                        option.id === selectedOption?.id &&
                                        'bg-secondary'
                                      }`}>
                                      <span className="flex gap-2 py-3 px-2">
                                        <ArrowUp
                                          className="cursor-pointer"
                                          onClick={() =>
                                            handleAction(
                                              'moveUp',
                                              option.trigger,
                                              false,
                                              true,
                                              matrixItem.type
                                            )
                                          }
                                        />
                                        <ArrowDown
                                          className="cursor-pointer"
                                          onClick={() =>
                                            handleAction(
                                              'moveDown',
                                              option.trigger,
                                              false,
                                              true,
                                              matrixItem.type
                                            )
                                          }
                                        />
                                      </span>
                                      <span
                                        className="py-3 px-2 w-full"
                                        onClick={() =>
                                          selectMatrixOption({
                                            ...option,
                                            type: matrixItem.type,
                                          })
                                        }>
                                        {option?.text}
                                      </span>
                                      <span className="py-3 px-2">
                                        <X
                                          className="cursor-pointer"
                                          onClick={() =>
                                            handleAction(
                                              'delete',
                                              option.trigger,
                                              false,
                                              true,
                                              matrixItem.type
                                            )
                                          }
                                        />
                                      </span>
                                    </div>
                                  ))
                              : ''}
                          </div>

                          {(() => {
                            const currentOption = matrixOptions?.[
                              matrixItem.type
                            ].findIndex(
                              (option) => option.id === matrixOption?.id
                            );
                            const activeOption =
                              currentOption !== -1
                                ? currentOption
                                : matrixOptions?.[matrixItem.type]?.length;

                            return (
                              <FormField
                                key={activeOption}
                                control={form.control}
                                name={`matrix.${matrixItem.type}.${activeOption}.text`}
                                render={({ field }) => (
                                  <FormItem>
                                    <Input {...field} />
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            );
                          })()}

                          <Button
                            className="w-full bg-secondary text-black hover:text-white mt-4"
                            type="button"
                            onClick={() =>
                              handleAddMatrixOption(
                                form.getValues(),
                                matrixItem.type
                              )
                            }>
                            {matrixOption &&
                            matrixOption.type === matrixItem.type
                              ? 'Nieuwe optie'
                              : 'Voeg optie toe aan lijst'}
                          </Button>
                        </div>

                        {matrixItem.type === 'rows' && (
                          <div className="flex gap-2">
                            <Button
                              className="w-fit mt-4"
                              type="button"
                              onClick={() => handleSaveMatrixOptions()}>
                              Terug
                            </Button>
                          </div>
                        )}
                      </div>
                    </>
                  ))
                ) : (
                  <div className="flex flex-col justify-between">
                    <div className="flex flex-col gap-y-2">
                      <Heading size="xl">Antwoordopties</Heading>
                      <Separator className="mt-2" />
                      {hasList() &&
                        (() => {
                          const currentOption = options.findIndex(
                            (option) => option.id === selectedOption?.id
                          );
                          const activeOption =
                            currentOption !== -1
                              ? currentOption
                              : options.length;

                          return (
                            <Fragment key={activeOption}>
                              <FormField
                                control={form.control}
                                name={`options.${activeOption}.titles.0.key`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Optie tekst</FormLabel>
                                    <Input {...field} />
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />

                              <FormField
                                control={form.control}
                                // @ts-ignore
                                name={`options.${activeOption}.titles.0.isOtherOption`}
                                render={({ field }) => (
                                  <>
                                    <FormItem
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'flex-start',
                                        flexDirection: 'row',
                                        marginTop: '10px',
                                      }}>
                                      {YesNoSelect(field, props)}
                                      <FormLabel
                                        style={{
                                          marginTop: 0,
                                          marginLeft: '6px',
                                        }}>
                                        Is &apos;Anders, namelijk...&apos;
                                      </FormLabel>
                                      <FormMessage />
                                    </FormItem>
                                    <FormDescription>
                                      Als je deze optie selecteert, wordt er
                                      automatisch een tekstveld toegevoegd aan
                                      het formulier. Het tekstveld wordt
                                      zichtbaar wanneer deze optie wordt
                                      geselecteerd.
                                    </FormDescription>
                                  </>
                                )}
                              />

                              {form.watch('type') === 'checkbox' && (
                                <FormField
                                  control={form.control}
                                  // @ts-ignore
                                  name={`options.${activeOption}.titles.0.defaultValue`}
                                  render={({ field }) => (
                                    <>
                                      <FormItem
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'flex-start',
                                          flexDirection: 'row',
                                          marginTop: '10px',
                                        }}>
                                        {YesNoSelect(field, props)}
                                        <FormLabel
                                          style={{
                                            marginTop: 0,
                                            marginLeft: '6px',
                                          }}>
                                          Standaard aangevinkt?
                                        </FormLabel>
                                        <FormMessage />
                                      </FormItem>
                                      <FormDescription>
                                        Als je deze optie selecteert, wordt deze
                                        optie standaard aangevinkt.
                                      </FormDescription>
                                    </>
                                  )}
                                />
                              )}
                            </Fragment>
                          );
                        })()}

                      {/* <FormField
                              control={form.control}
                              name={`options.${options.length - 1}.key`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Key</FormLabel>
                                  <Input {...field} />
                                  <FormMessage />
                                </FormItem>
                              )}
                            /> */}

                      <Button
                        className="w-full bg-secondary text-black hover:text-white mt-4"
                        type="button"
                        onClick={() => handleAddOption(form.getValues())}>
                        {selectedOption
                          ? 'Nieuwe optie'
                          : 'Voeg optie toe aan lijst'}
                      </Button>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        className="w-fit mt-4"
                        type="button"
                        onClick={() => handleSaveOptions()}>
                        Terug
                      </Button>
                    </div>
                  </div>
                )}
                {hasList() && (
                  <div>
                    <Heading size="xl">Lijst van antwoordopties</Heading>
                    <Separator className="my-4" />
                    <div className="flex flex-col gap-1">
                      {options.length > 0
                        ? options
                            .sort(
                              (a, b) =>
                                parseInt(a.trigger) - parseInt(b.trigger)
                            )
                            .map((option, index) => (
                              <div
                                key={index}
                                className={`flex cursor-pointer justify-between border border-secondary ${
                                  option.id === selectedOption?.id &&
                                  'bg-secondary'
                                }`}>
                                <span className="flex gap-2 py-3 px-2">
                                  <ArrowUp
                                    className="cursor-pointer"
                                    onClick={() =>
                                      handleAction(
                                        'moveUp',
                                        option.trigger,
                                        false
                                      )
                                    }
                                  />
                                  <ArrowDown
                                    className="cursor-pointer"
                                    onClick={() =>
                                      handleAction(
                                        'moveDown',
                                        option.trigger,
                                        false
                                      )
                                    }
                                  />
                                </span>
                                <span
                                  className="py-3 px-2 w-full"
                                  onClick={() => selectOption(option)}>
                                  {option?.titles?.[0].key}
                                </span>
                                <span className="py-3 px-2">
                                  <X
                                    className="cursor-pointer"
                                    onClick={() =>
                                      handleAction(
                                        'delete',
                                        option.trigger,
                                        false
                                      )
                                    }
                                  />
                                </span>
                              </div>
                            ))
                        : 'Geen options'}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div
                ref={panelRef}
                tabIndex={-1}
                role="group"
                aria-label="Inzending Formulier items"
                className="p-6 bg-white rounded-md flex flex-col justify-between col-span-2">
                <div>
                  <Heading size="xl">Inzending Formulier items</Heading>
                  <Separator className="my-4" />
                  <div className="w-full flex flex-col gap-y-4">
                    <FormField
                      control={form.control}
                      name="type"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Type antwoorden</FormLabel>
                          <Select
                            value={field.value}
                            onValueChange={field.onChange}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Kies type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="none">
                                Informatie blok
                              </SelectItem>
                              <SelectItem value="radiobox">
                                Enkele keuze
                              </SelectItem>
                              <SelectItem value="text">Tekstveld</SelectItem>
                              <SelectItem value="checkbox">
                                Meerkeuze
                              </SelectItem>
                              <SelectItem value="map">Locatie</SelectItem>
                              <SelectItem value="imageUpload">
                                Afbeelding upload
                              </SelectItem>
                              <SelectItem value="documentUpload">
                                Document upload
                              </SelectItem>
                              <SelectItem value="select">Dropdown</SelectItem>
                              <SelectItem value="matrix">
                                Matrix vraag
                              </SelectItem>
                              <SelectItem value="pagination">
                                Voeg pagina toe
                              </SelectItem>

                              <SelectItem value="title">
                                Inzending: Titel
                              </SelectItem>
                              <SelectItem value="summary">
                                Inzending: Samenvatting
                              </SelectItem>
                              <SelectItem value="description">
                                Inzending: Beschrijving
                              </SelectItem>
                              <SelectItem value="images">
                                Inzending: Uploaden afbeeldingen
                              </SelectItem>
                              <SelectItem value="tags">
                                Inzending: Tags
                              </SelectItem>
                              <SelectItem value="status">
                                Inzending: Status
                              </SelectItem>
                              <SelectItem value="location">
                                Inzending: Locatie
                              </SelectItem>
                              <SelectItem value="estimate">
                                Inzending: Geschatte kosten
                              </SelectItem>
                              <SelectItem value="role">
                                Inzending: Rol
                              </SelectItem>
                              <SelectItem value="phone">
                                Inzending: Telefoonnummer
                              </SelectItem>
                              <SelectItem value="advice">
                                Inzending: Tips
                              </SelectItem>
                              <SelectItem value="budget">
                                Inzending: Budget
                              </SelectItem>
                              <SelectItem value="timeline">
                                Inzending: Tijdlijn
                              </SelectItem>
                              <SelectItem
                                value="resourceLink"
                                disabled={!capabilities.linkRequests}>
                                {capabilities.linkRequests
                                  ? 'Inzending koppelen'
                                  : 'Inzending koppelen (plugin niet actief)'}
                              </SelectItem>
                              <SelectItem
                                value="modbreak"
                                disabled={items.some(
                                  (item) =>
                                    item.type === 'modbreak' &&
                                    (!selectedItem ||
                                      item.id !== selectedItem.id)
                                )}>
                                Inzending: Officiële reactie
                              </SelectItem>
                            </SelectContent>
                          </Select>
                          {capabilitiesError ? (
                            <p className="text-sm text-destructive">
                              De plugin-instellingen konden niet worden geladen.
                              Vraagtypes van plugins zijn daardoor niet
                              beschikbaar.
                            </p>
                          ) : null}
                          <FormMessage />
                        </FormItem>
                      )}></FormField>

                    {form.watch('type') !== 'pagination' && (
                      <>
                        <FormField
                          control={form.control}
                          name="title"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Titel/Vraag</FormLabel>
                              <FormControl>
                                <TrixEditor
                                  value={field.value || ''}
                                  onChange={(val) => field.onChange(val)}
                                />
                              </FormControl>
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
                              <FormControl>
                                <TrixEditor
                                  value={field.value || ''}
                                  onChange={(val) => field.onChange(val)}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </>
                    )}

                    {form.watch('type') === 'pagination' && (
                      <>
                        <FormField
                          control={form.control}
                          name="prevPageText"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Tekst voor: Vorige pagina</FormLabel>
                              <Input {...field} />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="nextPageText"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Tekst voor: Volgende pagina</FormLabel>
                              <Input {...field} />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </>
                    )}

                    {form.watch('type') === 'title' && (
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
                    )}

                    {form.watch('type') !== 'none' &&
                      form.watch('type') !== 'pagination' && (
                        <FormField
                          control={form.control}
                          name="fieldKey"
                          render={({ field }) => {
                            const nonStaticType = [
                              'none',
                              'pagination',
                              'radiobox',
                              'text',
                              'checkbox',
                              'map',
                              'imageUpload',
                              'documentUpload',
                              'select',
                              'matrix',
                              'timeline',
                              'resourceLink',
                              'modbreak',
                            ];
                            const type = form.watch('type');
                            const fieldKey = !nonStaticType.includes(type || '')
                              ? type
                              : '';

                            return (
                              <FormItem>
                                <FormLabel>Key voor het opslaan</FormLabel>
                                <em className="text-xs">
                                  Deze moet uniek zijn bijvoorbeeld:
                                  ‘samenvatting’
                                </em>

                                <Input
                                  {...field}
                                  disabled={!!fieldKey || type === 'modbreak'}
                                />
                                {(!field.value ||
                                  !isFieldKeyUnique ||
                                  !isModbreakTypeUnique) && (
                                  <FormMessage>
                                    {!field.value
                                      ? 'Key is verplicht'
                                      : !isModbreakTypeUnique
                                        ? 'Er kan maar één veld voor officiële reacties per formulier zijn'
                                        : 'Key moet uniek zijn'}
                                  </FormMessage>
                                )}
                              </FormItem>
                            );
                          }}
                        />
                      )}
                    {form.watch('type') === 'tags' && (
                      <>
                        <FormField
                          control={form.control}
                          name="tags"
                          render={({ field }) => {
                            if (
                              form.watch('fieldKey') !==
                              `tags[${field.value || firstTagType}]`
                            ) {
                              form.setValue(
                                'fieldKey',
                                `tags[${field.value || firstTagType}]`
                              );
                            }

                            if (!allTags || allTags.length === 0) {
                              return (
                                <p
                                  style={{
                                    fontSize: '14px',
                                    margin: '20px 0',
                                    color: 'red',
                                  }}>
                                  <strong>
                                    Geen tags gevonden om te selecteren. Maak
                                    dit aan onder het kopje &apos;Tags&apos;
                                  </strong>
                                </p>
                              );
                            }

                            return (
                              <FormItem>
                                <FormLabel>
                                  Welk type tag moet als keuze in het formulier
                                  komen?
                                </FormLabel>
                                <Select
                                  value={field.value || firstTagType}
                                  onValueChange={(value) => {
                                    field.onChange(value);
                                    form.setValue(
                                      'fieldKey',
                                      `tags[${value || firstTagType}]`
                                    );
                                  }}>
                                  <SelectTrigger>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {allTags
                                      .reduce((uniqueTags: any[], tag: any) => {
                                        if (
                                          !uniqueTags.some(
                                            (t) => t.type === tag.type
                                          )
                                        ) {
                                          uniqueTags.push(tag);
                                        }
                                        return uniqueTags;
                                      }, [])
                                      .map((tag: any) => (
                                        <SelectItem
                                          key={tag.id}
                                          value={tag.type}>
                                          {tag.type}
                                        </SelectItem>
                                      ))}
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            );
                          }}
                        />

                        <FormField
                          control={form.control}
                          name="fieldType"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Hoe wil je de tags weergeven in het formulier?
                              </FormLabel>
                              <FormDescription>
                                De weergave heeft niet alleen invloed op het
                                uiterlijk, maar ook op de werking. Met de keuze
                                voor checkboxes sta je ook toe dat er meerdere
                                tags gekozen kunnen worden.
                              </FormDescription>
                              <Select
                                value={field.value}
                                onValueChange={field.onChange}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Kies type" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="select">
                                    Dropdown
                                  </SelectItem>
                                  <SelectItem value="checkbox">
                                    Checkbox
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        {form.watch('fieldType') === 'checkbox' && (
                          <>
                            <FormField
                              control={form.control}
                              name="selectAll"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>
                                    Voeg een &apos;Selecteer alles&apos; optie
                                    toe?
                                  </FormLabel>
                                  <Select
                                    onValueChange={(e: string) =>
                                      field.onChange(e === 'true')
                                    }
                                    value={field.value ? 'true' : 'false'}>
                                    <FormControl>
                                      <SelectTrigger>
                                        <SelectValue placeholder="Kies een optie" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="true">Ja</SelectItem>
                                      <SelectItem value="false">Nee</SelectItem>
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            {!!form.watch('selectAll') && (
                              <FormField
                                control={form.control}
                                name="selectAllLabel"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>
                                      Label voor de &apos;Selecteer alles&apos;
                                      optie
                                    </FormLabel>
                                    <Input {...field} />
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            )}
                          </>
                        )}
                      </>
                    )}
                    {form.watch('type') === 'status' &&
                      (!allStatuses || allStatuses.length === 0) && (
                        <p
                          style={{
                            fontSize: '14px',
                            margin: '20px 0',
                            color: 'red',
                          }}>
                          <strong>
                            Geen statussen gevonden om te selecteren. Maak dit
                            aan onder het kopje &apos;Statussen&apos;
                          </strong>
                        </p>
                      )}
                    {![
                      'none',
                      'pagination',
                      'a-b-slider',
                      'sort',
                      'scale',
                      'modbreak',
                    ].includes(form.watch('type') || '') && (
                      <FormField
                        control={form.control}
                        name="fieldRequired"
                        render={({ field }) => {
                          const staticType = [
                            'title',
                            'summary',
                            'description',
                          ];
                          const type = form.watch('type');
                          const required = staticType.includes(type || '');

                          return (
                            <FormItem>
                              <FormLabel>
                                Is dit veld verplicht?
                                <InfoDialog
                                  content={
                                    'Voor de volgende types zijn deze velden altijd veplicht: Titel, Samenvatting en Beschrijving'
                                  }
                                />
                                {form.watch('type') === 'matrix' && (
                                  <FormDescription>
                                    Als je het veld <b>verplicht</b> maakt
                                    moeten gebruikers bij elke rij een antwoord
                                    selecteren. Als je het veld{' '}
                                    <b>niet verplicht</b> maakt kunnen
                                    gebruikers elke rij overslaan en invullen
                                    wat ze willen.
                                  </FormDescription>
                                )}
                              </FormLabel>
                              <Select
                                onValueChange={(e: string) =>
                                  field.onChange(e === 'true')
                                }
                                value={
                                  required
                                    ? 'true'
                                    : field.value
                                      ? 'true'
                                      : 'false'
                                }
                                disabled={required}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Kies een optie" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="true">Ja</SelectItem>
                                  <SelectItem value="false">Nee</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          );
                        }}
                      />
                    )}
                    {['description', 'text'].includes(
                      form.watch('type') || ''
                    ) && (
                      <>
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
                        <FormField
                          control={form.control}
                          name="variant"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Welke opmaak krijgt het tekstveld?
                              </FormLabel>
                              <FormDescription>
                                Bij een specifiek doel (zoals naam of
                                telefoonnummer) kan de browser het veld
                                automatisch invullen.
                              </FormDescription>
                              <Select
                                value={field.value || 'text input'}
                                onValueChange={field.onChange}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Kies een optie" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="text input">
                                    1 regel
                                  </SelectItem>
                                  <SelectItem value="textarea">
                                    Tekstvak
                                  </SelectItem>
                                  <SelectItem value="richtext">
                                    Tekstvak met opmaak
                                  </SelectItem>
                                  <SelectItem value="email">
                                    E-mail (validatie)
                                  </SelectItem>
                                  <SelectItem value="name">Naam</SelectItem>
                                  <SelectItem value="given-name">
                                    Voornaam
                                  </SelectItem>
                                  <SelectItem value="family-name">
                                    Achternaam
                                  </SelectItem>
                                  <SelectItem value="tel">
                                    Telefoonnummer
                                  </SelectItem>
                                  <SelectItem value="postal-code">
                                    Postcode
                                  </SelectItem>
                                  <SelectItem value="street-address">
                                    Adres
                                  </SelectItem>
                                  <SelectItem value="address-level2">
                                    Woonplaats
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        {form.watch('type') !== 'title' &&
                          form.watch('type') !== 'summary' &&
                          form.watch('type') !== 'description' && (
                            <>
                              <FormField
                                control={form.control}
                                name="minCharacters"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>
                                      Minimaal aantal tekens
                                    </FormLabel>
                                    <Input {...field} />
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              <FormField
                                control={form.control}
                                name="maxCharacters"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>
                                      Maximaal aantal tekens
                                    </FormLabel>
                                    <Input {...field} />
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </>
                          )}
                      </>
                    )}

                    {form.watch('type') === 'matrix' && (
                      <FormField
                        control={form.control}
                        name="matrixMultiple"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              Mogen er meerdere antwoorden per rij worden
                              geselecteerd?
                            </FormLabel>
                            <Select
                              onValueChange={(e: string) =>
                                field.onChange(e === 'true')
                              }
                              value={field.value ? 'true' : 'false'}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Kies een optie" />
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

                    {form.watch('type') === 'checkbox' && (
                      <>
                        <FormField
                          control={form.control}
                          name="maxChoices"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Maximaal te selecteren opties
                              </FormLabel>
                              <FormDescription>
                                <em className="text-xs">
                                  Als je wilt dat er maximaal een aantal opties
                                  geselecteerd kunnen worden, vul dan hier het
                                  aantal in.
                                </em>
                              </FormDescription>
                              <Input {...field} />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="maxChoicesMessage"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Maximaal aantal bereikt melding
                              </FormLabel>
                              <FormDescription>
                                <em className="text-xs">
                                  Als het maximaal aantal opties is
                                  geselecteerd, geef dan een melding aan de
                                  gebruiker. Dit is optioneel.
                                </em>
                              </FormDescription>
                              <Input {...field} />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </>
                    )}

                    {(form.watch('type') === 'imageUpload' ||
                      form.watch('type') === 'documentUpload' ||
                      form.watch('type') === 'images') && (
                      <FormField
                        control={form.control}
                        name="multiple"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              Mogen er meerdere{' '}
                              {form.watch('type') === 'documentUpload'
                                ? 'documenten'
                                : 'afbeeldingen'}{' '}
                              tegelijkertijd geüpload worden?
                            </FormLabel>
                            <Select
                              onValueChange={(e: string) =>
                                field.onChange(e === 'true')
                              }
                              value={field.value ? 'true' : 'false'}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Kies een optie" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="true">Ja</SelectItem>
                                <SelectItem value="false">Nee</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {(form.watch('type') === 'imageUpload' ||
                      form.watch('type') === 'documentUpload') && (
                      <FormField
                        control={form.control}
                        name="maxUploadSizeMB"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Maximale uploadgrootte (MB)</FormLabel>
                            <FormDescription>
                              <em className="text-xs">
                                De maximale bestandsgrootte die een gebruiker
                                mag uploaden. Standaard 25 MB. Let op: de server
                                hanteert een absolute bovengrens (standaard 25
                                MB); hogere waarden kunnen alsnog door de server
                                geweigerd worden.
                              </em>
                            </FormDescription>
                            <Input type="number" min="1" {...field} />
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {(form.watch('type') === 'imageUpload' ||
                      form.watch('type') === 'images') && (
                      <>
                        <FormField
                          control={form.control}
                          name="allowImageDescription"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Mag de indiener een opmerking bij een afbeelding
                                zetten?
                              </FormLabel>
                              <Select
                                onValueChange={(e: string) =>
                                  field.onChange(e === 'true')
                                }
                                value={field.value ? 'true' : 'false'}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Kies een optie" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="true">Ja</SelectItem>
                                  <SelectItem value="false">Nee</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        {form.watch('allowImageDescription') && (
                          <FormField
                            control={form.control}
                            name="imageDescriptionLabel"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>
                                  Label van het opmerkingveld
                                </FormLabel>
                                <FormDescription>
                                  <em className="text-xs">
                                    Standaard: &quot;Opmerking bij deze
                                    afbeelding&quot;.
                                  </em>
                                </FormDescription>
                                <Input type="text" {...field} />
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        )}

                        {form.watch('allowImageDescription') &&
                          form.watch('fieldKey') !== 'images' && (
                            <FormDescription>
                              <em className="text-xs text-red-600">
                                Let op: de opmerking wordt alleen opgeslagen in
                                de eigen afbeeldingen-kolom van de inzending (en
                                dus alleen op de detailpagina getoond) als de
                                veldsleutel exact &quot;images&quot; is. Bij een
                                andere veldsleutel komt de waarde in extraData
                                terecht en wordt hij niet getoond.
                              </em>
                            </FormDescription>
                          )}

                        {form.watch('allowImageDescription') &&
                          form.watch('fieldKey') === 'images' && (
                            <FormDescription>
                              <em className="text-xs text-red-600">
                                Let op: de opmerking is openbaar. Ze wordt op de
                                detailpagina onder de afbeelding getoond, tenzij
                                &quot;Beschrijving van de afbeelding tonen&quot;
                                in de detail-widget uit staat.
                              </em>
                            </FormDescription>
                          )}
                      </>
                    )}

                    {['map', 'location'].includes(form.watch('type') || '') && (
                      <FormField
                        control={form.control}
                        name="enableAddressSearch"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              Kan de gebruiker de locatie zoeken met postcode en
                              huisnummer?
                            </FormLabel>
                            <FormDescription>
                              <em className="text-xs">
                                Toont invulvelden voor postcode en huisnummer
                                boven de kaart. Bij een match wordt de pin op
                                het gevonden adres gezet.
                              </em>
                            </FormDescription>
                            <Select
                              onValueChange={(e: string) =>
                                field.onChange(e === 'true')
                              }
                              value={field.value ? 'true' : 'false'}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Kies een optie" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="true">Ja</SelectItem>
                                <SelectItem value="false">Nee</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {(form.watch('type') === 'imageUpload' ||
                      form.watch('type') === 'images') && (
                      <FormField
                        control={form.control}
                        name="imageCropEnabled"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              Mag de gebruiker de afbeelding bijsnijden?
                            </FormLabel>
                            <Select
                              onValueChange={(e: string) =>
                                field.onChange(e === 'true')
                              }
                              value={field.value ? 'true' : 'false'}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Kies een optie" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="true">Ja</SelectItem>
                                <SelectItem value="false">Nee</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {(form.watch('type') === 'imageUpload' ||
                      form.watch('type') === 'images') &&
                      form.watch('imageCropEnabled') && (
                        <FormField
                          control={form.control}
                          name="imageCropRequired"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Is bijsnijden verplicht?</FormLabel>
                              <Select
                                onValueChange={(e: string) =>
                                  field.onChange(e === 'true')
                                }
                                value={field.value ? 'true' : 'false'}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Kies een optie" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="true">Ja</SelectItem>
                                  <SelectItem value="false">Nee</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}

                    {form.watch('type') !== 'pagination' &&
                      form.watch('type') !== 'modbreak' && (
                        <FormField
                          control={form.control}
                          name="onlyForModerator"
                          render={({ field }) => {
                            const type = form.watch('type');

                            return (
                              <FormItem>
                                <FormLabel>
                                  Wie mag de ingevulde waarde van dit veld zien?
                                </FormLabel>
                                <Select
                                  onValueChange={(e: string) =>
                                    field.onChange(e === 'true')
                                  }
                                  value={field.value ? 'true' : 'false'}>
                                  <FormControl>
                                    <SelectTrigger>
                                      <SelectValue placeholder="Kies een optie" />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    <SelectItem value="false">
                                      Iedereen
                                    </SelectItem>
                                    <SelectItem value="true">
                                      Alleen admin gebruikers
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            );
                          }}
                        />
                      )}

                    {[
                      'text',
                      'title',
                      'summary',
                      'description',
                      'estimate',
                      'role',
                      'phone',
                      'advice',
                      'budget',
                    ].includes(form.watch('type') || '') && (
                      <FormField
                        control={form.control}
                        name="defaultValue"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Standaard ingevulde waarde</FormLabel>
                            <Input {...field} />
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {![
                      'title',
                      'summary',
                      'description',
                      'pagination',
                    ].includes(form.watch('type') || '') && (
                      <FormField
                        control={form.control}
                        name="routingInitiallyHide"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              Is deze vraag altijd zichtbaar?
                            </FormLabel>
                            <Select
                              onValueChange={(e: string) =>
                                field.onChange(e === 'true')
                              }
                              value={field.value ? 'true' : 'false'}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Kies een optie" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {/* True and false are deliberately switched */}
                                <SelectItem value="true">Nee</SelectItem>
                                <SelectItem value="false">Ja</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {form.watch('routingInitiallyHide') && (
                      <>
                        <FormField
                          control={form.control}
                          name="routingSelectedQuestion"
                          render={({ field }) => {
                            const formFields = items || [];
                            let formMultipleChoiceFields = formFields.filter(
                              (f: any) =>
                                (f.type === 'radiobox' ||
                                  f.type === 'checkbox' ||
                                  f.type === 'select' ||
                                  f.type === 'tags') &&
                                f.trigger !== form.watch('trigger')
                            );

                            return (
                              <FormItem>
                                <FormLabel>
                                  Welke vraag beïnvloedt de zichtbaarheid van
                                  deze vraag?
                                </FormLabel>

                                {formMultipleChoiceFields.length === 0 ? (
                                  <p
                                    className="text-sm"
                                    style={{
                                      padding: '11px',
                                      borderLeft: '4px solid red',
                                      backgroundColor: '#ffdbd7',
                                      borderTopRightRadius: '5px',
                                      borderBottomRightRadius: '5px',
                                      marginTop: '12px',
                                    }}>
                                    Je hebt nog geen meerkeuze, enkele keuze of
                                    afbeelding keuze vragen toegevoegd. Voeg
                                    deze eerst toe om deze vraag te kunnen tonen
                                    op basis van een ander antwoord.
                                  </p>
                                ) : (
                                  <Select
                                    value={field.value}
                                    onValueChange={(value) => {
                                      field.onChange(value);
                                      form.setValue(
                                        'routingSelectedAnswer',
                                        []
                                      );
                                    }}>
                                    <FormControl>
                                      <SelectTrigger>
                                        <SelectValue placeholder="Kies een vraag" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContentScrollable>
                                      {formMultipleChoiceFields.map(
                                        (f: any) => (
                                          <SelectItem
                                            key={f.trigger}
                                            value={f.trigger}>
                                            {stripHtml(f.title) || f.fieldKey}
                                          </SelectItem>
                                        )
                                      )}
                                    </SelectContentScrollable>
                                  </Select>
                                )}

                                <FormMessage />
                              </FormItem>
                            );
                          }}
                        />

                        {form.watch('routingSelectedQuestion') !== '' && (
                          <FormField
                            control={form.control}
                            name="routingSelectedAnswer"
                            render={({ field }) => {
                              const selectedQuestion = items?.find(
                                (i: any) =>
                                  i.trigger ===
                                  form.watch('routingSelectedQuestion')
                              );
                              let options = selectedQuestion?.options || [];

                              if (selectedQuestion?.type === 'tags') {
                                options = allTags
                                  .filter(
                                    (tag: any) =>
                                      tag.type === selectedQuestion.tags
                                  )
                                  .map((tag: any, index: number) => ({
                                    trigger: `${index}`,
                                    titles: [{ key: tag.name }],
                                  }));
                              }

                              const optionTriggers = options.map(
                                (o: any) => o.trigger
                              );
                              const rawValues = Array.isArray(field.value)
                                ? field.value
                                : field.value
                                  ? [field.value]
                                  : [];
                              const selectedValues = rawValues.filter(
                                (v: string) => optionTriggers.includes(v)
                              );

                              if (selectedValues.length !== rawValues.length) {
                                field.onChange(selectedValues);
                              }

                              const toggleValue = (trigger: string) => {
                                const next = selectedValues.includes(trigger)
                                  ? selectedValues.filter(
                                      (v: string) => v !== trigger
                                    )
                                  : [...selectedValues, trigger];
                                field.onChange(next);
                              };

                              return (
                                <FormItem>
                                  <FormLabel>
                                    Bij welk antwoord moet deze vraag getoond
                                    worden?
                                  </FormLabel>

                                  {options.length === 0 ? (
                                    <p
                                      className="text-sm"
                                      style={{
                                        padding: '11px',
                                        borderLeft: '4px solid red',
                                        backgroundColor: '#ffdbd7',
                                        borderTopRightRadius: '5px',
                                        borderBottomRightRadius: '5px',
                                        marginTop: '12px',
                                      }}>
                                      De geselecteerde vraag heeft nog geen
                                      antwoordopties. Voeg deze eerst toe om
                                      deze vraag te kunnen tonen op basis van
                                      een ander antwoord.
                                    </p>
                                  ) : (
                                    <div className="flex flex-col gap-2 mt-2">
                                      {options.map((o: any) => (
                                        <label
                                          key={o.trigger}
                                          className="flex items-center gap-2 cursor-pointer">
                                          <Checkbox
                                            checked={selectedValues.includes(
                                              o.trigger
                                            )}
                                            onCheckedChange={() =>
                                              toggleValue(o.trigger)
                                            }
                                          />
                                          <span className="text-sm">
                                            {o.titles?.[0]?.key || o.trigger}
                                          </span>
                                        </label>
                                      ))}
                                    </div>
                                  )}

                                  <FormMessage />
                                </FormItem>
                              );
                            }}
                          />
                        )}
                      </>
                    )}

                    {form.watch('type') === 'resourceLink' && (
                      <>
                        <FormField
                          control={form.control}
                          name="linkSource"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Bron</FormLabel>
                              <FormDescription>
                                Waaruit kan de indiener kiezen? Nadat het
                                formulier is verstuurd, wordt de andere kant om
                                bevestiging gevraagd.
                              </FormDescription>
                              <Select
                                onValueChange={field.onChange}
                                value={field.value || 'openstad'}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="openstad">
                                    Inzendingen in dit project
                                  </SelectItem>
                                  {capabilities.sources.map((source) => (
                                    <SelectItem
                                      key={source.key}
                                      value={source.key}>
                                      {source.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        {form.watch('linkSource') !== 'openstad' ? null : (
                          <div>
                            <FormLabel>Alleen inzendingen met tag</FormLabel>
                            <p className="text-sm text-muted-foreground">
                              Laat leeg om in alle inzendingen te zoeken.
                              Bijvoorbeeld: alleen stadmakers.
                            </p>
                            <CheckboxList
                              form={form}
                              fieldName="linkTags"
                              fieldLabel="Alleen inzendingen met tag"
                              label={(tag: any) => tag.name}
                              keyForGrouping="type"
                              keyPerItem={(tag: any) => `${tag.id}`}
                              items={allTags || []}
                              selectedPredicate={(tag: any) =>
                                fromCsvIds(form.getValues('linkTags')).includes(
                                  `${tag.id}`
                                )
                              }
                              onValueChange={(tag: any, checked: boolean) =>
                                form.setValue(
                                  'linkTags',
                                  toggleCsvId(
                                    form.getValues('linkTags'),
                                    tag.id,
                                    checked
                                  )
                                )
                              }
                            />
                          </div>
                        )}
                        <FormField
                          control={form.control}
                          name="placeholder"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Placeholder zoekveld</FormLabel>
                              <FormControl>
                                <Input placeholder="Zoeken..." {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </>
                    )}

                    {form.watch('type') === 'timeline' && (
                      <div
                        style={{
                          padding: '11px',
                          borderLeft: '4px solid #3b82f6',
                          backgroundColor: '#eff6ff',
                          borderTopRightRadius: '5px',
                          borderBottomRightRadius: '5px',
                          fontSize: '14px',
                        }}>
                        <strong>
                          Tijdlijn-items worden beheerd door de indiener.
                        </strong>
                        <br />
                        De indiener kan bij het invullen van het formulier zelf
                        tijdlijn-items toevoegen, bewerken en verwijderen.
                        <br />
                        De ingevulde tijdlijn toon je door de schakelaar
                        &apos;Tijdlijn weergeven&apos; aan te zetten in de
                        widget van de inzending-detailpagina.
                        <br />
                        De einddatum van elk item wordt automatisch afgeleid uit
                        de startdatum van het volgende item; het laatste item
                        houdt zijn eigen, eventueel lege einddatum.
                      </div>
                    )}

                    {form.watch('type') === 'modbreak' && (
                      <div
                        style={{
                          padding: '11px',
                          borderLeft: '4px solid #3b82f6',
                          backgroundColor: '#eff6ff',
                          borderTopRightRadius: '5px',
                          borderBottomRightRadius: '5px',
                          fontSize: '14px',
                        }}>
                        <strong>
                          Officiële reacties worden beheerd door beheerders
                          (editor of moderator).
                        </strong>
                        <br />
                        Alleen beheerders (editor of moderator) kunnen bij het
                        bewerken van een inzending officiële reacties toevoegen,
                        bewerken en verwijderen. Andere gebruikers zien dit veld
                        niet.
                      </div>
                    )}

                    {hasOptions() && (
                      <FormItem>
                        <Button
                          className="w-fit mt-4 bg-secondary text-black hover:text-white"
                          type="button"
                          onClick={() => setSettingOptions(!settingOptions)}>
                          {form.watch('type') === 'matrix'
                            ? `Matrix antwoordopties aanpassen`
                            : `Antwoordopties (${options.length}) aanpassen`}
                        </Button>
                        <FormMessage />
                      </FormItem>
                    )}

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
                      name="fieldType"
                      render={({ field }) => (
                        <FormItem>
                          <Input type="hidden" {...field} />
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex gap-2">
                    {selectedItem && (
                      <Button
                        className="w-fit mt-4 bg-secondary text-black hover:text-white"
                        type="button"
                        onClick={() => {
                          resetForm();
                        }}>
                        Annuleer
                      </Button>
                    )}
                    {!selectedItem && (
                      <Button
                        className="w-fit mt-4"
                        type="submit"
                        disabled={
                          (form.watch('type') === 'tags' &&
                            allTags.length === 0) ||
                          !isModbreakTypeUnique ||
                          ((!form.watch('fieldKey') || !isFieldKeyUnique) &&
                            !['none', 'pagination'].includes(
                              form.watch('type') || ''
                            ))
                        }>
                        Voeg item toe aan lijst
                      </Button>
                    )}
                  </div>
                  {!isModbreakTypeUnique && (
                    <FormMessage>
                      Er kan maar één veld voor officiële reacties per formulier
                      zijn
                    </FormMessage>
                  )}
                  {(!form.watch('fieldKey') || !isFieldKeyUnique) &&
                    !['none', 'pagination'].includes(
                      form.watch('type') || ''
                    ) && (
                      <FormMessage>
                        {!form.watch('fieldKey')
                          ? 'Key is verplicht'
                          : 'Key moet uniek zijn'}
                      </FormMessage>
                    )}
                </div>
              </div>
            )}
          </div>
        </form>
      </Form>
    </div>
  );
}
