import DilemmaField from '@openstad-headless/dilemma/src/dilemma';
import SwipeField from '@openstad-headless/swipe/src/swipe';
import RangeSlider from '@openstad-headless/ui/src/form-elements/a-b-slider';
import CheckboxField from '@openstad-headless/ui/src/form-elements/checkbox';
import DocumentUploadField from '@openstad-headless/ui/src/form-elements/document-upload';
import HiddenInput from '@openstad-headless/ui/src/form-elements/hidden';
import ImageChoiceField from '@openstad-headless/ui/src/form-elements/image-choice';
import ImageUploadField from '@openstad-headless/ui/src/form-elements/image-upload';
import InfoField from '@openstad-headless/ui/src/form-elements/info';
import MapField from '@openstad-headless/ui/src/form-elements/map';
import MatrixField from '@openstad-headless/ui/src/form-elements/matrix';
import ModbreakField from '@openstad-headless/ui/src/form-elements/modbreak';
import NumberInput from '@openstad-headless/ui/src/form-elements/number';
import RadioboxField from '@openstad-headless/ui/src/form-elements/radio';
import ResourceLinkField from '@openstad-headless/ui/src/form-elements/resource-link';
import SelectField from '@openstad-headless/ui/src/form-elements/select';
import SortField from '@openstad-headless/ui/src/form-elements/sort';
import TextInput from '@openstad-headless/ui/src/form-elements/text';
import TickmarkSlider from '@openstad-headless/ui/src/form-elements/tickmark-slider';
import TimelineField from '@openstad-headless/ui/src/form-elements/timeline';
import RteContent from '@openstad-headless/ui/src/rte-formatting/rte-content';
import VideoField from '@openstad-headless/video/src/video';
import '@utrecht/component-library-css';
import {
  Button,
  FormFieldDescription,
  FormFieldErrorMessage,
} from '@utrecht/component-library-react';
import '@utrecht/design-tokens/dist/root.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import './form.scss';
import type {
  CombinedFieldPropsWithType,
  ComponentFieldProps,
  FormProps,
} from './props';
import { evaluateFeedback, isGraded } from './utils/feedback';
import { resolveFieldInteraction } from './utils/interaction';
import { pickOtherOptionValues } from './utils/other-option-values';
import { computeEffectivePagination } from './utils/pagination';
import { updateRouting } from './utils/routing';
import { scrollToFirstError } from './utils/scroll';
import { handleSubmit } from './utils/submit';

export type FormValue =
  | string
  | string[]
  | Record<number, never>
  | Record<string, any>
  | []
  | number
  | boolean
  | { name: string; url: string }[];

function Form({
  title = 'Form Widget',
  fields = [],
  submitText = 'Verzenden',
  submitHandler = () => {},
  submitDisabled = false,
  secondaryLabel = '',
  secondaryHandler = () => {},
  getValuesOnChange = () => {},
  allowResetAfterSubmit = true,
  navigateAfterSubmitSuccess = false,
  currentPage,
  setCurrentPage,
  prevPage,
  prevPageText,
  nextPageText,
  pageFieldStartPositions,
  pageFieldEndPositions,
  totalPages,
  showBackButtonInTopOfPage = false,
  totalFieldCount = 0,
  formStyle = 'default',
  initialValues,
  initialConfirmedFields,
  initialTouchedFields,
  confirmAnswerMessage = 'Bevestig eerst je antwoord voordat je verdergaat.',
  onFieldInteraction,
  onValidationErrors,
  ...props
}: FormProps) {
  const initialFormValues: { [key: string]: FormValue } = {};
  const initialHiddenFields: string[] = [];
  const fieldsWithImpactOnRouting: string[] = [];
  const routingKeys: string[] = fields.map(
    (field, index) => field.fieldKey || `_routing_${index}`
  );

  fields.forEach((field, index) => {
    const fieldKey = field.fieldKey || '';

    if (fieldKey) {
      initialFormValues[fieldKey] =
        typeof field.defaultValue !== 'undefined' ? field.defaultValue : '';
      initialFormValues[fieldKey] =
        field.type === 'map' ? {} : initialFormValues[fieldKey];

      if (field.type === 'tickmark-slider') {
        const stepCount = field?.fieldOptions?.length || 2;
        const configuredDefault = Number(field.defaultValue);
        initialFormValues[fieldKey] =
          Number.isInteger(configuredDefault) &&
          configuredDefault >= 1 &&
          configuredDefault <= stepCount
            ? String(configuredDefault)
            : Math.ceil(stepCount / 2).toString();
      }
    }

    if (
      field?.routingInitiallyHide &&
      field?.routingSelectedQuestion &&
      field?.routingSelectedAnswer &&
      !(
        Array.isArray(field.routingSelectedAnswer) &&
        field.routingSelectedAnswer.length === 0
      )
    ) {
      const getRoutingSelectedQuestionField = fields.find(
        (f) => f.trigger === field.routingSelectedQuestion
      );
      const routingSelectedQuestionFieldKey =
        getRoutingSelectedQuestionField?.fieldKey || '';

      fieldsWithImpactOnRouting.push(routingSelectedQuestionFieldKey);
      initialHiddenFields.push(routingKeys[index]);
    }
  });

  if (initialValues) {
    Object.entries(initialValues).forEach(([key, value]) => {
      initialFormValues[key] = value as FormValue;
    });
  }

  const [formValues, setFormValues] = useState(initialFormValues);
  const [formErrors, setFormErrors] = useState<{
    [key: string]: string | null;
  }>({});
  const formRef = useRef<HTMLFormElement>(null);
  const resetFunctions = useRef<Array<() => void>>([]);
  const [routingHiddenFields, setRoutingHiddenFields] =
    useState<Array<string>>(initialHiddenFields);
  const [lastUpdatedKey, setLastUpdatedKey] = useState<string>('');
  const [confirmedFields, setConfirmedFields] = useState<
    Record<string, boolean>
  >(() =>
    Object.fromEntries((initialConfirmedFields || []).map((key) => [key, true]))
  );
  // Fields the user actually interacted with; seeded values (e.g. the
  // tickmark-slider default) do not count until the user touches the field.
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>(
    () =>
      Object.fromEntries((initialTouchedFields || []).map((key) => [key, true]))
  );
  const [advanceRequested, setAdvanceRequested] = useState(false);

  const {
    effectiveTotalPages,
    effectiveStartPositions,
    effectiveEndPositions,
    effectiveCurrentPage,
  } = useMemo(
    () =>
      computeEffectivePagination({
        fields,
        routingKeys,
        routingHiddenFields,
        totalPages,
        pageFieldStartPositions,
        pageFieldEndPositions,
        currentPage,
      }),
    [fields, routingKeys, routingHiddenFields, totalPages, currentPage]
  );

  // Button labels: Form is the single owner of button text logic
  const lastField = fields[fields.length - 1];
  const lastFieldIsYouthOutro =
    lastField?.type === 'none' &&
    (lastField as any)?.infoBlockStyle === 'youth-outro';

  let currentButtonLabel = submitText;
  let currentPrevLabel = prevPageText;

  if (typeof effectiveTotalPages === 'number' && effectiveTotalPages > 1) {
    const isLastPage = effectiveCurrentPage === effectiveTotalPages - 1;
    const isSecondToLast = effectiveCurrentPage === effectiveTotalPages - 2;
    const isSubmitPage =
      isLastPage || (isSecondToLast && lastFieldIsYouthOutro);

    if (!isSubmitPage) {
      const visiblePagFields = fields.filter(
        (f, i) =>
          f.type === 'pagination' &&
          !routingHiddenFields.includes(routingKeys[i])
      );
      const currentPagField = visiblePagFields[effectiveCurrentPage] as any;
      currentButtonLabel =
        currentPagField?.nextPageText || nextPageText || 'Volgende';
      currentPrevLabel = currentPagField?.prevPageText || prevPageText;
    }
  }

  useEffect(() => {
    if (
      typeof effectiveCurrentPage === 'number' &&
      typeof currentPage === 'number' &&
      effectiveCurrentPage !== currentPage &&
      setCurrentPage
    ) {
      setCurrentPage(effectiveCurrentPage);
    }
  }, [effectiveCurrentPage]);

  useEffect(() => {
    if (!advanceRequested) return;
    setAdvanceRequested(false);
    formRef.current?.requestSubmit();
  }, [advanceRequested]);

  let fieldsToRender = fields;
  let fieldsToRenderOffset = 0;
  if (
    typeof effectiveCurrentPage === 'number' &&
    typeof effectiveStartPositions !== 'undefined' &&
    typeof effectiveEndPositions !== 'undefined'
  ) {
    const start = effectiveStartPositions[effectiveCurrentPage];
    const end = effectiveEndPositions[effectiveCurrentPage];

    fieldsToRenderOffset = start;
    fieldsToRender = fields.slice(start, end);
  }

  const lastVisibleFieldIndex = fieldsToRender.reduce(
    (lastIndex, field, index) => {
      const routingKey = routingKeys[fieldsToRenderOffset + index];
      const isHidden =
        (routingKey && routingHiddenFields.includes(routingKey)) ||
        field.type === 'pagination' ||
        field.type === 'hidden';
      return isHidden ? lastIndex : index;
    },
    -1
  );

  const handleFormSubmit = (event: React.FormEvent) => {
    let pageHandler = undefined;

    const isNumber = typeof currentPage === 'number';
    const isTotalNumber = typeof effectiveTotalPages === 'number';
    const hasPages =
      isNumber && isTotalNumber && currentPage < effectiveTotalPages - 1;
    const hasSetCurrentPage = !!setCurrentPage;
    const isSecondToLast =
      isNumber && isTotalNumber && currentPage === effectiveTotalPages - 2;

    const shouldGoToNextPage = hasPages && hasSetCurrentPage;

    if (!shouldGoToNextPage) {
      scrollTop();
    }

    const scrollToErrors = (errorKeys: string[]) => {
      if (shouldGoToNextPage) {
        scrollTop();
      }
      if (formRef.current) {
        scrollToFirstError(formRef.current, errorKeys);
      }
    };

    if (isNumber && isTotalNumber && shouldGoToNextPage) {
      allowResetAfterSubmit = false;
      pageHandler = () => setCurrentPage(currentPage + 1);
    }

    let submitBeforeLastPage = false;
    if (
      typeof currentPage === 'number' &&
      typeof effectiveTotalPages === 'number' &&
      currentPage === effectiveTotalPages - 2 &&
      lastFieldIsYouthOutro
    ) {
      submitBeforeLastPage = true;
    }

    event.preventDefault();

    const unconfirmed = (fieldsToRender as any[]).filter((f, i) => {
      const routingKey = routingKeys[fieldsToRenderOffset + i];
      const hidden = routingKey && routingHiddenFields.includes(routingKey);
      return (
        needsConfirm(f) &&
        !isInstant(f) &&
        f.fieldKey &&
        !hidden &&
        isFieldAnswered(f) &&
        meetsMinChoices(f) &&
        !confirmedFields[f.fieldKey]
      );
    });
    if (unconfirmed.length > 0) {
      const newErrors: Record<string, string> = {};
      unconfirmed.forEach((f) => {
        newErrors[f.fieldKey] = confirmAnswerMessage;
      });
      setFormErrors((prev) => ({ ...prev, ...newErrors }));
      scrollToErrors(Object.keys(newErrors));
      return;
    }

    const { firstErrorKey, errors: validationErrors } = handleSubmit(
      fieldsToRender as unknown as Array<CombinedFieldPropsWithType>,
      formValues,
      setFormErrors,
      routingHiddenFields,
      submitHandler,
      pageHandler,
      submitBeforeLastPage,
      navigateAfterSubmitSuccess
    );

    if (firstErrorKey && onValidationErrors) {
      const errorEntries = Object.entries(validationErrors)
        .filter(([, msg]) => msg !== null)
        .map(([key, msg]) => ({ fieldKey: key, errorMessage: msg }));
      onValidationErrors(errorEntries);
    }

    if (firstErrorKey) {
      scrollToErrors(
        Object.keys(validationErrors).filter(
          (key) => validationErrors[key] !== null
        )
      );
    } else if (allowResetAfterSubmit) {
      resetForm();
    }
  };

  const handleFormKeyDown = (event: React.KeyboardEvent<HTMLFormElement>) => {
    const nativeEvent = event.nativeEvent as KeyboardEvent;
    const isComposing = nativeEvent.isComposing || nativeEvent.keyCode === 229;

    if (event.key !== 'Enter' || event.defaultPrevented || isComposing) {
      return;
    }

    const target = event.target as HTMLElement;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    // Prevent implicit submit only for text-like single-line inputs.
    const blockedEnterSubmitTypes = [
      'text',
      'email',
      'tel',
      'url',
      'password',
      'number',
    ];
    const inputType = (target.type || 'text').toLowerCase();
    if (!blockedEnterSubmitTypes.includes(inputType)) {
      return;
    }

    event.preventDefault();
  };

  const handleInputChange = (
    event: {
      name: string;
      value: any;
      isInitial?: boolean;
      interactionKey?: string;
    },
    triggerSetLastKey?: boolean
  ) => {
    const { name, value } = event;
    setFormValues((prevFormValues) => ({ ...prevFormValues, [name]: value }));

    if (!event.isInitial) {
      setTouchedFields((prev) =>
        prev[name] ? prev : { ...prev, [name]: true }
      );

      const changedField = fields.find((f: any) => f.fieldKey === name);
      if (changedField && isInstant(changedField)) {
        const confirmInstant = () =>
          setConfirmedFields((prev) =>
            prev[name] ? prev : { ...prev, [name]: true }
          );

        if (changedField.type === 'checkbox') {
          const maxChoicesNum = parseInt(
            String((changedField as any).maxChoices ?? ''),
            10
          );
          let selectedCount = 0;
          try {
            const parsed =
              typeof value === 'string' ? JSON.parse(value) : value;
            selectedCount = Array.isArray(parsed) ? parsed.length : 0;
          } catch {
            selectedCount = 0;
          }
          if (
            Number.isFinite(maxChoicesNum) &&
            maxChoicesNum > 0 &&
            selectedCount >= maxChoicesNum
          ) {
            confirmInstant();
          }
        } else if (value !== undefined && value !== null && value !== '') {
          confirmInstant();
        }
      }
    }

    if (triggerSetLastKey !== false) {
      setLastUpdatedKey(name);
    }

    const interaction = resolveFieldInteraction(event);
    if (onFieldInteraction && interaction.track && interaction.key) {
      onFieldInteraction(interaction.key);
    }
  };

  const resetForm = () => {
    setFormValues(initialFormValues);
    setFormErrors({});
    setConfirmedFields({});
    setTouchedFields({});
    resetFunctions.current.forEach((reset) => reset());
  };

  useEffect(() => {
    if (getValuesOnChange) {
      const externalHiddenFields = routingHiddenFields.filter(
        (key) => !key.startsWith('_routing_')
      );
      getValuesOnChange(formValues, externalHiddenFields, {
        confirmed: Object.keys(confirmedFields).filter(
          (key) => confirmedFields[key]
        ),
        touched: Object.keys(touchedFields).filter((key) => touchedFields[key]),
      });
    }

    if (
      lastUpdatedKey &&
      fieldsWithImpactOnRouting.length > 0 &&
      fieldsWithImpactOnRouting.includes(lastUpdatedKey)
    ) {
      updateRouting({
        fields,
        routingKeys,
        initialFormValues,
        routingHiddenFields,
        setFormValues,
        setRoutingHiddenFields,
        formValues,
      });
    }
  }, [formValues, confirmedFields, touchedFields]);

  const scrollTop = () => {
    // Scope to this form's own widget container: a page can hold multiple
    // form widgets and a document-wide query would scroll to the first one.
    const formWidget =
      formRef.current?.closest(
        '.osc-enquete-item-content, .osc-resource-form-item-content'
      ) ?? formRef.current;

    if (formWidget) {
      const elementPosition =
        formWidget.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: elementPosition,
        behavior: 'smooth',
      });

      const scrollRoot = formWidget.closest('.osc') ?? formWidget;
      scrollRoot.querySelectorAll<HTMLElement>('*').forEach((element) => {
        if (element.scrollTop > 0) {
          const overflowY = window.getComputedStyle(element).overflowY;
          if (overflowY === 'auto' || overflowY === 'scroll') {
            element.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
      });
    }
  };

  // ponytail: bij paginawissel focus naar de eerste vraag van de nieuwe pagina i.p.v.
  // op de 'volgende'-knop laten staan (WCAG 2.4.3). Eerste render overslaan.
  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (typeof currentPage !== 'number' || !formRef.current) return;

    requestAnimationFrame(() => scrollTop());

    const firstQuestion = formRef.current.querySelector(
      '.question'
    ) as HTMLElement | null;
    if (!firstQuestion) return;

    const focusTarget =
      (firstQuestion.querySelector(
        'h1, h2, h3, h4, h5, h6, legend'
      ) as HTMLElement | null) || firstQuestion;

    if (!focusTarget.hasAttribute('tabindex')) {
      focusTarget.setAttribute('tabindex', '-1');
    }
    focusTarget.focus({ preventScroll: true });
  }, [currentPage]);

  const componentMap: {
    [key: string]: React.ComponentType<ComponentFieldProps>;
  } = {
    swipe: SwipeField as React.ComponentType<ComponentFieldProps>,
    text: TextInput as React.ComponentType<ComponentFieldProps>,
    range: RangeSlider as React.ComponentType<ComponentFieldProps>,
    checkbox: CheckboxField as React.ComponentType<ComponentFieldProps>,
    radiobox: RadioboxField as React.ComponentType<ComponentFieldProps>,
    select: SelectField as React.ComponentType<ComponentFieldProps>,
    'tickmark-slider':
      TickmarkSlider as React.ComponentType<ComponentFieldProps>,
    imageUpload: ImageUploadField as React.ComponentType<ComponentFieldProps>,
    documentUpload:
      DocumentUploadField as React.ComponentType<ComponentFieldProps>,
    map: MapField as React.ComponentType<ComponentFieldProps>,
    hidden: HiddenInput as React.ComponentType<ComponentFieldProps>,
    imageChoice: ImageChoiceField as React.ComponentType<ComponentFieldProps>,
    number: NumberInput as React.ComponentType<ComponentFieldProps>,
    matrix: MatrixField as React.ComponentType<ComponentFieldProps>,
    none: InfoField as React.ComponentType<ComponentFieldProps>,
    sort: SortField as React.ComponentType<ComponentFieldProps>,
    dilemma: DilemmaField as React.ComponentType<ComponentFieldProps>,
    video: VideoField as React.ComponentType<ComponentFieldProps>,
    timeline: TimelineField as React.ComponentType<ComponentFieldProps>,
    resourceLink: ResourceLinkField as React.ComponentType<ComponentFieldProps>,
    modbreak: ModbreakField as React.ComponentType<ComponentFieldProps>,
  };

  const isFieldAnswered = (field: any): boolean => {
    if (!field.fieldKey) return false;
    const value = formValues[field.fieldKey];
    if (value === undefined || value === null || value === '') return false;
    if (field.type === 'checkbox') {
      try {
        const parsed = typeof value === 'string' ? JSON.parse(value) : value;
        return Array.isArray(parsed) && parsed.length > 0;
      } catch {
        return false;
      }
    }
    return true;
  };

  const hasFeedback = (field: any): boolean =>
    isGraded(field) || (!!field.feedbackMode && field.feedbackMode !== 'none');

  const needsConfirm = (field: any): boolean => isGraded(field);

  const isInstant = (field: any): boolean =>
    isGraded(field) &&
    !!field.instantFeedback &&
    (field?.type === 'radiobox' || field?.type === 'checkbox');

  const meetsMinChoices = (field: any): boolean => {
    const min = parseInt(String(field.minChoices ?? ''), 10);
    if (!Number.isFinite(min) || min <= 0) return true;
    if (field.type !== 'checkbox' || !field.fieldKey) return true;
    const value = formValues[field.fieldKey];
    try {
      const parsed =
        typeof value === 'string'
          ? JSON.parse(value || '[]')
          : Array.isArray(value)
            ? value
            : [];
      return Array.isArray(parsed) && parsed.length >= min;
    } catch {
      return false;
    }
  };

  const renderField = (
    field: ComponentFieldProps,
    index: number,
    randomId: string,
    fieldInvalid: boolean,
    confirmed: boolean,
    optionFeedback:
      Record<string, 'correct' | 'incorrect' | 'missed'> | undefined
  ) => {
    if (!field.type) {
      return null;
    }
    const Component = componentMap[field.type];
    if (Component) {
      return (
        <Component
          {...(props as any)}
          index={index}
          onChange={handleInputChange as any}
          reset={(resetFn: () => void) => resetFunctions.current.push(resetFn)}
          randomId={randomId}
          fieldInvalid={fieldInvalid}
          overrideDefaultValue={field.fieldKey && formValues[field.fieldKey]}
          overrideOtherOptionValues={
            field.fieldKey
              ? pickOtherOptionValues(formValues, field.fieldKey)
              : undefined
          }
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
          confirmed={confirmed}
          optionFeedback={optionFeedback}
          {...((field as any).skipChoicesSummary &&
          index === lastVisibleFieldIndex
            ? { onAnswersComplete: () => setAdvanceRequested(true) }
            : {})}
          {...(field as any)}
        />
      );
    }
  };

  return (
    <div className="form-widget">
      <div className="form-widget-container">
        {title && <h5 className="form-widget-title">{title}</h5>}

        {!!showBackButtonInTopOfPage && currentPage > 0 && (
          <div className="button-group --flex">
            {currentPage > 0 && (
              <Button
                appearance="secondary-action-button"
                type="button"
                className="osc-prev-button"
                onClick={() => {
                  setCurrentPage && setCurrentPage(currentPage - 1);
                }}>
                {currentPrevLabel || 'vorige'}
              </Button>
            )}
          </div>
        )}

        <form
          className="form-container"
          noValidate
          onSubmit={handleFormSubmit}
          onKeyDown={handleFormKeyDown}
          ref={formRef}>
          {formStyle === 'youth' && totalFieldCount > 0 && (
            <ul className="form-fieldCounter">
              {Array.from({ length: totalFieldCount }, (_, index) => (
                <li
                  key={index}
                  className={`${currentPage === index ? '--active' : ''}`}
                  aria-current={currentPage === index ? 'step' : undefined}
                  aria-label={`Pagina ${index + 1}`}></li>
              ))}
            </ul>
          )}

          {/* eslint-disable-next-line @typescript-eslint/no-unsafe-member-access,@typescript-eslint/no-unsafe-call */}
          {fieldsToRender.map((field: ComponentFieldProps, index: number) => {
            const randomId =
              Math.random().toString(36).substring(2, 15) +
              Math.random().toString(36).substring(2, 15);
            const fieldInvalid = Boolean(
              field.fieldKey &&
              typeof formErrors[field.fieldKey] !== 'undefined'
            );

            const routingKey = routingKeys[fieldsToRenderOffset + index];
            if (routingKey && routingHiddenFields.includes(routingKey)) {
              return null;
            }

            const uniqueKey = `${field.fieldKey || currentPage}_${index}`;

            const confirmed = field.fieldKey
              ? !!confirmedFields[field.fieldKey]
              : false;
            const feedback = hasFeedback(field)
              ? evaluateFeedback(
                  field as any,
                  field.fieldKey ? formValues[field.fieldKey] : undefined
                )
              : null;
            const optionFeedback = feedback ? feedback.optionStates : undefined;

            const stateClasses = [
              hasFeedback(field) ? '--has-feedback' : '',
              (field as any).feedbackMode &&
              (field as any).feedbackMode !== 'none'
                ? `--feedback-${(field as any).feedbackMode}`
                : '',
              isGraded(field as any) ? '--graded' : '',
              confirmed ? '--confirmed' : '',
              needsConfirm(field) && confirmed && feedback
                ? feedback.isFullyCorrect
                  ? '--answer-correct'
                  : '--answer-incorrect'
                : '',
              needsConfirm(field) &&
              confirmed &&
              feedback &&
              !feedback.isFullyCorrect
                ? '--revealed'
                : '',
            ]
              .filter(Boolean)
              .join(' ');

            return field.type === 'pagination' ? null : (
              <div
                // @ts-ignore
                className={`question question-type-${field.type} --${
                  field.infoBlockStyle || ''
                } ${stateClasses}`}
                key={uniqueKey}>
                {renderField(
                  field,
                  index,
                  randomId,
                  fieldInvalid,
                  confirmed,
                  optionFeedback
                )}
                <FormFieldErrorMessage className="error-message">
                  {field.fieldKey && formErrors[field.fieldKey] && (
                    <span id={`${randomId}_error`} aria-live="assertive">
                      {formErrors[field.fieldKey]}
                    </span>
                  )}
                </FormFieldErrorMessage>
                {needsConfirm(field) &&
                  !isInstant(field) &&
                  field.fieldKey &&
                  !confirmed && (
                    <div className="question-confirm">
                      <Button
                        type="button"
                        appearance="secondary-action-button"
                        className="osc-confirm-answer-button"
                        disabled={
                          !isFieldAnswered(field) || !meetsMinChoices(field)
                        }
                        onClick={() => {
                          setConfirmedFields((prev) => ({
                            ...prev,
                            [field.fieldKey as string]: true,
                          }));
                          setFormErrors((prev) => {
                            const next = { ...prev };
                            delete next[field.fieldKey as string];
                            return next;
                          });
                        }}>
                        Bevestig antwoord
                      </Button>
                    </div>
                  )}
                {hasFeedback(field) &&
                  field.fieldKey &&
                  (needsConfirm(field)
                    ? confirmed
                    : isFieldAnswered(field) &&
                      !!touchedFields[field.fieldKey]) &&
                  feedback &&
                  feedback.textToShow.length > 0 && (
                    <div className="question-feedback" aria-live="polite">
                      {feedback.textToShow.map((text, i) => (
                        <FormFieldDescription
                          key={i}
                          className="question-feedback-text">
                          <RteContent
                            content={text}
                            unwrapSingleRootDiv={true}
                          />
                        </FormFieldDescription>
                      ))}
                    </div>
                  )}
                {/* @ts-ignore */}
                {field.infoBlockStyle === 'youth-outro' && (
                  <div className="info-block-buttons">
                    {field.infoBlockExtraButton && (
                      <a
                        className="update-button"
                        href={field.infoBlockExtraButton}
                        rel="noreferrer">
                        <span>
                          {field.infoBlockExtraButtonTitle
                            ? field.infoBlockExtraButtonTitle
                            : 'Blijf op de hoogte'}
                        </span>
                      </a>
                    )}
                    {/* @ts-ignore */}
                    {field.infoBlockShareButton && (
                      <div
                        role="button"
                        className="share-buttons"
                        onClick={async () => {
                          if (navigator.share) {
                            navigator
                              .share({
                                title: document.title,
                                text: 'Deel deze pagina',
                                url: window.location.href,
                              })
                              .catch(() => {});
                          } else if (navigator.clipboard) {
                            try {
                              await navigator.clipboard.writeText(
                                window.location.href
                              );
                              alert('Link gekopieerd naar klembord.');
                            } catch {
                              alert('Kopiëren naar klembord mislukt.');
                            }
                          } else {
                            alert(
                              'Delen wordt niet ondersteund op dit apparaat.'
                            );
                          }
                        }}>
                        <span>Delen</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {secondaryLabel && (
            <Button
              appearance="primary-action-button"
              onClick={() => secondaryHandler(formValues)}
              type="button"
              aria-label={secondaryLabel}>
              <span>{secondaryLabel}</span>
            </Button>
          )}
          <div className="button-group --flex">
            {currentPage > 0 && (
              <Button
                appearance="secondary-action-button"
                type="button"
                className="osc-prev-button"
                aria-label={currentPrevLabel || 'vorige'}
                onClick={() => {
                  setCurrentPage && setCurrentPage(currentPage - 1);
                }}>
                <span>{currentPrevLabel || 'vorige'}</span>
              </Button>
            )}
            <Button
              appearance="primary-action-button"
              type="submit"
              disabled={submitDisabled}
              data-label="Overslaan"
              aria-label={currentButtonLabel}>
              <span>{currentButtonLabel}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default Form;
