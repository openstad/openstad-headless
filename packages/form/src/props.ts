import { FormValue } from '@openstad-headless/form/src/form';
import type { RangeSliderProps } from '@openstad-headless/ui/src/form-elements/a-b-slider';
import type { BeforeAfterFieldProps } from '@openstad-headless/ui/src/form-elements/before-after';
import type { CheckboxFieldProps } from '@openstad-headless/ui/src/form-elements/checkbox';
import type { DocumentUploadProps } from '@openstad-headless/ui/src/form-elements/document-upload';
import type { HiddenInputProps } from '@openstad-headless/ui/src/form-elements/hidden';
import type { ImageChoiceFieldProps } from '@openstad-headless/ui/src/form-elements/image-choice';
import type { ImageUploadProps } from '@openstad-headless/ui/src/form-elements/image-upload';
import type { InfoFieldProps } from '@openstad-headless/ui/src/form-elements/info';
import type { MapProps } from '@openstad-headless/ui/src/form-elements/map';
import { MatrixFieldProps } from '@openstad-headless/ui/src/form-elements/matrix';
import type { ModbreakFieldProps } from '@openstad-headless/ui/src/form-elements/modbreak';
import type { NumberInputProps } from '@openstad-headless/ui/src/form-elements/number';
import type { RadioboxFieldProps } from '@openstad-headless/ui/src/form-elements/radio';
import type { ResourceLinkFieldProps } from '@openstad-headless/ui/src/form-elements/resource-link';
import type { SelectFieldProps } from '@openstad-headless/ui/src/form-elements/select';
import type { SortFieldProps } from '@openstad-headless/ui/src/form-elements/sort';
import type { TextInputProps } from '@openstad-headless/ui/src/form-elements/text';
import type { TickmarkSliderProps } from '@openstad-headless/ui/src/form-elements/tickmark-slider';
import type { TimelineFieldProps } from '@openstad-headless/ui/src/form-elements/timeline';

export type FormProps = {
  title?: string;
  fields: Array<FieldWithOptionalFields>;
  fieldKey?: any;
  submitText?: string;
  submitHandler: (values: {
    [p: string]: FormValue;
  }) => void | boolean | Promise<void | boolean>;
  navigateAfterSubmitSuccess?: boolean;
  getValuesOnChange?: (
    values: { [p: string]: FormValue },
    hiddenFields?: string[],
    fieldState?: { confirmed: string[]; touched: string[] }
  ) => void;
  submitDisabled?: boolean;
  allowResetAfterSubmit?: boolean;
  secondaryLabel?: string;
  secondaryHandler?: (values: { [p: string]: FormValue }) => void;
  placeholder?: string;
  currentPage?: any;
  setCurrentPage?: (page: number) => void;
  prevPage?: any;
  prevPageText?: string;
  nextPageText?: string;
  pageFieldStartPositions?: number[];
  pageFieldEndPositions?: number[];
  totalPages?: number;
  showBackButtonInTopOfPage?: boolean;
  totalFieldCount?: number;
  formStyle?: string;
  initialValues?: { [p: string]: FormValue };
  initialConfirmedFields?: string[];
  initialTouchedFields?: string[];
  confirmAnswerMessage?: string;
  onFieldInteraction?: (fieldKey: string) => void;
  onValidationErrors?: (
    errors: Array<{ fieldKey: string; errorMessage: string | null }>
  ) => void;
};

type PaginationFieldProps = {
  type: 'pagination';
  fieldKey?: string;
  prevPageText?: any;
  nextPageText?: any;
  defaultValue?: string;
  infoBlockStyle?: string;
};

type CombinedFieldPropsWithType =
  | ({ type?: 'text' } & TextInputProps)
  | ({ type?: 'number' } & NumberInputProps)
  | ({ type?: 'tickmark-slider' } & TickmarkSliderProps)
  | ({ type?: 'range' } & RangeSliderProps)
  | ({ type?: 'checkbox' } & CheckboxFieldProps)
  | ({ type?: 'select' } & SelectFieldProps)
  | ({ type?: 'radiobox' } & RadioboxFieldProps)
  | ({ type?: 'imageUpload' } & ImageUploadProps)
  | ({ type?: 'documentUpload' } & DocumentUploadProps)
  | ({ type?: 'hidden' } & HiddenInputProps)
  | ({ type?: 'imageChoice' } & ImageChoiceFieldProps)
  | ({ type?: 'map' } & MapProps)
  | ({ type?: 'matrix' } & MatrixFieldProps)
  | ({ type?: 'pagination' } & PaginationFieldProps)
  | ({ type?: 'sort' } & SortFieldProps)
  | ({ type?: 'none' } & InfoFieldProps)
  | ({ type?: 'beforeAfter' } & BeforeAfterFieldProps)
  | ({ type?: 'timeline' } & TimelineFieldProps)
  | ({ type?: 'resourceLink' } & ResourceLinkFieldProps)
  | ({ type?: 'modbreak' } & ModbreakFieldProps);

type ComponentFieldProps = {
  index?: number;
  infoBlockStyle?: string;
  infoBlockExtraButtonTitle?: string;
  infoBlockExtraButton?: string;
} & CombinedFieldProps;

type CombinedFieldProps =
  | PaginationFieldProps
  | TextInputProps
  | TickmarkSliderProps
  | RangeSliderProps
  | CheckboxFieldProps
  | SelectFieldProps
  | RadioboxFieldProps
  | ImageUploadProps
  | DocumentUploadProps
  | HiddenInputProps
  | ImageChoiceFieldProps
  | NumberInputProps
  | MatrixFieldProps
  | InfoFieldProps
  | BeforeAfterFieldProps
  | TimelineFieldProps
  | ResourceLinkFieldProps
  | ModbreakFieldProps
  | (SortFieldProps & {
      infoBlockStyle?: string;
      infoBlockExtraButtonTitle?: string;
      infoBlockExtraButton?: string;
    });

// These fields have no use outside the form component itself, so we make them optional here to avoid having to define them in every form field
type FieldWithOptionalFields = CombinedFieldProps & {
  trigger?: string;
  routingInitiallyHide?: boolean;
  routingSelectedQuestion?: string;
  routingSelectedAnswer?: string | string[];
  infoBlockStyle?: string;
  feedbackMode?: 'none' | 'static' | 'perAnswer' | 'correctIncorrect';
  feedbackText?: string;
  feedbackCorrect?: string;
  feedbackIncorrect?: string;
  scaleFeedback?: string[];
  instantFeedback?: boolean;
  minChoices?: string;
  minChoicesMessage?: string;
};

export type {
  FieldWithOptionalFields,
  CombinedFieldProps as FieldProps,
  CombinedFieldPropsWithType,
  ComponentFieldProps,
};
export type {
  TimelineItem,
  TimelineFieldProps,
} from '@openstad-headless/ui/src/form-elements/timeline';
export type {
  ModbreakItem,
  ModbreakFieldProps,
} from '@openstad-headless/ui/src/form-elements/modbreak';
