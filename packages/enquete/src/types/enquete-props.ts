import type { DataLayer } from '@openstad-headless/leaflet-map/src/types/resource-overview-map-widget-props';

export type EnqueteProps = {
  widgetId?: number;
  afterSubmitUrl?: string;
  displayTitle?: boolean;
  title?: string;
  displayDescription?: boolean;
  description?: string;
  items?: Array<Item>;
  formVisibility?: string;
  formStyle?: string;
  imageUrl?: string;
  multiple?: boolean;
  confirmation?: Confirmation;
  minCharactersWarning?: string;
  maxCharactersWarning?: string;
  maxCharactersOverWarning?: string;
  minCharactersError?: string;
  maxCharactersError?: string;
  showMinMaxAfterBlur?: boolean;
  datalayer?: DataLayer[];
  enableOnOffSwitching?: boolean;
  infoBlockStyle?: string;
  allowedPolygons?: Array<{ id: number; name: string }>;
  enableDraftPersistence?: boolean;
  closeFormAfterSubmit?: boolean;
  closedFormMessage?: string;
  draftRetentionHours?: number;
  gtmEnvironment?: string;
  isQuiz?: boolean;
  confirmAnswerMessage?: string;
};

export type Item = {
  id?: string;
  trigger: string;
  title?: string;
  key: string;
  description?: string;
  questionType?: string;
  fieldKey?: string;
  minCharacters?: string;
  maxCharacters?: string;
  nextPageText?: string;
  prevPageText?: string;
  stepName?: string;
  variant?: string;
  options?: Array<Option>;
  imageUpload?: string;
  multiple?: boolean;
  maxUploadSizeMB?: number;
  imageCropEnabled?: boolean;
  imageCropRequired?: boolean;
  imageCropRatioWidth?: number;
  imageCropRatioHeight?: number;
  randomizeItems?: boolean;
  randomizeQuestions?: boolean;
  excludeFromRandomize?: boolean;
  image?: string;
  imageAlt?: string;
  imageDescription?: string;
  infoBlockStyle?: string;
  infoBlockShareButton?: boolean;
  infoBlockExtraButton?: string;
  infoBlockExtraButtonTitle?: string;
  headingLevel?: number;
  fieldRequired?: boolean;
  enableAddressSearch?: boolean;
  maxChoices?: string;
  maxChoicesMessage?: string;
  minChoices?: string;
  minChoicesMessage?: string;
  showSmileys?: boolean;
  scaleDisplay?: 'numbers' | 'smileys' | 'custom';
  scaleStepCount?: number;
  scaleSteps?: Array<ScaleStepConfig>;
  placeholder?: string;
  defaultValue?: string;
  imageOptionUpload?: string;
  matrix?: Matrix;
  matrixMultiple?: boolean;
  routingInitiallyHide?: boolean;
  routingSelectedQuestion?: string;
  routingSelectedAnswer?: string | string[];
  infoField?: string;
  infofieldExplanation?: boolean;
  key_b?: string;
  description_b?: string;
  image_b?: string;
  numberingStyle?: string;
  videoUrl?: string;
  videoSubtitle?: boolean;
  videoLang?: string;
  videoLoop?: boolean;
  beforeImage?: string;
  beforeImageAlt?: string;
  beforeLabel?: string;
  afterImage?: string;
  afterImageAlt?: string;
  afterLabel?: string;
  images?: Array<{
    url: string;
    name?: string;
    imageAlt?: string;
    imageDescription?: string;
  }>;
  createImageSlider?: boolean;
  imageClickable?: boolean;
  feedbackMode?: string;
  feedbackText?: string;
  feedbackCorrect?: string;
  feedbackIncorrect?: string;
  scaleFeedback?: string[];
  instantFeedback?: boolean;

  // Keeping this for backwards compatibility
  image1?: string;
  text1?: string;
  key1?: string;
  image2?: string;
  text2?: string;
  key2?: string;
};

export type ScaleStepConfig = {
  label?: string;
  imageUrl?: string;
  imageAlt?: string;
};

export type Option = {
  id?: string;
  trigger: string;
  titles: Array<Title>;
};

export type Title = {
  text?: string;
  key: string;
  infoField?: string;
  infofieldExplanation?: boolean;
  isOtherOption?: boolean;
  defaultValue?: boolean;
  image?: string;
  hideLabel?: boolean;
  description?: string;
  explanationRequired?: boolean;
  key_b?: string;
  description_b?: string;
  image_b?: string;
  isCorrect?: boolean;
  feedbackText?: string;
};

export type Confirmation = {
  confirmationUser?: boolean;
  confirmationAdmin?: boolean;
  overwriteEmailAddress?: string;
  userEmailAddress?: string;
};

export type Matrix = {
  columns: Array<MatrixOption>;
  rows: Array<MatrixOption>;
};

export type MatrixOption = {
  id?: string;
  trigger: string;
  text?: string;
};
