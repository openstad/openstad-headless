import ImageGalleryStyle from '@/components/image-gallery-style';
import { ImageUploader } from '@/components/image-uploader';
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Heading } from '@/components/ui/typography';
import { useDraftItems } from '@/hooks/useDraftItems';
import { useOpenItemDraft } from '@/hooks/useOpenItemDraft';
import { usePanelSwitchFocus } from '@/hooks/usePanelSwitchFocus';
import { YesNoSelect } from '@/lib/form-widget-helpers';
import { EditFieldProps } from '@/lib/form-widget-helpers/EditFieldProps';
import { isOnRandomizedPage } from '@/lib/is-on-randomized-page';
import {
  applySelectedMatrixEdit,
  applySelectedOptionEdit,
  fieldKeyError,
  keepPendingMatrixEntries,
  mergeSelectedItem,
} from '@/lib/open-item-merge';
import { generateId, withId } from '@/lib/widget-item-helpers';
import { zodResolver } from '@hookform/resolvers/zod';
import { EnqueteWidgetProps } from '@openstad-headless/enquete/src/enquete';
import { getScaleStepCount } from '@openstad-headless/enquete/src/scale-steps';
import {
  Item,
  Matrix,
  MatrixOption,
  Option,
} from '@openstad-headless/enquete/src/types/enquete-props';
import { sanitizeHtml } from '@openstad-headless/lib/sanitize';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { Fragment, useEffect, useState } from 'react';
import { Path, useFieldArray, useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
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

const formSchema = z.object({
  trigger: z.string(),
  title: z.string().optional(),
  key: z.string(),
  description: z.string().optional(),
  questionType: z.string().optional(),
  feedbackMode: z.string().optional(),
  feedbackText: z.string().optional(),
  feedbackCorrect: z.string().optional(),
  feedbackIncorrect: z.string().optional(),
  scaleFeedback: z.array(z.string()).optional(),
  instantFeedback: z.boolean().optional(),
  fieldKey: z.string(),
  minCharacters: z.string().optional(),
  maxCharacters: z.string().optional(),
  nextPageText: z.string().optional(),
  prevPageText: z.string().optional(),
  stepName: z.string().optional(),
  variant: z.string().optional(),
  key_b: z.string().optional(),
  description_b: z.string().optional(),
  image_b: z.string().optional(),
  options: z
    .array(
      z.object({
        trigger: z.string(),
        titles: z.array(
          z.object({
            text: z.string().optional(),
            key: z.string(),
            infoField: z.string().optional(),
            infofieldExplanation: z.boolean().optional(),
            explanationRequired: z.boolean().optional(),
            description: z.string().optional(),
            image: z.string().optional(),
            isOtherOption: z.boolean().optional(),
            defaultValue: z.boolean().optional(),
            hideLabel: z.boolean().optional(),
            isCorrect: z.boolean().optional(),
            feedbackText: z.string().optional(),
            key_b: z.string().optional(),
            description_b: z.string().optional(),
            image_b: z.string().optional(),
          })
        ),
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
  randomizeItems: z.boolean().optional(),
  randomizeQuestions: z.boolean().optional(),
  excludeFromRandomize: z.boolean().optional(),
  image: z.string().optional(),
  imageUpload: z.string().optional(),
  fieldRequired: z.boolean().optional(),
  enableAddressSearch: z.boolean().optional(),
  createImageSlider: z.boolean().optional(),
  imageClickable: z.boolean().optional(),
  maxChoices: z.string().optional(),
  maxChoicesMessage: z.string().optional(),
  minChoices: z.string().optional(),
  minChoicesMessage: z.string().optional(),
  showSmileys: z.boolean().optional(),
  scaleDisplay: z.enum(['numbers', 'smileys', 'custom']).optional(),
  scaleSteps: z
    .array(
      z.object({
        label: z.string().optional(),
        imageUrl: z.string().optional(),
        imageAlt: z.string().optional(),
      })
    )
    .optional()
    .default([]),
  placeholder: z.string().optional(),
  defaultValue: z.string().optional(),
  imageOptionUpload: z.string().optional(),
  matrixMultiple: z.boolean().optional(),
  routingInitiallyHide: z.boolean().optional(),
  routingSelectedQuestion: z.string().optional(),
  routingSelectedAnswer: z.union([z.string(), z.array(z.string())]).optional(),
  infoBlockStyle: z.string().optional(),
  infoBlockShareButton: z.boolean().optional(),
  infoBlockExtraButton: z.string().optional(),
  infoBlockExtraButtonTitle: z.string().optional(),
  headingLevel: z.coerce.number().optional(),
  infoField: z.string().optional(),
  infofieldExplanation: z.boolean().optional(),
  videoUrl: z.string().optional(),
  videoSubtitle: z.boolean().optional(),
  videoLang: z.string().optional(),
  videoLoop: z.boolean().optional(),
  beforeImage: z.string().optional(),
  beforeImageAlt: z.string().optional(),
  beforeLabel: z.string().optional(),
  afterImage: z.string().optional(),
  afterImageAlt: z.string().optional(),
  afterLabel: z.string().optional(),
  numberingStyle: z.string().optional(),
  images: z
    .array(
      z.object({
        url: z.string(),
        name: z.string().optional(),
        imageDescription: z.string().optional(),
        imageAlt: z.string().optional(),
      })
    )
    .optional()
    .default([]),

  // Keeping these for backwards compatibility
  image1Upload: z.string().optional(),
  image1: z.string().optional(),
  text1: z.string().optional(),
  key1: z.string().optional(),
  image2: z.string().optional(),
  image2Upload: z.string().optional(),
  text2: z.string().optional(),
  key2: z.string().optional(),
  imageAlt: z.string().optional(),
  imageDescription: z.string().optional(),
});

type ImageArray = {
  url: string;
  name?: string;
  imageAlt?: string;
  imageDescription?: string;
};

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

const incompleteScaleStepsMessage =
  'De stappen zijn niet compleet: elke stap heeft een tekst of een afbeelding nodig, en bij een afbeelding is een alternatieve tekst verplicht.';

const incompleteBeforeAfterMessage =
  'Voeg bij een voor/na-vergelijking twee afbeeldingen toe, elk met een alternatieve tekst.';

export default function WidgetEnqueteItems(
  props: EnqueteWidgetProps & EditFieldProps<EnqueteWidgetProps>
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
  const [settingScaleSteps, setSettingScaleSteps] = useState<boolean>(false);
  const [file, setFile] = useState<File>();
  const [isFieldKeyUnique, setIsFieldKeyUnique] = useState(true);
  const [imageIndexOpen, setImageIndexOpen] = useState<number | null>(null);

  const [matrixOptions, setMatrixOptions] = useState<Matrix>(matrixDefault);
  const [matrixOption, setMatrixOption] = useState<
    (MatrixOption & { type: 'rows' | 'columns' }) | null
  >(null);

  const router = useRouter();
  const { project } = router.query;

  type OpenItemState = {
    options: Option[];
    matrixOptions: Matrix;
    selectedOption: Option | null;
    matrixOption: (MatrixOption & { type: 'rows' | 'columns' }) | null;
  };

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
        values.options
      ),
      matrix: applySelectedMatrixEdit(
        state.matrixOptions,
        state.matrixOption,
        values.matrix
      ),
    } as Partial<Item>);
  }

  // adds item to items array if no item is selected, otherwise updates the selected item
  function hasInvalidScaleSteps(values: FormData, notify = true): boolean {
    if (values.questionType !== 'scale' || values.scaleDisplay !== 'custom') {
      return false;
    }

    form.clearErrors('scaleSteps');
    const steps = values.scaleSteps || [];
    let hasScaleStepError = false;

    if (steps.length < 2) {
      form.setError('scaleSteps', {
        type: 'custom',
        message: 'Voeg minimaal twee stappen toe.',
      });
      hasScaleStepError = true;
    }

    steps.forEach((step, index) => {
      if (!step.label && !step.imageUrl) {
        form.setError(`scaleSteps.${index}.label` as Path<FormData>, {
          type: 'custom',
          message: 'Vul een tekst in of upload een afbeelding.',
        });
        hasScaleStepError = true;
      }
      if (step.imageUrl && !step.imageAlt) {
        form.setError(`scaleSteps.${index}.imageAlt` as Path<FormData>, {
          type: 'custom',
          message: 'Vul een alternatieve tekst in voor de afbeelding.',
        });
        hasScaleStepError = true;
      }
    });

    if (hasScaleStepError && notify) {
      toast.error(incompleteScaleStepsMessage);
    }

    return hasScaleStepError;
  }

  function hasInvalidBeforeAfter(values: FormData, notify = true): boolean {
    if (values.questionType !== 'beforeAfter') return false;

    const required: Array<[Path<FormData>, string | undefined, string]> = [
      ['beforeImage', values.beforeImage, 'Upload een afbeelding.'],
      [
        'beforeImageAlt',
        values.beforeImageAlt,
        'Vul een alternatieve tekst in.',
      ],
      ['afterImage', values.afterImage, 'Upload een afbeelding.'],
      ['afterImageAlt', values.afterImageAlt, 'Vul een alternatieve tekst in.'],
    ];

    let invalid = false;
    required.forEach(([name, value, message]) => {
      if (value && value.trim()) {
        form.clearErrors(name);
        return;
      }
      form.setError(name, { type: 'custom', message });
      invalid = true;
    });

    if (invalid && notify) {
      toast.error(incompleteBeforeAfterMessage);
    }

    return invalid;
  }

  async function onSubmit(values: FormData) {
    if (hasInvalidScaleSteps(values) || hasInvalidBeforeAfter(values)) {
      return;
    }

    if (values?.options) {
      values.options = options;
    }

    if (selectedItem?.id) {
      const selectedId = selectedItem.id;
      commitItems((currentItems) =>
        mergeOpenItem(currentItems, selectedId, values, {
          options,
          matrixOptions,
          selectedOption: null,
          matrixOption: null,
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
            key: values.key,
            description: values.description,
            questionType: values.questionType,
            fieldKey: values.fieldKey,
            feedbackMode: values.feedbackMode || 'none',
            feedbackText: values.feedbackText || '',
            feedbackCorrect: values.feedbackCorrect || '',
            feedbackIncorrect: values.feedbackIncorrect || '',
            scaleFeedback: values.scaleFeedback || [],
            instantFeedback: values.instantFeedback || false,
            minCharacters: values.minCharacters,
            maxCharacters: values.maxCharacters,
            nextPageText: values.nextPageText || '',
            prevPageText: values.prevPageText || '',
            stepName: values.stepName || '',
            variant: values.variant || 'text input',
            options: values.options || [],
            multiple: values.multiple || false,
            maxUploadSizeMB: values.maxUploadSizeMB || 25,
            imageCropEnabled: values.imageCropEnabled || false,
            imageCropRequired: values.imageCropRequired || false,
            imageCropRatioWidth: values.imageCropRatioWidth,
            imageCropRatioHeight: values.imageCropRatioHeight,
            randomizeItems: values.randomizeItems || false,
            randomizeQuestions: values.randomizeQuestions || false,
            excludeFromRandomize: values.excludeFromRandomize || false,
            image_b: values.image_b || '',
            description_b: values.description_b || '',
            key_b: values.key_b || '',
            fieldRequired: values.fieldRequired || false,
            enableAddressSearch: values.enableAddressSearch || false,
            createImageSlider: values.createImageSlider || false,
            imageClickable: values.imageClickable || false,
            maxChoices: values.maxChoices || '',
            maxChoicesMessage: values.maxChoicesMessage || '',
            minChoices: values.minChoices || '',
            minChoicesMessage: values.minChoicesMessage || '',
            showSmileys: values.scaleDisplay
              ? values.scaleDisplay === 'smileys'
              : values.showSmileys || false,
            scaleDisplay: values.scaleDisplay || undefined,
            scaleSteps: values.scaleSteps || [],
            defaultValue: values.defaultValue || '',
            placeholder: values.placeholder || '',
            matrix: values.matrix || matrixDefault,
            matrixMultiple: values.matrixMultiple || false,
            routingInitiallyHide: values.routingInitiallyHide || false,
            routingSelectedQuestion: values.routingSelectedQuestion || '',
            routingSelectedAnswer: values.routingSelectedAnswer || '',
            infoField: values.infoField || '',
            infofieldExplanation: values.infofieldExplanation || false,
            infoBlockStyle: values.infoBlockStyle || 'default',
            infoBlockShareButton: values.infoBlockShareButton || false,
            infoBlockExtraButton: values.infoBlockExtraButton || '',
            infoBlockExtraButtonTitle: values.infoBlockExtraButtonTitle || '',
            videoUrl: values.videoUrl || '',
            videoSubtitle: values.videoSubtitle || false,
            videoLang: values.videoLang || '',
            numberingStyle: values.numberingStyle || 'none',
            videoLoop: values.videoLoop !== false,
            beforeImage: values.beforeImage || '',
            beforeImageAlt: values.beforeImageAlt || '',
            beforeLabel: values.beforeLabel || '',
            afterImage: values.afterImage || '',
            afterImageAlt: values.afterImageAlt || '',
            afterLabel: values.afterLabel || '',
            images: values?.images || [],
            // Keeping these for backwards compatibility
            image1: values.image1 || '',
            text1: values.text1 || '',
            key1: values.key1 || '',
            image2: values.image2 || '',
            text2: values.text2 || '',
            key2: values.key2 || '',
            imageDescription: values.imageDescription || '',
            imageAlt: values.imageAlt || '',
            image: values.image || '',
            headingLevel: values.headingLevel || 3,
          },
        ];
      });
    }

    form.reset(defaults);
    setOptions([]);
    setMatrixOptions(matrixDefault);
    setSettingScaleSteps(false);
  }

  // adds link to options array if no option is selected, otherwise updates the selected option
  function handleAddOption(values: FormData) {
    if (selectedOption) {
      setOptions((currentOptions) =>
        applySelectedOptionEdit(currentOptions, selectedOption, values.options)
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
      };
      setOptions((currentOptions) => [...currentOptions, newOption]);
    }
  }

  function handleAddMatrixOption(
    values: FormData,
    updatedMatrixOption: 'rows' | 'columns'
  ) {
    if (matrixOption?.type === updatedMatrixOption) {
      setMatrixOptions((currentMatrix) =>
        applySelectedMatrixEdit(
          currentMatrix,
          { ...matrixOption, type: updatedMatrixOption },
          values.matrix
        )
      );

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
    key: '',
    description: '',
    question: '',
    questionSubtitle: '',
    questionType: '',
    feedbackMode: 'none',
    feedbackText: '',
    feedbackCorrect: '',
    feedbackIncorrect: '',
    scaleFeedback: [],
    instantFeedback: false,
    fieldKey: '',
    minCharacters: '',
    maxCharacters: '',
    nextPageText: 'Volgende',
    prevPageText: 'Vorige',
    stepName: '',
    variant: 'text input',
    options: [],
    multiple: false,
    maxUploadSizeMB: 25,
    imageCropEnabled: false,
    imageCropRequired: false,
    imageCropRatioWidth: undefined,
    imageCropRatioHeight: undefined,
    randomizeItems: false,
    randomizeQuestions: false,
    excludeFromRandomize: false,
    infoBlockStyle: 'default',
    infoBlockShareButton: false,
    infoBlockExtraButton: '',
    infoBlockExtraButtonTitle: '',
    headingLevel: 3,
    fieldRequired: false,
    enableAddressSearch: false,
    createImageSlider: false,
    imageClickable: false,
    maxChoices: '',
    maxChoicesMessage: '',
    minChoices: '',
    minChoicesMessage: '',
    showSmileys: false,
    scaleDisplay: undefined,
    scaleSteps: [],
    defaultValue: '',
    placeholder: '',
    matrix: matrixDefault,
    matrixMultiple: false,
    routingInitiallyHide: false,
    numberingStyle: 'none',
    routingSelectedQuestion: '',
    routingSelectedAnswer: '',
    infoField: '',
    videoUrl: '',
    videoSubtitle: false,
    videoLang: '',
    videoLoop: true,
    beforeImage: '',
    beforeImageAlt: '',
    beforeLabel: '',
    afterImage: '',
    afterImageAlt: '',
    afterLabel: '',
    images: [],

    // Keeping these for backwards compatibility
    image1: '',
    text1: '',
    key1: '',
    image2: '',
    text2: '',
    key2: '',
    image: '',
    imageAlt: '',
    imageDescription: '',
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
      if (hasInvalidScaleSteps(values, false)) {
        return incompleteScaleStepsMessage;
      }
      if (hasInvalidBeforeAfter(values, false)) {
        return incompleteBeforeAfterMessage;
      }
      return ['none', 'pagination', 'swipe', 'beforeAfter'].includes(
        values.questionType || ''
      )
        ? undefined
        : fieldKeyError(currentItems, selectedId, values.fieldKey);
    },
    label: 'Items',
  });

  function buildFormValues(item: Item) {
    let images = item.images || [];
    if ((!images || images.length === 0) && item.image) {
      images = [
        {
          url: item.image,
          imageAlt: item.imageAlt || '',
          imageDescription: item.imageDescription || '',
        },
      ];
    }

    return {
      trigger: item.trigger,
      title: item.title || '',
      fieldKey: item.fieldKey || '',
      description: item.description || '',
      questionType: item.questionType || '',
      headingLevel: item.headingLevel || 3,
      feedbackMode:
        item.feedbackMode === 'correctIncorrect'
          ? 'none'
          : item.feedbackMode || 'none',
      feedbackText: item.feedbackText || '',
      feedbackCorrect: item.feedbackCorrect || '',
      feedbackIncorrect: item.feedbackIncorrect || '',
      scaleFeedback: item.scaleFeedback || [],
      instantFeedback: item.instantFeedback || false,
      minCharacters: item.minCharacters || '',
      maxCharacters: item.maxCharacters || '',
      nextPageText: item.nextPageText || '',
      prevPageText: item.prevPageText || '',
      stepName: item.stepName || '',
      variant: item.variant || '',
      options: item.options || [],
      multiple: item.multiple || false,
      maxUploadSizeMB: item.maxUploadSizeMB || 25,
      imageCropEnabled: item.imageCropEnabled || false,
      imageCropRequired: item.imageCropRequired || false,
      imageCropRatioWidth: item.imageCropRatioWidth,
      imageCropRatioHeight: item.imageCropRatioHeight,
      randomizeItems: item.randomizeItems || false,
      randomizeQuestions: item.randomizeQuestions || false,
      excludeFromRandomize: item.excludeFromRandomize || false,
      infoBlockStyle: item.infoBlockStyle || 'default',
      infoBlockShareButton: item.infoBlockShareButton || false,
      infoBlockExtraButton: item.infoBlockExtraButton || '',
      infoBlockExtraButtonTitle: item.infoBlockExtraButtonTitle || '',
      fieldRequired: item.fieldRequired || false,
      enableAddressSearch: item.enableAddressSearch || false,
      createImageSlider: item.createImageSlider || false,
      imageClickable: item.imageClickable || false,
      maxChoices: item.maxChoices || '',
      maxChoicesMessage: item.maxChoicesMessage || '',
      minChoices: item.minChoices || '',
      minChoicesMessage: item.minChoicesMessage || '',
      showSmileys: item.showSmileys || false,
      scaleDisplay:
        item.scaleDisplay || (item.showSmileys ? 'smileys' : 'numbers'),
      scaleSteps: item.scaleSteps || [],
      defaultValue: item.defaultValue || '',
      placeholder: item.placeholder || '',
      matrix: item.matrix || matrixDefault,
      matrixMultiple: item.matrixMultiple || false,
      routingInitiallyHide: item.routingInitiallyHide || false,
      numberingStyle: item.numberingStyle || 'none',
      routingSelectedQuestion: item.routingSelectedQuestion || '',
      routingSelectedAnswer: item.routingSelectedAnswer || '',
      infoField: item.infoField || '',
      infofieldExplanation: item.infofieldExplanation || false,
      videoUrl: item.videoUrl || '',
      videoSubtitle: item.videoSubtitle || false,
      videoLang: item.videoLang || '',
      videoLoop: item.videoLoop !== false,
      beforeImage: item.beforeImage || '',
      beforeImageAlt: item.beforeImageAlt || '',
      beforeLabel: item.beforeLabel || '',
      afterImage: item.afterImage || '',
      afterImageAlt: item.afterImageAlt || '',
      afterLabel: item.afterLabel || '',
      images,

      // Keeping these for backwards compatibility
      image1: item.image1 || '',
      text1: item.text1 || '',
      key1: item.key1 || '',
      image2: item.image2 || '',
      text2: item.text2 || '',
      key2: item.key2 || '',
      image: '',
      imageAlt: '',
      imageDescription: '',
    };
  }

  // Sets form to selected item values when item is selected
  // Item selection is handled directly in the click handler (no useEffect needed)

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
    switch (form.watch('questionType')) {
      case 'multiplechoice':
      case 'dropdown':
      case 'swipe':
      case 'dilemma':
      case 'multiple':
      case 'images':
      case 'matrix':
      case 'sort':
        return true;
      default:
        return false;
    }
  };

  const hasList = () => {
    switch (form.watch('questionType')) {
      case 'multiplechoice':
      case 'dropdown':
      case 'multiple':
      case 'swipe':
      case 'dilemma':
      case 'images':
      case 'sort':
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
    setSettingScaleSteps(false);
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
        form.getValues('options')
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
      form.getValues('options')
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
    const key = form.watch('fieldKey');

    if (key) {
      const isUnique = items.every(
        (item) =>
          (selectedItem && item.id === selectedItem.id) || item.fieldKey !== key
      );

      setIsFieldKeyUnique(isUnique);
    }
  }, [form.watch('fieldKey'), selectedItem]);

  const { fields: imageFields, remove: removeImage } = useFieldArray({
    control: form.control,
    name: 'images',
  });

  function swapArrayElements(arr: any[], indexA: number, indexB: number) {
    const newArr = [...arr];
    const temp = newArr[indexA];
    newArr[indexA] = newArr[indexB];
    newArr[indexB] = temp;
    return newArr;
  }

  const moveUpImage = (index: number) => {
    const images = form.getValues('images');
    if (index <= 0) return;
    const reordered = swapArrayElements(images, index, index - 1);
    form.setValue('images', reordered);
  };

  const moveDownImage = (index: number) => {
    const images = form.getValues('images');
    if (index >= images.length - 1) return;
    const reordered = swapArrayElements(images, index, index + 1);
    form.setValue('images', reordered);
  };

  const {
    fields: scaleStepFields,
    append: appendScaleStep,
    remove: removeScaleStep,
  } = useFieldArray({
    control: form.control,
    name: 'scaleSteps',
  });

  const moveScaleStep = (index: number, direction: -1 | 1) => {
    const steps = form.getValues('scaleSteps') || [];
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    form.setValue('scaleSteps', swapArrayElements(steps, index, target));
  };

  const watchedScaleDisplay =
    form.watch('scaleDisplay') ||
    (form.watch('showSmileys') ? 'smileys' : 'numbers');
  const watchedScaleStepCount = getScaleStepCount({
    scaleDisplay: watchedScaleDisplay,
    scaleSteps: form.watch('scaleSteps'),
  });

  return (
    <div>
      <ImageGalleryStyle />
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
                    ? [...items]
                        .sort(
                          (a, b) => parseInt(a.trigger) - parseInt(b.trigger)
                        )
                        .map((item, index) => (
                          <div
                            key={index}
                            className={`flex cursor-pointer justify-between border border-secondary 
                            ${
                              item.questionType === 'pagination' &&
                              item.id !== selectedItem?.id
                                ? 'bg-[#f8f8f8]'
                                : ''
                            }
                            ${item.id === selectedItem?.id && 'bg-secondary'}`}>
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
                                form.reset(buildFormValues(item));
                                setSelectedItemId(item.id ?? null);
                                setOptions((item.options || []).map(withId));
                                setMatrixOptions({
                                  ...(item.matrix || matrixDefault),
                                  rows: (
                                    (item.matrix || matrixDefault).rows || []
                                  ).map(withId),
                                  columns: (
                                    (item.matrix || matrixDefault).columns || []
                                  ).map(withId),
                                });
                                setSettingOptions(false);
                                setSettingScaleSteps(false);
                                setOption(null);
                              }}
                              dangerouslySetInnerHTML={{
                                __html: sanitizeHtml(
                                  `${
                                    item.title ||
                                    (item?.questionType === 'pagination'
                                      ? '--- Nieuwe pagina ---'
                                      : item?.questionType === 'swipe'
                                        ? 'Swipe'
                                        : 'Geen titel')
                                  }`
                                ),
                              }}></span>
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

            {settingScaleSteps ? (
              <div className="p-6 bg-white rounded-md col-span-2">
                <div className="flex flex-col gap-y-2">
                  <Heading size="xl">Stappen</Heading>
                  <FormDescription>
                    Elke stap heeft een tekst en/of een afbeelding. Bij een
                    afbeelding is een alternatieve tekst verplicht.
                  </FormDescription>
                  <Separator className="mt-2" />
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {scaleStepFields.map((stepField, index) => (
                      <div
                        key={stepField.id}
                        className="border border-secondary rounded-lg p-4 bg-white shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2 font-medium">
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-secondary text-xs font-semibold">
                              {index + 1}
                            </span>
                            Stap {index + 1}
                          </span>
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={index === 0}
                              onClick={() => moveScaleStep(index, -1)}>
                              <ArrowUp className="w-4 h-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={index === scaleStepFields.length - 1}
                              onClick={() => moveScaleStep(index, 1)}>
                              <ArrowDown className="w-4 h-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removeScaleStep(index)}>
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <FormField
                          control={form.control}
                          name={`scaleSteps.${index}.label`}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Tekst</FormLabel>
                              <Input {...field} value={field.value || ''} />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        {form.watch(`scaleSteps.${index}.imageUrl`) ? (
                          <>
                            <div className="flex items-center gap-4">
                              <img
                                src={form.watch(`scaleSteps.${index}.imageUrl`)}
                                alt=""
                                className="w-16 h-16 object-contain rounded-md border border-secondary bg-gray-50 p-1"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => {
                                  form.setValue(
                                    `scaleSteps.${index}.imageUrl`,
                                    ''
                                  );
                                  form.setValue(
                                    `scaleSteps.${index}.imageAlt`,
                                    ''
                                  );
                                }}>
                                Afbeelding verwijderen
                              </Button>
                            </div>
                            <FormField
                              control={form.control}
                              name={`scaleSteps.${index}.imageAlt`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Alternatieve tekst</FormLabel>
                                  <FormDescription>
                                    Beschrijving van de afbeelding voor
                                    schermlezers.
                                  </FormDescription>
                                  <Input {...field} value={field.value || ''} />
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </>
                        ) : (
                          <ImageUploader
                            form={form}
                            project={project as string}
                            fieldName={`scaleSteps.${index}.imageUrl`}
                            imageLabel="Afbeelding"
                            allowedTypes={['image/' + '*']}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 mt-2">
                    <Button
                      type="button"
                      onClick={() =>
                        appendScaleStep({
                          label: '',
                          imageUrl: '',
                          imageAlt: '',
                        })
                      }>
                      Stap toevoegen
                    </Button>
                    <Button
                      className="w-fit bg-secondary text-black hover:text-white"
                      type="button"
                      onClick={() => setSettingScaleSteps(false)}>
                      Terug naar de vraag
                    </Button>
                  </div>
                </div>
              </div>
            ) : settingOptions ? (
              <div
                ref={panelRef}
                tabIndex={-1}
                role="group"
                aria-label="Antwoordopties"
                className="p-6 bg-white rounded-md col-span-2 grid grid-cols-1 lg:grid-cols-2 gap-x-6">
                {form.watch('questionType') === 'matrix' ? (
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
                              ? [...matrixOptions?.[matrixItem.type]]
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
                          return form.watch('questionType') !== 'images' &&
                            form.watch('questionType') !== 'swipe' &&
                            form.watch('questionType') !== 'dilemma' ? (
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

                              {form.watch('questionType') !== 'sort' && (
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
                              )}

                              {form.watch('questionType') === 'multiple' && (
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

                              {props.isQuiz &&
                                form.watch('feedbackMode') === 'perAnswer' && (
                                  <FormField
                                    control={form.control}
                                    name={`options.${activeOption}.titles.0.feedbackText`}
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>
                                          Feedback bij dit antwoord
                                        </FormLabel>
                                        <Input {...field} />
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                )}

                              {props.isQuiz &&
                                ['multiplechoice', 'multiple'].includes(
                                  form.watch('questionType') || ''
                                ) && (
                                  <FormField
                                    control={form.control}
                                    name={
                                      `options.${activeOption}.titles.0.isCorrect` as any
                                    }
                                    render={({ field }) => (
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
                                          Is dit een goed antwoord?
                                        </FormLabel>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                )}
                            </Fragment>
                          ) : (
                            <Fragment key={activeOption}>
                              {form.watch('questionType') === 'dilemma' && (
                                <b>Dilemma A</b>
                              )}
                              <ImageUploader
                                form={form}
                                project={project as string}
                                fieldName="imageOptionUpload"
                                imageLabel="Afbeelding"
                                allowedTypes={['image/*']}
                                onImageUploaded={(imageResult) => {
                                  const image = imageResult
                                    ? imageResult.url
                                    : '';

                                  form.setValue(
                                    `options.${activeOption}.titles.0.image`,
                                    image
                                  );
                                  form.resetField('imageOptionUpload');
                                }}
                              />

                              {!!form.getValues(
                                `options.${activeOption}.titles.0.image`
                              ) && (
                                <div style={{ position: 'relative' }}>
                                  <img
                                    src={form.getValues(
                                      `options.${activeOption}.titles.0.image`
                                    )}
                                  />
                                </div>
                              )}

                              <FormField
                                control={form.control}
                                name={`options.${activeOption}.titles.0.key`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Titel</FormLabel>
                                    {form.watch('questionType') !== 'swipe' &&
                                      form.watch('questionType') !==
                                        'dilemma' && (
                                        <FormDescription>
                                          Dit veld wordt gebruikt voor de alt
                                          tekst van de afbeelding. Dit is nodig
                                          voor toegankelijkheid. De titel wordt
                                          ook gebruikt als bijschrift onder de
                                          afbeelding, behalve als je de optie
                                          selecteert om de titel te verbergen.
                                        </FormDescription>
                                      )}
                                    <Input {...field} />
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              {form.watch('questionType') === 'dilemma' && (
                                <>
                                  <FormField
                                    control={form.control}
                                    name={`options.${activeOption}.titles.0.description`}
                                    render={({ field }) => (
                                      <FormItem
                                        style={{
                                          marginTop: '10px',
                                        }}>
                                        <FormLabel>Beschrijving</FormLabel>
                                        <Textarea rows={6} {...field} />
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />

                                  <br />
                                  <hr />
                                  <br />

                                  <b>Dilemma B</b>
                                  <ImageUploader
                                    form={form}
                                    project={project as string}
                                    fieldName="imageOptionUpload"
                                    imageLabel="Afbeelding"
                                    allowedTypes={['image/*']}
                                    onImageUploaded={(imageResult) => {
                                      const image = imageResult
                                        ? imageResult.url
                                        : '';

                                      form.setValue(
                                        `options.${activeOption}.titles.0.image_b`,
                                        image
                                      );
                                      form.resetField('imageOptionUpload');
                                    }}
                                  />
                                  {!!form.getValues(
                                    `options.${activeOption}.titles.0.image_b`
                                  ) && (
                                    <div style={{ position: 'relative' }}>
                                      <img
                                        src={form.getValues(
                                          `options.${activeOption}.titles.0.image_b`
                                        )}
                                      />
                                    </div>
                                  )}
                                  <FormField
                                    control={form.control}
                                    name={`options.${activeOption}.titles.0.key_b`}
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>Titel</FormLabel>
                                        {form.watch('questionType') !==
                                          'swipe' &&
                                          form.watch('questionType') !==
                                            'dilemma' && (
                                            <FormDescription>
                                              Dit veld wordt gebruikt voor de
                                              alt tekst van de afbeelding. Dit
                                              is nodig voor toegankelijkheid. De
                                              titel wordt ook gebruikt als
                                              bijschrift onder de afbeelding,
                                              behalve als je de optie selecteert
                                              om de titel te verbergen.
                                            </FormDescription>
                                          )}
                                        <Input {...field} />
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                  <FormField
                                    control={form.control}
                                    name={`options.${activeOption}.titles.0.description_b`}
                                    render={({ field }) => (
                                      <FormItem
                                        style={{
                                          marginTop: '10px',
                                        }}>
                                        <FormLabel>Beschrijving</FormLabel>
                                        <Textarea rows={6} {...field} />
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />

                                  <br />
                                  <hr />
                                  <br />

                                  <FormField
                                    control={form.control}
                                    name={`options.${activeOption}.titles.0.infoField`}
                                    render={({ field }) => (
                                      <FormItem
                                        style={{
                                          marginTop: '10px',
                                        }}>
                                        <FormLabel>Extra info veld</FormLabel>
                                        <Textarea rows={6} {...field} />
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                  <FormField
                                    control={form.control}
                                    name={`options.${activeOption}.titles.0.infofieldExplanation`}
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
                                            Toelichting vragen
                                          </FormLabel>
                                          <FormMessage />
                                        </FormItem>
                                        <FormDescription>
                                          Als je deze optie selecteert, wordt er
                                          na deze vraag om een toelichting
                                          gevraagd.
                                        </FormDescription>
                                      </>
                                    )}
                                  />
                                </>
                              )}

                              {form.watch('questionType') !== 'swipe' &&
                                form.watch('questionType') !== 'dilemma' && (
                                  <FormField
                                    control={form.control}
                                    // @ts-ignore
                                    name={`options.${activeOption}.titles.0.hideLabel`}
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
                                            Titel verbergen?
                                          </FormLabel>
                                          <FormMessage />
                                        </FormItem>
                                        <FormDescription>
                                          Als je deze optie selecteert, wordt de
                                          titel van de afbeelding verborgen.
                                        </FormDescription>
                                      </>
                                    )}
                                  />
                                )}
                              {form.watch('questionType') === 'swipe' && (
                                <FormField
                                  control={form.control}
                                  name={`options.${activeOption}.titles.0.infoField`}
                                  render={({ field }) => (
                                    <FormItem
                                      style={{
                                        marginTop: '10px',
                                      }}>
                                      <FormLabel>Extra informatie</FormLabel>
                                      <FormDescription>
                                        Deze tekst wordt getoond in het
                                        informatiescherm dat verschijnt wanneer
                                        de gebruiker op de info-knop tikt.
                                      </FormDescription>
                                      <Textarea rows={6} {...field} />
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              )}

                              {form.watch('questionType') === 'swipe' && (
                                <FormField
                                  control={form.control}
                                  name={`options.${activeOption}.titles.0.explanationRequired`}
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
                                          Toelichting vragen
                                        </FormLabel>
                                        <FormMessage />
                                      </FormItem>
                                      <FormDescription>
                                        Als je deze optie selecteert, wordt er
                                        na deze vraag om een toelichting
                                        gevraagd.
                                      </FormDescription>
                                    </>
                                  )}
                                />
                              )}
                            </Fragment>
                          );
                        })()}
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
                        ? [...options]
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
                aria-label="Enquete items"
                className="p-6 bg-white rounded-md flex flex-col justify-between col-span-2">
                <div>
                  <Heading size="xl">Enquete items</Heading>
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
                    {form.watch('questionType') !== 'pagination' && (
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
                        {!['none', 'beforeAfter'].includes(
                          form.watch('questionType') || ''
                        ) && (
                          <FormField
                            control={form.control}
                            name="fieldKey"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>
                                  Key voor het opslaan
                                  <InfoDialog
                                    content={
                                      'Voor de volgende types zijn deze velden altijd veplicht: Titel, Samenvatting en Beschrijving'
                                    }
                                  />
                                </FormLabel>
                                <em className="text-xs">
                                  Deze moet uniek zijn bijvoorbeeld:
                                  ‘samenvatting’
                                </em>
                                <Input {...field} />
                                {(!field.value || !isFieldKeyUnique) && (
                                  <FormMessage>
                                    {!field.value
                                      ? 'Key is verplicht'
                                      : 'Key moet uniek zijn'}
                                  </FormMessage>
                                )}
                              </FormItem>
                            )}
                          />
                        )}
                        {form.watch('questionType') !== 'dilemma' &&
                          form.watch('questionType') !== 'swipe' &&
                          form.watch('questionType') !== 'video' && (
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
                          )}
                      </>
                    )}

                    {form.watch('questionType') === 'open' && (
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
                    <FormField
                      control={form.control}
                      name="questionType"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Type antwoorden</FormLabel>
                          <Select
                            value={field.value}
                            onValueChange={(value) => {
                              field.onChange(value);
                              form.setValue('feedbackMode', 'none');
                              form.setValue('defaultValue', '');
                            }}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Kies type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="none">
                                Informatie blok
                              </SelectItem>
                              <SelectItem value="images">
                                Antwoordopties met afbeeldingen
                              </SelectItem>
                              <SelectItem value="multiplechoice">
                                Enkele keuze
                              </SelectItem>
                              <SelectItem value="dropdown">
                                Enkele keuze (uitklapbaar)
                              </SelectItem>
                              <SelectItem value="open">Open vraag</SelectItem>
                              <SelectItem value="multiple">
                                Meerkeuze
                              </SelectItem>
                              <SelectItem value="map">Locatie</SelectItem>
                              <SelectItem value="scale">Schaal</SelectItem>
                              <SelectItem value="imageUpload">
                                Afbeelding upload
                              </SelectItem>
                              <SelectItem value="documentUpload">
                                Document upload
                              </SelectItem>
                              <SelectItem value="matrix">
                                Matrix vraag
                              </SelectItem>
                              <SelectItem value="pagination">
                                Voeg pagina toe
                              </SelectItem>
                              <SelectItem value="sort">Sorteren</SelectItem>
                              <SelectItem value="swipe">Swipe</SelectItem>
                              <SelectItem value="dilemma">Dilemma</SelectItem>
                              <SelectItem value="video">
                                Video toelichting
                              </SelectItem>
                              <SelectItem value="beforeAfter">
                                Voor/na-vergelijking
                              </SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    {form.watch('questionType') === 'map' && (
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
                    {form.watch('questionType') === 'open' && (
                      <>
                        <FormField
                          control={form.control}
                          name="variant"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Type open vraag</FormLabel>
                              <FormDescription>
                                Kies hier het type van jouw open vraag. Bij een
                                specifiek doel (zoals naam of telefoonnummer)
                                kan de browser het veld automatisch invullen.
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
                                  <SelectItem value="email">
                                    E-mail (validatie)
                                  </SelectItem>
                                  <SelectItem value="textarea">
                                    Tekstvak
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
                        <FormField
                          control={form.control}
                          name="minCharacters"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Minimaal aantal tekens</FormLabel>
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
                              <FormLabel>Maximaal aantal tekens</FormLabel>
                              <Input {...field} />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </>
                    )}

                    {form.watch('questionType') === 'pagination' && (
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
                        <FormField
                          control={form.control}
                          name="stepName"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Stapnaam (analytics)</FormLabel>
                              <FormDescription>
                                Stabiele naam van de pagina die hierna volgt,
                                gebruikt als form_step_name in de dataLayer.
                                Laat leeg voor de standaard &quot;Stap N&quot;.
                              </FormDescription>
                              <Input {...field} />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="randomizeQuestions"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Vragen op deze pagina in willekeurige volgorde
                                tonen
                              </FormLabel>
                              <FormDescription>
                                <em className="text-xs">
                                  Geldt voor de vragen na dit item, tot de
                                  volgende &quot;Nieuwe pagina&quot;. Vragen
                                  blijven altijd op hun eigen pagina. Tekst- en
                                  informatieblokken en video&apos;s blijven op
                                  hun plek staan. Let op: een vraag met routing
                                  kan voor zijn triggervraag terechtkomen.
                                </em>
                              </FormDescription>
                              {YesNoSelect(field, props)}
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </>
                    )}

                    {['none', 'beforeAfter'].includes(
                      form.watch('questionType') || ''
                    ) && (
                      <>
                        <FormField
                          control={form.control}
                          name="headingLevel"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Kopniveau van de titel</FormLabel>
                              <Select
                                value={String(field.value ?? 3)}
                                onValueChange={(e) =>
                                  field.onChange(Number(e))
                                }>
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
                                Kies zo dat de koppenhiërarchie op de pagina
                                klopt (geen niveaus overslaan).
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </>
                    )}

                    {['none', 'scale'].includes(
                      form.watch('questionType') || ''
                    ) && (
                      <>
                        <ImageUploader
                          form={form}
                          project={project as string}
                          fieldName="imageUpload"
                          imageLabel="Afbeeldingen uploaden boven de vraag"
                          description="Je kunt hier meerdere afbeeldingen tegelijk uploaden. Klik na het uploaden op een afbeelding om extra informatie toe te voegen, zoals een beschrijving of alternatieve tekst voor schermlezers."
                          allowedTypes={['image/*']}
                          allowMultiple={true}
                          onImageUploaded={(imageResult) => {
                            let defaultImageArr: ImageArray[] = [];

                            if (!!form.watch('image')) {
                              defaultImageArr = [
                                {
                                  url: form.getValues('image') || '',
                                  name: '',
                                  imageAlt: form.getValues('imageAlt') || '',
                                  imageDescription:
                                    form.getValues('imageDescription') || '',
                                },
                              ];

                              form.setValue('image', '');
                              form.setValue('imageAlt', '');
                              form.setValue('imageDescription', '');
                            }

                            let array = [
                              ...(form.getValues('images') || defaultImageArr),
                            ];
                            array.push(imageResult);
                            form.setValue('images', array);
                            form.resetField('imageUpload');
                            form.trigger('images');
                          }}
                        />

                        <div className="space-y-2 col-span-full md:col-span-1 flex flex-col">
                          {imageFields.length > 0 && (
                            <div className="grid">
                              <section className="grid col-span-full grid-cols-3 gap-y-8 gap-x-8 mb-4">
                                {imageFields.map(({ id, url }, index) => {
                                  return (
                                    <div
                                      key={id}
                                      className={`relative grid ${
                                        index === imageIndexOpen
                                          ? 'col-span-full'
                                          : 'tile'
                                      } gap-x-4 items-center image-gallery`}
                                      style={{
                                        gridTemplateColumns:
                                          index === imageIndexOpen
                                            ? '1fr 2fr 40px'
                                            : '1fr',
                                      }}>
                                      <div className="image-container">
                                        <img
                                          src={url}
                                          alt={url}
                                          onClick={() => {
                                            if (index === imageIndexOpen) {
                                              setImageIndexOpen(-1);
                                            } else {
                                              setImageIndexOpen(index);
                                            }
                                          }}
                                        />
                                      </div>
                                      <Button
                                        type="button"
                                        aria-label="Afbeelding verwijderen"
                                        color="red"
                                        onClick={() => {
                                          removeImage(index);
                                        }}
                                        className="absolute left-0 top-0">
                                        <X size={24} aria-hidden="true" />
                                      </Button>

                                      <div
                                        className="grid gap-y-4 items-center"
                                        style={{
                                          display:
                                            index === imageIndexOpen
                                              ? 'grid'
                                              : 'none',
                                        }}>
                                        <FormField
                                          control={form.control}
                                          name={`images.${index}.imageAlt`}
                                          render={({ field }) => (
                                            <FormItem className="col-span-full sm:col-span-2 md:col-span-2 lg:col-span-2">
                                              <FormLabel>
                                                Afbeelding beschrijving voor
                                                screenreaders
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
                                          name={`images.${index}.imageDescription`}
                                          render={({ field }) => (
                                            <FormItem className="col-span-full sm:col-span-2 md:col-span-2 lg:col-span-2">
                                              <FormLabel>
                                                Beschrijving afbeelding
                                              </FormLabel>
                                              <FormControl>
                                                <Input {...field} />
                                              </FormControl>
                                              <FormMessage />
                                            </FormItem>
                                          )}
                                        />
                                      </div>
                                      {imageFields.length > 1 && (
                                        <span className="grid gap-2 py-3 px-2 col-span-full justify-between arrow-container">
                                          <ArrowLeft
                                            className="cursor-pointer"
                                            onClick={() => moveUpImage(index)}
                                          />
                                          <ArrowRight
                                            className="cursor-pointer"
                                            onClick={() => moveDownImage(index)}
                                          />
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </section>
                            </div>
                          )}
                        </div>

                        <FormField
                          control={form.control}
                          name="createImageSlider"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Wil je van de afbeeldingen een slider maken?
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

                        <FormField
                          control={form.control}
                          name="imageClickable"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Moeten de afbeeldingen uitvergroot worden als
                                erop geklikt wordt?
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
                      </>
                    )}

                    {form.watch('questionType') === 'none' && (
                      <>
                        {props.formStyle === 'youth' && (
                          <FormField
                            control={form.control}
                            name="infoBlockStyle"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Informatie blok stijl</FormLabel>
                                <Select
                                  value={field.value}
                                  onValueChange={field.onChange}>
                                  <FormControl>
                                    <SelectTrigger>
                                      <SelectValue placeholder="Kies type" />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    <SelectItem value="default">
                                      Standaard uiterlijk
                                    </SelectItem>
                                    <SelectGroup>
                                      <SelectLabel>
                                        Jongeren widgets
                                      </SelectLabel>
                                      <SelectItem value="youth-intro">
                                        - Introductie
                                      </SelectItem>
                                      <SelectItem value="youth-page">
                                        - Tussenpagina
                                      </SelectItem>
                                      <SelectItem value="youth-outro">
                                        - Afsluiting
                                      </SelectItem>
                                    </SelectGroup>
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        )}
                        {form.watch('infoBlockStyle') === 'youth-outro' &&
                          props.formStyle === 'youth' && (
                            <div className="border border-secondary p-6 rounded-md bg-secondary/60">
                              <FormField
                                control={form.control}
                                name={'infoBlockShareButton'}
                                render={({ field }) => (
                                  <>
                                    <FormItem>
                                      <FormLabel
                                        style={{
                                          marginTop: 0,
                                          marginLeft: '6px',
                                        }}>
                                        Toon &apos;Deel&apos; knop?
                                      </FormLabel>
                                      <FormMessage />
                                      {YesNoSelect(field, props)}
                                    </FormItem>
                                  </>
                                )}
                              />
                              <br />
                              <hr />
                              <br />
                              <div className="flex gap-4">
                                <FormField
                                  control={form.control}
                                  name="infoBlockExtraButtonTitle"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Titel</FormLabel>
                                      <Input {...field} />
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name="infoBlockExtraButton"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Link</FormLabel>
                                      <Input {...field} />
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </div>
                            </div>
                          )}

                        <hr />
                      </>
                    )}
                    {form.watch('questionType') === 'beforeAfter' && (
                      <>
                        <FormDescription>
                          Bezoekers schuiven met een balk over de twee
                          afbeeldingen om de huidige situatie met het nieuwe
                          ontwerp te vergelijken. Gebruik twee afbeeldingen met
                          dezelfde verhouding en hetzelfde standpunt; met
                          &apos;Bijsnijden&apos; kun je ze gelijk maken. Wil je
                          een reactie vragen, voeg dan daarna een vraag toe.
                        </FormDescription>
                        {(
                          [
                            {
                              prefix: 'before',
                              heading: 'Voor: huidige situatie',
                              placeholder: 'Huidige situatie',
                            },
                            {
                              prefix: 'after',
                              heading: 'Na: nieuw ontwerp',
                              placeholder: 'Nieuw ontwerp',
                            },
                          ] as const
                        ).map(({ prefix, heading, placeholder }) => (
                          <div
                            key={prefix}
                            className="grid gap-y-4 border rounded-md p-4">
                            <b>{heading}</b>
                            <ImageUploader
                              form={form}
                              project={project as string}
                              fieldName={`${prefix}Image`}
                              imageLabel="Afbeelding"
                              allowedTypes={['image/*']}
                            />
                            <FormField
                              control={form.control}
                              name={`${prefix}ImageAlt`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Alternatieve tekst</FormLabel>
                                  <FormDescription>
                                    Beschrijf wat er op de afbeelding te zien
                                    is, voor bezoekers die de afbeelding niet
                                    kunnen zien.
                                  </FormDescription>
                                  <FormControl>
                                    <Input {...field} />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name={`${prefix}Label`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Label op de afbeelding</FormLabel>
                                  <FormControl>
                                    <Input
                                      {...field}
                                      placeholder={placeholder}
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>
                        ))}
                      </>
                    )}
                    {form.watch('questionType') === 'video' && (
                      <>
                        <FormField
                          control={form.control}
                          name="videoUrl"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Video url</FormLabel>
                              <FormDescription>
                                Voeg hier een YouTube url toe, dit kan een
                                normale video of een short zijn.
                              </FormDescription>
                              <Input {...field} />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="videoSubtitle"
                          render={({ field }) => (
                            <>
                              <>
                                <FormItem>
                                  <FormLabel>Ondertiteling</FormLabel>
                                  <FormDescription>
                                    Als je deze optie aanzet, worden ondertitels
                                    standaard ingeschakeld wanneer de video
                                    wordt afgespeeld. (Let op: deze optie werkt
                                    alleen als de video ondertitels heeft.)
                                  </FormDescription>
                                  {YesNoSelect(field, props)}
                                  <FormMessage />
                                </FormItem>
                              </>
                            </>
                          )}
                        />
                        {form.watch('videoSubtitle') === true && (
                          <FormField
                            control={form.control}
                            name="videoLang"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Ondertiteling taal</FormLabel>
                                <FormDescription>
                                  Kies de taal voor de ondertiteling van de
                                  video. (Let op: deze optie werkt alleen als de
                                  video ondertitels heeft in de gekozen taal.)
                                </FormDescription>
                                <Input
                                  {...field}
                                  placeholder="nl / en / fr / etc..."
                                />
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        )}
                        <FormField
                          control={form.control}
                          name="videoLoop"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Automatisch opnieuw afspelen
                              </FormLabel>
                              <FormDescription>
                                Als je deze optie aanzet, begint de video na
                                afloop automatisch opnieuw. Staat de optie uit,
                                dan stopt de video na afloop en kan de bezoeker
                                hem met de afspeelknop opnieuw starten.
                              </FormDescription>
                              {YesNoSelect(field, props)}
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </>
                    )}

                    {(form.watch('questionType') === 'imageUpload' ||
                      form.watch('questionType') === 'images' ||
                      form.watch('questionType') === 'documentUpload') && (
                      <FormField
                        control={form.control}
                        name="multiple"
                        render={({ field }) => (
                          <FormItem>
                            {form.watch('questionType') === 'imageUpload' ||
                            form.watch('questionType') === 'documentUpload' ? (
                              <FormLabel>
                                Mogen er meerdere{' '}
                                {form.watch('questionType') === 'documentUpload'
                                  ? 'documenten'
                                  : 'afbeeldingen'}{' '}
                                tegelijkertijd geüpload worden?
                              </FormLabel>
                            ) : (
                              <FormLabel>
                                Mogen er meerdere afbeeldingen geselecteerd
                                worden?
                              </FormLabel>
                            )}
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

                    {(form.watch('questionType') === 'imageUpload' ||
                      form.watch('questionType') === 'documentUpload') && (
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

                    {['images', 'dilemma', 'swipe'].includes(
                      form.watch('questionType') || ''
                    ) && (
                      <FormField
                        control={form.control}
                        name="imageClickable"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              Moeten de afbeeldingen uitvergroot worden als erop
                              geklikt wordt?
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

                    {form.watch('questionType') === 'imageUpload' && (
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

                    {form.watch('questionType') === 'imageUpload' &&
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

                    {![
                      'pagination',
                      'sort',
                      'scale',
                      'a-b-slider',
                      'video',
                      'beforeAfter',
                    ].includes(form.watch('questionType') || '') && (
                      <FormField
                        control={form.control}
                        name="fieldRequired"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Is dit veld verplicht?</FormLabel>
                            {form.watch('questionType') === 'matrix' && (
                              <FormDescription>
                                Als je het veld <b>verplicht</b> maakt moeten
                                gebruikers bij elke rij een antwoord selecteren.
                                Als je het veld <b>niet verplicht</b> maakt
                                kunnen gebruikers elke rij overslaan en invullen
                                wat ze willen.
                              </FormDescription>
                            )}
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

                    {form.watch('questionType') === 'matrix' && (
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

                    {form.watch('questionType') === 'scale' && (
                      <FormField
                        control={form.control}
                        name="scaleDisplay"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              Hoe wil je de stappen van de schaal tonen?
                            </FormLabel>
                            <FormDescription>
                              Vaste waardes toont een schaal van 1 tot 5. Bij
                              vrij invulbaar bepaal je zelf het aantal stappen
                              en geef je elke stap een tekst en/of afbeelding.
                            </FormDescription>
                            <Select
                              onValueChange={(value: string) =>
                                field.onChange(
                                  value === 'custom'
                                    ? 'custom'
                                    : form.watch('showSmileys')
                                      ? 'smileys'
                                      : 'numbers'
                                )
                              }
                              value={
                                field.value === 'custom' ? 'custom' : 'fixed'
                              }>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Kies een weergave" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="fixed">
                                  Vaste waardes
                                </SelectItem>
                                <SelectItem value="custom">
                                  Vrij invulbaar
                                </SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {form.watch('questionType') === 'scale' &&
                      watchedScaleDisplay !== 'custom' && (
                        <FormField
                          control={form.control}
                          name="showSmileys"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Wil je smileys tonen in plaats van een schaal?
                              </FormLabel>
                              <FormDescription>
                                De schaal toont normaal gesproken een getal van
                                1 tot 5. Als je smileys wilt tonen, kies dan
                                voor ja.
                              </FormDescription>
                              <Select
                                onValueChange={(e: string) => {
                                  field.onChange(e === 'true');
                                  form.setValue(
                                    'scaleDisplay',
                                    e === 'true' ? 'smileys' : 'numbers'
                                  );
                                }}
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

                    {form.watch('questionType') === 'scale' &&
                      watchedScaleDisplay === 'custom' && (
                        <FormField
                          control={form.control}
                          name="scaleSteps"
                          render={() => (
                            <FormItem>
                              <Button
                                className="w-fit mt-4 bg-secondary text-black hover:text-white"
                                type="button"
                                onClick={() => setSettingScaleSteps(true)}>
                                Stappen ({scaleStepFields.length}) aanpassen
                              </Button>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}

                    {form.watch('questionType') === 'scale' && (
                      <FormField
                        control={form.control}
                        name="defaultValue"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Standaardstap</FormLabel>
                            <FormDescription>
                              De stap waarop de schuif start.
                            </FormDescription>
                            <Select
                              onValueChange={(value: string) =>
                                field.onChange(value === 'middle' ? '' : value)
                              }
                              value={field.value || 'middle'}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Kies een stap" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="middle">
                                  Middelste stap
                                </SelectItem>
                                {Array.from(
                                  { length: watchedScaleStepCount },
                                  (_, stepIndex) => (
                                    <SelectItem
                                      key={stepIndex + 1}
                                      value={String(stepIndex + 1)}>
                                      Stap {stepIndex + 1}
                                    </SelectItem>
                                  )
                                )}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {props.isQuiz &&
                      ['multiplechoice', 'multiple', 'scale'].includes(
                        form.watch('questionType') || ''
                      ) && (
                        <FormField
                          control={form.control}
                          name="feedbackMode"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Extra toelichtende tekst</FormLabel>
                              <FormDescription>
                                Bepaalt of er naast goed/fout nog een
                                toelichting verschijnt nadat een antwoord is
                                bevestigd.
                              </FormDescription>
                              <Select
                                value={field.value || 'none'}
                                onValueChange={field.onChange}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Kies een feedbackmodus" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="none">Geen</SelectItem>
                                  <SelectItem value="static">
                                    Vaste tekst
                                  </SelectItem>
                                  <SelectItem value="perAnswer">
                                    Per antwoord
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                              {field.value === 'perAnswer' &&
                                ['multiplechoice', 'multiple'].includes(
                                  form.watch('questionType') || ''
                                ) && (
                                  <FormDescription>
                                    De feedbacktekst vul je per antwoord in bij
                                    de betreffende antwoordoptie.
                                  </FormDescription>
                                )}
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}

                    {props.isQuiz &&
                      ['multiplechoice', 'multiple'].includes(
                        form.watch('questionType') || ''
                      ) && (
                        <FormItem>
                          <FormLabel>Quizvraag maken</FormLabel>
                          <FormDescription>
                            Markeer minstens één antwoord als &apos;goed&apos;
                            via &apos;Antwoordopties aanpassen&apos; (per
                            optie). Dan wordt dit een quizvraag: de bezoeker
                            krijgt een bevestigknop en ziet na bevestigen wat
                            goed en fout was. Antwoorden staan standaard op
                            fout. De instelling &apos;Extra toelichtende
                            tekst&apos; hierboven bepaalt los daarvan of er nog
                            een toelichting bij komt.
                          </FormDescription>
                        </FormItem>
                      )}

                    {props.isQuiz &&
                      form.watch('feedbackMode') === 'static' && (
                        <FormField
                          control={form.control}
                          name="feedbackText"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Feedbacktekst</FormLabel>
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
                      )}

                    {props.isQuiz &&
                      ['multiplechoice', 'multiple'].includes(
                        form.watch('questionType') || ''
                      ) &&
                      (form.watch('options') || []).some(
                        (option: any) => option?.titles?.[0]?.isCorrect === true
                      ) && (
                        <>
                          <Separator className="mt-4" />
                          <Heading size="lg">
                            Feedback bij een quizvraag (goed/fout)
                          </Heading>
                          <FormDescription>
                            Deze teksten horen bij het markeren van goede
                            antwoorden en staan los van de instelling hierboven.
                          </FormDescription>
                          <FormField
                            control={form.control}
                            name="feedbackCorrect"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>
                                  Feedback als alles goed is
                                </FormLabel>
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
                            name="feedbackIncorrect"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>
                                  Feedback als er minstens 1 fout is
                                </FormLabel>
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

                    {props.isQuiz &&
                      form.watch('feedbackMode') === 'perAnswer' &&
                      form.watch('questionType') === 'scale' &&
                      Array.from(
                        { length: watchedScaleStepCount },
                        (_, n) => n
                      ).map((n) => (
                        <FormField
                          key={n}
                          control={form.control}
                          name={`scaleFeedback.${n}`}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>{`Feedback bij waarde ${
                                n + 1
                              }`}</FormLabel>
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
                      ))}

                    {form.watch('questionType') === 'open' && (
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

                    {(form.watch('questionType') === 'multiple' ||
                      (form.watch('questionType') === 'images' &&
                        form.watch('multiple'))) && (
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

                    {form.watch('questionType') === 'multiple' && (
                      <>
                        <FormField
                          control={form.control}
                          name="minChoices"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Minimaal te selecteren opties
                              </FormLabel>
                              <FormDescription>
                                <em className="text-xs">
                                  Als de bezoeker minimaal een aantal opties
                                  moet selecteren, vul dan hier het aantal in.
                                  Dit wordt gecontroleerd bij het verdergaan.
                                </em>
                              </FormDescription>
                              <Input {...field} />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="minChoicesMessage"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Minimaal aantal niet bereikt melding
                              </FormLabel>
                              <FormDescription>
                                <em className="text-xs">
                                  Melding als er te weinig opties zijn gekozen.
                                  Gebruik {'{minChoices}'} voor het aantal. Dit
                                  is optioneel.
                                </em>
                              </FormDescription>
                              <Input {...field} />
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </>
                    )}

                    <FormField
                      control={form.control}
                      name="routingInitiallyHide"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Is deze vraag altijd zichtbaar?</FormLabel>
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

                    {form.watch('questionType') === 'sort' && (
                      <FormField
                        control={form.control}
                        name="numberingStyle"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Nummeringstijl</FormLabel>
                            <FormDescription>
                              Kies hoe de opsomming wordt genummerd: geen
                              nummering, decimaal, alfabetisch of Romeins.
                            </FormDescription>
                            <Select
                              value={field.value}
                              onValueChange={field.onChange}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Kies een optie" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="none">
                                  Geen opsomming
                                </SelectItem>
                                <SelectItem value="decimal">
                                  Decimale nummers
                                </SelectItem>
                                <SelectItem value="alphabetical">
                                  Alfabetische letters
                                </SelectItem>
                                <SelectItem value="roman">
                                  Romeinse cijfers
                                </SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {(form.watch('questionType') === 'multiplechoice' ||
                      form.watch('questionType') === 'multiple' ||
                      form.watch('questionType') === 'dropdown') && (
                      <FormField
                        control={form.control}
                        // @ts-ignore
                        name={`randomizeItems`}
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
                                style={{ marginTop: 0, marginLeft: '6px' }}>
                                Willekeurige volgorde
                              </FormLabel>
                              <FormMessage />
                            </FormItem>
                          </>
                        )}
                      />
                    )}

                    {!['pagination', 'none', 'video', 'beforeAfter'].includes(
                      form.watch('questionType') || ''
                    ) &&
                      (isOnRandomizedPage(items, selectedItemId) ||
                        form.watch('excludeFromRandomize')) && (
                        <FormField
                          control={form.control}
                          name="excludeFromRandomize"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Deze vraag op zijn plek laten staan
                              </FormLabel>
                              <FormDescription>
                                <em className="text-xs">
                                  Werkt alleen op een pagina waar &quot;Vragen
                                  op deze pagina in willekeurige volgorde
                                  tonen&quot; aanstaat. Gebruik dit voor een
                                  afsluitende vraag die onder de andere vragen
                                  hoort te blijven, zoals een toelichting.
                                </em>
                              </FormDescription>
                              {YesNoSelect(field, props)}
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}

                    {props.isQuiz &&
                      ['multiplechoice', 'multiple'].includes(
                        form.watch('questionType') || ''
                      ) && (
                        <FormField
                          control={form.control}
                          name="instantFeedback"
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
                                  style={{ marginTop: 0, marginLeft: '6px' }}>
                                  Antwoord direct tonen (zonder bevestigen)
                                </FormLabel>
                                <FormMessage />
                              </FormItem>
                              <FormDescription>
                                Wanneer aan, ziet de bezoeker meteen bij het
                                aanklikken van een antwoord wat goed en fout
                                was, zonder eerst te hoeven bevestigen.
                              </FormDescription>
                            </>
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
                                (f.questionType === 'multiplechoice' ||
                                  f.questionType === 'multiple' ||
                                  f.questionType === 'images' ||
                                  f.questionType === 'select' ||
                                  f.questionType === 'dropdown' ||
                                  f.questionType === 'scale') &&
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
                                            {f.title || f.fieldKey}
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

                              const isScale =
                                selectedQuestion?.questionType === 'scale';
                              const options = isScale
                                ? Array.from(
                                    {
                                      length:
                                        getScaleStepCount(selectedQuestion),
                                    },
                                    (_, stepIndex) => ({
                                      trigger: `scale-${stepIndex + 1}`,
                                      titles: [{ key: `${stepIndex + 1}` }],
                                    })
                                  )
                                : selectedQuestion?.options || [];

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

                    {hasOptions() && (
                      <FormItem>
                        <Button
                          className="w-fit mt-4 bg-secondary text-black hover:text-white"
                          type="button"
                          onClick={() => setSettingOptions(!settingOptions)}>
                          {form.watch('questionType') === 'matrix'
                            ? `Matrix antwoordopties aanpassen`
                            : `Antwoordopties (${options.length}) aanpassen`}
                        </Button>
                        <FormMessage />
                      </FormItem>
                    )}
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
                        onClick={(e) => {
                          e.preventDefault();
                          onSubmit(form.getValues());
                          setOptions([]);
                          setMatrixOptions(matrixDefault);
                        }}
                        disabled={
                          (!form.watch('fieldKey') || !isFieldKeyUnique) &&
                          form.watch('questionType') !== 'none' &&
                          form.watch('questionType') !== 'pagination' &&
                          form.watch('questionType') !== 'swipe' &&
                          form.watch('questionType') !== 'beforeAfter'
                        }>
                        Voeg item toe aan lijst
                      </Button>
                    )}
                  </div>
                  {(!form.watch('fieldKey') || !isFieldKeyUnique) &&
                    form.watch('questionType') !== 'pagination' &&
                    form.watch('questionType') !== 'swipe' &&
                    form.watch('questionType') !== 'beforeAfter' && (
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
