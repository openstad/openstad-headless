import type { FormValue } from '@openstad-headless/form/src/form';
import { reopenLastAnswer } from '@openstad-headless/lib/reopen-last-answer';
import { sanitizeHtml } from '@openstad-headless/lib/sanitize';
import type { BaseProps } from '@openstad-headless/types';
import { ClickableImage } from '@openstad-headless/ui/src';
import { Button, Heading, Paragraph } from '@utrecht/component-library-react';
import React, {
  FC,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import './dilemma.scss';

export type DilemmaOption = {
  title: string;
  description: string;
  image: string;
};

export type DilemmaCard = {
  id: string;
  infoField?: string;
  infofieldExplanation?: boolean;
  a: DilemmaOption;
  b: DilemmaOption;
};

export type DilemmaFieldProps = BaseProps &
  DilemmaProps & {
    resourceId?: string;
    resourceIdRelativePath?: string;
  };

export type DilemmaProps = {
  title?: string;
  infoField?: string;
  infofieldExplanation?: boolean;
  imageClickable?: boolean;
  setCurrentPage?: any;
  currentPage?: number;
  dilemmas?: DilemmaCard[];
  fieldKey?: string;
  type?: string;
  required?: boolean;
  skipChoicesSummary?: boolean;
  onAnswersComplete?: () => void;
  overrideDefaultValue?: FormValue;
  onChange?: (
    e: {
      name: string;
      value: FormValue;
      isInitial?: boolean;
      interactionKey?: string;
    },
    triggerSetLastKey?: boolean
  ) => void;
};

type valueObject = Array<{
  dilemmaId: string;
  answer: string;
  explanation?: string;
}>;

const hasInfoContent = (value?: string): boolean => {
  if (!value || !value.trim()) return false;

  const doc = new DOMParser().parseFromString(sanitizeHtml(value), 'text/html');
  const text = (doc.body.textContent || '').trim();

  return text.length > 0 || !!doc.body.querySelector('img, video');
};

const DilemmaField: FC<DilemmaFieldProps> = ({
  title,
  infoField,
  infofieldExplanation,
  imageClickable = false,
  dilemmas = [],
  setCurrentPage,
  currentPage = 0,
  required = false,
  skipChoicesSummary = false,
  onAnswersComplete,
  onChange,
  fieldKey = 'dilemma',
  overrideDefaultValue,
  ...props
}) => {
  const instanceId = useId();

  const dilemmaCards = useMemo(
    () => (dilemmas.length > 0 ? dilemmas : []),
    [dilemmas]
  );

  let initialAnswers: Record<string, string> = {};
  let initialAnswersExplanation: Record<string, string> = {};

  if (overrideDefaultValue && typeof overrideDefaultValue === 'object') {
    const overrideArray = overrideDefaultValue as valueObject;
    overrideArray.forEach((item) => {
      initialAnswers[item.dilemmaId as string] = item.answer;
      if (item.explanation) {
        initialAnswersExplanation[item.dilemmaId as string] = item.explanation;
      }
    });
  }

  const initialState = skipChoicesSummary
    ? reopenLastAnswer(
        dilemmaCards.map((card) => card.id),
        initialAnswers
      )
    : { answers: initialAnswers, previousAnswers: {} };

  const [currentDilemmaIndex, setCurrentDilemmaIndex] = useState(0);
  const [dilemmaAnswers, setDilemmaAnswers] = useState<Record<string, string>>(
    initialState.answers
  );
  const [isFinished, setIsFinished] = useState(false);
  const [selectedOption, setSelectedOption] = useState<'a' | 'b' | null>(null);

  const [previousAnswers, setPreviousAnswers] = useState<
    Record<string, string>
  >(initialState.previousAnswers);

  const [infoDialog, setInfoDialog] = useState<boolean>(false);
  const [interacted, setInteracted] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [showExplanationDialog, setShowExplanationDialog] =
    useState<boolean>(false);
  // Mount detection + marking whether the next emit is an explanation.
  const didInitRef = useRef(false);
  const pendingExplanationRef = useRef(false);
  const finishedByUserRef = useRef(false);

  const [explanations, setExplanations] = useState<Record<string, string>>(
    initialAnswersExplanation
  );

  const getUnansweredDilemmas = useCallback(() => {
    return dilemmaCards.filter((dilemma) => !dilemmaAnswers[dilemma.id]);
  }, [dilemmaCards, dilemmaAnswers]);

  const unansweredDilemmas = getUnansweredDilemmas();
  const currentDilemma = unansweredDilemmas[currentDilemmaIndex] || null;
  const showInfo = useMemo(
    () => hasInfoContent(currentDilemma?.infoField),
    [currentDilemma?.infoField]
  );

  useEffect(() => {
    setInfoDialog(false);
  }, [currentDilemma?.id]);

  const handleOptionSelect = useCallback(
    (option: 'a' | 'b') => {
      if (!currentDilemma) return;

      setInteracted(true);
      const optionToSet = option === selectedOption ? null : option;
      setSelectedOption(optionToSet);
    },
    [currentDilemma, selectedOption]
  );

  const moveToNext = useCallback(() => {
    let newAnswers = dilemmaAnswers;
    let answerToUse = selectedOption;
    if (!answerToUse && previousAnswers[currentDilemma?.id]) {
      answerToUse = previousAnswers[currentDilemma.id] as 'a' | 'b';
    }
    if (answerToUse && currentDilemma) {
      newAnswers = {
        ...dilemmaAnswers,
        [currentDilemma.id]: answerToUse,
      };
      setDilemmaAnswers(newAnswers);
      // Na opslaan van antwoord, verwijder uit previousAnswers
      setPreviousAnswers((prev) => {
        const updated = { ...prev };
        delete updated[currentDilemma.id];
        return updated;
      });
    }

    setSelectedOption(null);
    setInteracted(false);
    setSubmitted(false);

    // Find next unanswered dilemma index
    const unanswered = dilemmaCards.filter((d) => !newAnswers[d.id]);
    if (unanswered.length > 0) {
      const nextId = unanswered[0].id;
      const nextIndex = dilemmaCards.findIndex((d) => d.id === nextId);
      setCurrentDilemmaIndex(nextIndex);
    } else {
      finishedByUserRef.current = true;
      setIsFinished(true);
    }
  }, [
    currentDilemmaIndex,
    dilemmaCards,
    selectedOption,
    currentDilemma,
    dilemmaAnswers,
    previousAnswers,
    fieldKey,
  ]);

  const handleSkip = useCallback(() => {
    if (!currentDilemma) return;

    const newAnswers = {
      ...dilemmaAnswers,
      [currentDilemma.id]: 'skipped',
    };
    setDilemmaAnswers(newAnswers);
    setSelectedOption(null);
    setPreviousAnswers((prev) => {
      const updated = { ...prev };
      delete updated[currentDilemma.id];
      return updated;
    });

    const unanswered = dilemmaCards.filter((d) => !newAnswers[d.id]);
    if (unanswered.length > 0) {
      setCurrentDilemmaIndex(0);
    } else {
      finishedByUserRef.current = true;
      setIsFinished(true);
    }
  }, [currentDilemma, dilemmaAnswers, dilemmaCards]);

  const moveToPrevious = useCallback(() => {
    const answeredDilemmas = dilemmaCards.filter(
      (dilemma) => dilemmaAnswers[dilemma.id]
    );

    if (answeredDilemmas.length === 0) {
      return;
    }

    const lastAnsweredDilemma = answeredDilemmas[answeredDilemmas.length - 1];
    const lastAnswer = dilemmaAnswers[lastAnsweredDilemma.id];
    const newDilemmaAnswers = { ...dilemmaAnswers };
    delete newDilemmaAnswers[lastAnsweredDilemma.id];

    setDilemmaAnswers(newDilemmaAnswers);

    // Set previous answer for this dilemma
    setPreviousAnswers((prev) => ({
      ...prev,
      [lastAnsweredDilemma.id]: lastAnswer,
    }));

    setSelectedOption(null);
    setInteracted(false);
    setSubmitted(false);

    const futureUnanswered = dilemmaCards.filter(
      (dilemma) => !newDilemmaAnswers[dilemma.id]
    );
    const targetIndex = futureUnanswered.findIndex(
      (d) => d.id === lastAnsweredDilemma.id
    );

    if (targetIndex !== -1) {
      setCurrentDilemmaIndex(targetIndex);
    }
  }, [
    currentDilemmaIndex,
    unansweredDilemmas,
    currentDilemma,
    dilemmaCards,
    dilemmaAnswers,
    fieldKey,
  ]);

  const canGoBack = useCallback(() => {
    if (currentDilemmaIndex > 0) return true;

    const answeredDilemmaIds = Object.keys(dilemmaAnswers);
    return answeredDilemmaIds.length > 0;
  }, [currentDilemmaIndex, dilemmaAnswers]);

  const handleNextClick = useCallback(() => {
    let answerToUse = selectedOption;
    if (!answerToUse && previousAnswers[currentDilemma?.id]) {
      answerToUse = previousAnswers[currentDilemma.id] as 'a' | 'b';
    }
    if (!answerToUse || !currentDilemma) {
      setSubmitted(true);
      return;
    }

    if (currentDilemma.infofieldExplanation) {
      setShowExplanationDialog(true);
    } else {
      // Set the answer if coming from previous state
      if (!selectedOption && answerToUse) {
        setDilemmaAnswers((prev) => ({
          ...prev,
          [currentDilemma.id]: answerToUse,
        }));
      }
      moveToNext();
    }
  }, [selectedOption, currentDilemma, moveToNext, previousAnswers]);

  const handleExplanationComplete = useCallback(() => {
    if (currentDilemma) {
      setExplanations((prev) => ({
        ...prev,
        [currentDilemma.id]: explanations[currentDilemma.id] || '',
      }));
    }
    setShowExplanationDialog(false);
    moveToNext();
  }, [moveToNext, currentDilemma, explanations]);

  const handleAnswerChange = (dilemmaId: string, newAnswer: 'a' | 'b') => {
    const newAnswers = {
      ...dilemmaAnswers,
      [dilemmaId]: newAnswer,
    };
    setDilemmaAnswers(newAnswers);
  };

  const handleExplanationChange = (dilemmaId: string, explanation: string) => {
    // Mark that the next emit concerns an explanation interaction.
    pendingExplanationRef.current = true;
    setExplanations((prev) => ({
      ...prev,
      [dilemmaId]: explanation,
    }));
  };

  const goBackToDilemmas = useCallback(() => {
    const answeredDilemmas = dilemmaCards.filter(
      (dilemma) => dilemmaAnswers[dilemma.id]
    );

    if (answeredDilemmas.length > 0) {
      // Ga terug naar het laatste beantwoorde dilemma en maak het onbeantwoord
      const lastAnsweredDilemma = answeredDilemmas[answeredDilemmas.length - 1];
      const lastAnswer = dilemmaAnswers[lastAnsweredDilemma.id];
      const newDilemmaAnswers = { ...dilemmaAnswers };
      delete newDilemmaAnswers[lastAnsweredDilemma.id];

      setDilemmaAnswers(newDilemmaAnswers);

      // Set previous answer for this dilemma
      setPreviousAnswers((prev) => ({
        ...prev,
        [lastAnsweredDilemma.id]: lastAnswer,
      }));

      // Bereken welke dilemma's nog niet beantwoord zijn na deze wijziging
      const futureUnanswered = dilemmaCards.filter(
        (dilemma) => !newDilemmaAnswers[dilemma.id]
      );
      const targetIndex = futureUnanswered.findIndex(
        (d) => d.id === lastAnsweredDilemma.id
      );

      setCurrentDilemmaIndex(targetIndex !== -1 ? targetIndex : 0);
    } else {
      setCurrentDilemmaIndex(0);
    }

    setIsFinished(false);
    setSelectedOption(null);
  }, [dilemmaCards, dilemmaAnswers, fieldKey]);

  useEffect(() => {
    if (onChange) {
      const combinedAnswers: valueObject = dilemmaCards
        .map((card) => {
          const answer =
            dilemmaAnswers[card.id] ||
            (skipChoicesSummary ? previousAnswers[card.id] : '') ||
            '';
          const title = card[answer as 'a' | 'b']?.title || '';

          return {
            dilemmaId: card.id,
            answer: answer,
            title: title,
            explanation: explanations[card.id] || '',
          };
        })
        .filter((item) => item.answer !== undefined);

      const isInitial = !didInitRef.current;
      const isExplanation = pendingExplanationRef.current;
      pendingExplanationRef.current = false;

      onChange({
        name: fieldKey,
        value: combinedAnswers,
        ...(isInitial ? { isInitial: true } : {}),
        ...(isExplanation
          ? { interactionKey: `${fieldKey}::explanation` }
          : {}),
      });
    }
    didInitRef.current = true;
  }, [dilemmaAnswers, explanations, previousAnswers]);

  useEffect(() => {
    if (!isFinished || !finishedByUserRef.current) return;
    finishedByUserRef.current = false;
    onAnswersComplete?.();
  }, [isFinished]);

  useEffect(() => {
    setCurrentDilemmaIndex(0);
    setSelectedOption(null);

    const unanswered = getUnansweredDilemmas();
    setIsFinished(unanswered.length === 0);
  }, [
    dilemmas,
    dilemmaCards,
    getUnansweredDilemmas,
    setCurrentDilemmaIndex,
    setSelectedOption,
    setIsFinished,
  ]);

  if (isFinished || unansweredDilemmas.length === 0) {
    if (onAnswersComplete) {
      return <div className="dilemma-finished" hidden />;
    }
    return (
      <div
        className="dilemma-field dilemma-finished"
        role="region"
        aria-live="polite">
        <div className="dilemma-finished-content">
          <div className="dilemma-intro">
            <Heading level={2}>Gemaakte keuzes</Heading>
            <Paragraph>Bekijk en wijzig waar nodig de antwoorden.</Paragraph>
          </div>

          <div className="dilemma-actions">
            <button
              className="dilemma-back-button"
              onClick={(e) => (e.preventDefault(), goBackToDilemmas())}
              type="button"
              aria-label="Ga terug naar dilemma's">
              Terug
            </button>
          </div>

          <div className="dilemma-summary">
            {dilemmaCards
              .filter((dilemma) => dilemmaAnswers[dilemma.id])
              .map((dilemma) => {
                const answer = dilemmaAnswers[dilemma.id] || '';

                return (
                  <div key={dilemma.id} className="dilemma-summary-item">
                    <div className="dilemma-summary-content">
                      <div className="dilemma-summary-option">
                        <button
                          type="button"
                          className={`dilemma-summary-btn ${
                            answer === 'a' ? 'active' : ''
                          }`}
                          aria-pressed={answer === 'a'}
                          onClick={(e) => (
                            e.preventDefault(),
                            handleAnswerChange(dilemma.id, 'a')
                          )}
                          aria-label={`Kies optie A: ${dilemma.a.title}`}>
                          <figure className="dilemma-option-image">
                            <img src={dilemma.a.image} alt={dilemma.a.title} />
                          </figure>
                          <div className="dilemma-option-content">
                            <Heading level={3} appearance="utrecht-heading-4">
                              {dilemma.a.title}
                            </Heading>
                            <Paragraph>{dilemma.a.description}</Paragraph>
                          </div>
                        </button>
                      </div>

                      <div className="dilemma-summary-option">
                        <button
                          type="button"
                          className={`dilemma-summary-btn ${
                            answer === 'b' ? 'active' : ''
                          }`}
                          aria-pressed={answer === 'b'}
                          onClick={(e) => (
                            e.preventDefault(),
                            handleAnswerChange(dilemma.id, 'b')
                          )}
                          aria-label={`Kies optie B: ${dilemma.b.title}`}>
                          <figure className="dilemma-option-image">
                            <img src={dilemma.b.image} alt={dilemma.b.title} />
                          </figure>
                          <div className="dilemma-option-content">
                            <Heading level={3} appearance="utrecht-heading-4">
                              {dilemma.b.title}
                            </Heading>
                            <Paragraph>{dilemma.b.description}</Paragraph>
                          </div>
                        </button>
                      </div>
                    </div>

                    <div className="dilemma-summary-explanation">
                      <textarea
                        id={`explanation-${dilemma.id}`}
                        placeholder="Voeg een korte uitleg (niet verplicht) toe..."
                        value={explanations[dilemma.id] || ''}
                        onChange={(e) =>
                          handleExplanationChange(dilemma.id, e.target.value)
                        }
                        rows={3}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    );
  }

  const currentIndex = dilemmaCards.length - unansweredDilemmas.length;
  if (!currentDilemma) return null;

  return (
    <div
      className={`dilemma-field ${infofieldExplanation ? '--explanation' : ''}`}
      role="region"
      aria-label="Dilemma keuze"
      data-required={required}>
      <div className="dilemma-intro">
        <Heading
          level={2}
          id={`${instanceId}-dilemma-titel-${currentDilemma.id}`}
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(title || '') }}
        />
        <div
          className="dilemma-progress"
          role="status"
          aria-label={`Stap ${currentIndex + 1} van ${dilemmas.length}`}>
          <span aria-hidden="true">
            {currentIndex + 1} van {dilemmas.length}
          </span>
        </div>
      </div>

      {/* ponytail: de twee opties delen al een name en zijn dus één radiogroep —
          je wisselt ertussen met de pijltjestoetsen, niet met Tab. Alleen was dat
          nergens aangekondigd: zonder groep hoor je "keuze A" zonder de vraag en
          zonder "1 van 2". Vandaar de expliciete radiogroup met de vraag als naam. */}
      <div
        className="dilemma-options"
        role="radiogroup"
        aria-labelledby={`${instanceId}-dilemma-titel-${currentDilemma.id}`}>
        <span className="dilemma-label" aria-hidden="true">
          <span>OF</span>
        </span>

        <div
          className={`dilemma-option osc-clickable-image-anchor${
            previousAnswers[currentDilemma.id] === 'a'
              ? ' --previous-awnser'
              : ''
          }`}>
          <input
            type="radio"
            id={`option-${currentDilemma.id}-a`}
            name={`dilemma-option-${currentDilemma.id}`}
            value="a"
            checked={
              selectedOption === 'a' ||
              (!selectedOption && previousAnswers[currentDilemma.id] === 'a')
            }
            aria-invalid={
              required &&
              submitted &&
              !selectedOption &&
              !previousAnswers[currentDilemma.id]
                ? 'true'
                : undefined
            }
            onChange={() => handleOptionSelect('a')}
            onClick={() => handleOptionSelect('a')}
            aria-labelledby={`option-${currentDilemma.id}-a-title`}
            aria-describedby={
              currentDilemma.a.description
                ? `option-${currentDilemma.id}-a-description`
                : undefined
            }
          />
          <label htmlFor={`option-${currentDilemma.id}-a`}>
            <span className="dilemma-option-image">
              <img src={currentDilemma.a.image} alt={currentDilemma.a.title} />
            </span>
            <span className="dilemma-option-content">
              <span
                id={`option-${currentDilemma.id}-a-title`}
                className="utrecht-heading-4"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(currentDilemma.a.title),
                }}
              />
              <span
                id={`option-${currentDilemma.id}-a-description`}
                className="utrecht-paragraph"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(currentDilemma.a.description),
                }}
              />
            </span>
          </label>
          <ClickableImage
            clickable={imageClickable}
            src={currentDilemma.a.image}
            alt={currentDilemma.a.title}
            variant="trigger"
          />
        </div>

        <div
          className={`dilemma-option osc-clickable-image-anchor${
            previousAnswers[currentDilemma.id] === 'b'
              ? ' --previous-awnser'
              : ''
          }`}>
          <input
            type="radio"
            id={`option-${currentDilemma.id}-b`}
            name={`dilemma-option-${currentDilemma.id}`}
            value="b"
            checked={
              selectedOption === 'b' ||
              (!selectedOption && previousAnswers[currentDilemma.id] === 'b')
            }
            aria-invalid={
              required &&
              submitted &&
              !selectedOption &&
              !previousAnswers[currentDilemma.id]
                ? 'true'
                : undefined
            }
            onChange={() => handleOptionSelect('b')}
            onClick={() => handleOptionSelect('b')}
            aria-labelledby={`option-${currentDilemma.id}-b-title`}
            aria-describedby={
              currentDilemma.b.description
                ? `option-${currentDilemma.id}-b-description`
                : undefined
            }
          />
          <label htmlFor={`option-${currentDilemma.id}-b`}>
            <span className="dilemma-option-image">
              <img src={currentDilemma.b.image} alt={currentDilemma.b.title} />
            </span>
            <span className="dilemma-option-content">
              <span
                id={`option-${currentDilemma.id}-b-title`}
                className="utrecht-heading-4"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(currentDilemma.b.title),
                }}
              />
              <span
                id={`option-${currentDilemma.id}-b-description`}
                className="utrecht-paragraph"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(currentDilemma.b.description),
                }}
              />
            </span>
          </label>
          <ClickableImage
            clickable={imageClickable}
            src={currentDilemma.b.image}
            alt={currentDilemma.b.title}
            variant="trigger"
          />
        </div>
      </div>

      {required &&
        submitted &&
        !selectedOption &&
        !previousAnswers[currentDilemma.id] && (
          <p role="alert" className="sr-only">
            Maak een keuze voordat je verder gaat.
          </p>
        )}

      <div className="dilemma-actions">
        <button
          className="dilemma-skip-button"
          onClick={(e) => (e.preventDefault(), handleSkip())}
          disabled={required}
          type="button"
          aria-label="Dit dilemma overslaan">
          <span>Overslaan</span>
        </button>

        {showInfo && (
          <button
            className="more-info-btn dilemma-info-button"
            onClick={(e) => (e.preventDefault(), setInfoDialog(true))}
            type="button"
            aria-expanded={infoDialog}
            aria-controls={`${instanceId}-dilemma-info-panel`}
            aria-label="Meer informatie over deze vraag">
            <span aria-hidden="true">Info</span>
          </button>
        )}

        <div className="dilemma-navigation-buttons">
          <button
            className="dilemma-back-button"
            onClick={(e) => (e.preventDefault(), moveToPrevious())}
            disabled={!canGoBack()}
            type="button"
            aria-label="Ga terug naar vorige vraag">
            Terug
          </button>

          <button
            className="dilemma-next-button"
            onClick={(e) => (e.preventDefault(), handleNextClick())}
            disabled={
              !(
                selectedOption ||
                previousAnswers[currentDilemma.id] === 'a' ||
                previousAnswers[currentDilemma.id] === 'b'
              )
            }
            type="button">
            <span className="sr-only">Volgende</span>
          </button>
        </div>
      </div>

      {showExplanationDialog && (
        <div
          className="explanation-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${instanceId}-explanation-dialog-title`}>
          <div className="explanation-dialog-content">
            <Heading level={3} id={`${instanceId}-explanation-dialog-title`}>
              Korte uitleg
            </Heading>
            <Paragraph>Zodat we beter begrijpen wat belangrijk is.</Paragraph>
            <textarea
              autoFocus
              placeholder="Ik maak deze keuze, omdat..."
              rows={5}
              value={explanations[currentDilemma.id] || ''}
              onChange={(e) =>
                handleExplanationChange(currentDilemma.id, e.target.value)
              }
            />
            <Button
              appearance="primary-action-button"
              onClick={handleExplanationComplete}>
              Antwoord verzenden
            </Button>
            <Button
              appearance="secondary-action-button"
              onClick={() => (
                handleExplanationComplete(),
                handleExplanationChange(currentDilemma.id, '')
              )}>
              Overslaan
            </Button>
          </div>
        </div>
      )}

      {showInfo && (
        <div
          id={`${instanceId}-dilemma-info-panel`}
          className="info-card dilemma-info-field"
          aria-hidden={infoDialog ? 'false' : 'true'}
          {...(!infoDialog ? { inert: 'true' as any } : {})}
          onClick={() => setInfoDialog(false)}>
          <div
            className="info-card-container"
            onClick={(e) => e.stopPropagation()}>
            <Paragraph
              dangerouslySetInnerHTML={{
                __html: sanitizeHtml(currentDilemma?.infoField || ''),
              }}
            />
            <button
              className="utrecht-button utrecht-button--primary-action"
              type="button"
              onClick={(e) => (e.preventDefault(), setInfoDialog(false))}>
              Snap ik
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
export { DilemmaField };
export default DilemmaField;
