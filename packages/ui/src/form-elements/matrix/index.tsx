import { Matrix } from '@openstad-headless/enquete/src/types/enquete-props';
import { FormValue } from '@openstad-headless/form/src/form';
import { toHtmlId } from '@openstad-headless/lib/to-html-id';
import { Spacer } from '@openstad-headless/ui/src';
import {
  AccordionProvider,
  Checkbox,
  Fieldset,
  FieldsetLegend,
  FormField,
  FormFieldDescription,
  FormLabel,
  RadioButton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from '@utrecht/component-library-react';
import React, { FC, useEffect, useRef, useState } from 'react';

import { InfoImage } from '../../infoImage';
import RteContent, { InlineParagraph } from '../../rte-formatting/rte-content';
import { FormFieldLabel } from '../form-field-label';
import { isMatrixAnswerForRow } from './matrix-answer';
import './matrix.css';

export type MatrixFieldProps = {
  title: string;
  overrideDefaultValue?: FormValue;
  description?: string;
  fieldRequired?: boolean;
  requiredWarning?: string;
  fieldKey: string;
  disabled?: boolean;
  type?: string;
  onChange?: (
    e: {
      name: string;
      value: string | Record<number, never> | [] | string[];
      isInitial?: boolean;
    },
    triggerSetLastKey?: boolean
  ) => void;
  showMoreInfo?: boolean;
  moreInfoButton?: string;
  moreInfoContent?: string;
  infoImage?: string;
  maxChoices?: string;
  randomId?: string;
  fieldInvalid?: boolean;
  matrixMultiple?: boolean;
  matrix?: Matrix;
  defaultValue?: FormValue;
  fieldOptions?: { value: string; label: string }[];
  images?: Array<{
    url: string;
    name?: string;
    imageAlt?: string;
    imageDescription?: string;
  }>;
  createImageSlider?: boolean;
  imageClickable?: boolean;
  nextPageText?: string;
  prevPageText?: string;
  rowHeaderLabel?: string;
};

const MatrixField: FC<MatrixFieldProps> = ({
  title,
  description,
  fieldRequired = false,
  fieldKey,
  onChange,
  disabled = false,
  showMoreInfo = false,
  moreInfoButton = 'Meer informatie',
  moreInfoContent = '',
  infoImage = '',
  maxChoices = '',
  randomId = '',
  fieldInvalid = false,
  matrix = {
    columns: [],
    rows: [],
  },
  matrixMultiple = false,
  overrideDefaultValue,
  images = [],
  createImageSlider = false,
  imageClickable = false,
  rowHeaderLabel = 'Onderwerp',
}) => {
  const initialValue = Array.isArray(overrideDefaultValue)
    ? (overrideDefaultValue as string[])
    : [];
  const idKey = toHtmlId(fieldKey);

  const [selectedChoices, setSelectedChoices] =
    useState<string[]>(initialValue);

  const maxChoicesNum = parseInt(maxChoices, 10) || 0;
  const maxReached =
    maxChoicesNum > 0 && selectedChoices.length >= maxChoicesNum;

  const didInitRef = useRef(false);
  useEffect(() => {
    if (onChange) {
      onChange({
        name: fieldKey,
        value: selectedChoices,
        // The first emit is the mount initialisation, not a user interaction.
        isInitial: !didInitRef.current,
      });
    }
    didInitRef.current = true;
  }, [JSON.stringify(selectedChoices)]);

  class HtmlContent extends React.Component<{ html: any }> {
    render() {
      let { html } = this.props;
      return <RteContent content={html} unwrapSingleRootDiv={true} />;
    }
  }

  const handleChoiceChange = (value: string, rowId: string): void => {
    const removeSelectedRadio =
      !matrixMultiple &&
      selectedChoices.find((choice) => isMatrixAnswerForRow(choice, rowId));
    const removeSelectedCheckbox =
      matrixMultiple && selectedChoices.includes(value);

    let newSelectedChoices = [...selectedChoices];
    if (removeSelectedRadio) {
      newSelectedChoices = newSelectedChoices.filter(
        (choice) => !isMatrixAnswerForRow(choice, rowId)
      );
      newSelectedChoices.push(value);
    } else if (removeSelectedCheckbox) {
      newSelectedChoices = newSelectedChoices.filter(
        (choice) => choice !== value
      );
    } else {
      newSelectedChoices.push(value);
    }

    setSelectedChoices(newSelectedChoices);
  };

  return (
    <div className="question">
      <Fieldset
        invalid={fieldInvalid}
        aria-describedby={fieldInvalid ? `${randomId}_error` : undefined}>
        {title && (
          <FieldsetLegend>
            <RteContent
              content={title}
              unwrapSingleRootDiv={true}
              forceInline={true}
              inlineComponent={InlineParagraph}
            />
          </FieldsetLegend>
        )}

        {description && (
          <>
            <FormFieldDescription>
              <RteContent content={description} unwrapSingleRootDiv={true} />
            </FormFieldDescription>
            <Spacer size={0.5} />
          </>
        )}

        {showMoreInfo && (
          <>
            <AccordionProvider
              sections={[
                {
                  headingLevel: 3,
                  body: <HtmlContent html={moreInfoContent} />,
                  expanded: undefined,
                  label: moreInfoButton,
                },
              ]}
            />
            <Spacer size={1.5} />
          </>
        )}

        {InfoImage({
          imageFallback: infoImage || '',
          images: images,
          createImageSlider: createImageSlider,
          addSpacer: !!infoImage,
          imageClickable: imageClickable,
        })}

        <Table
          data-columns={matrix?.columns?.length || 0}
          data-rows={matrix?.rows?.length || 0}>
          <TableHeader>
            <TableRow>
              {/* ponytail: hoekcel niet leeg laten (WCAG 1.3.1) — visueel verborgen label */}
              <TableHeaderCell key={`column--1`} scope="col">
                <span className="sr-only">{rowHeaderLabel}</span>
              </TableHeaderCell>

              {matrix?.columns?.map((column, index) => (
                <TableHeaderCell
                  key={`column-${index}`}
                  id={`${idKey}-col-${index}`}
                  scope="col">
                  <span className="column-text">{column?.text || ''}</span>
                </TableHeaderCell>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {matrix?.rows?.map((row, ri) => (
              <TableRow>
                <TableHeaderCell
                  key={`row-${ri}`}
                  id={`${idKey}-row-${ri}`}
                  scope="row">
                  <span className="row-text">{row?.text || ''}</span>
                </TableHeaderCell>

                {matrix?.columns?.map((column, ci) => {
                  const cellIndex =
                    column?.trigger && row?.trigger
                      ? `${row?.trigger}_${column?.trigger}`
                      : `${ri}_${ci}`;
                  const rowIndex = row?.trigger || ri.toString();
                  const type = matrixMultiple ? 'checkbox' : 'radio';

                  return (
                    <TableCell key={`cell-${cellIndex}`}>
                      <FormField type={type}>
                        <FormFieldLabel
                          className={`utrecht-form-field__label--${type}`}>
                          <FormLabel
                            htmlFor={`${idKey}_${cellIndex}`}
                            type={type}
                            className="--label-grid">
                            {matrixMultiple ? (
                              <>
                                <Checkbox
                                  className="utrecht-form-field__input"
                                  id={`${idKey}_${cellIndex}`}
                                  name={`${fieldKey}_${rowIndex}`}
                                  value={cellIndex}
                                  required={fieldRequired}
                                  checked={selectedChoices.includes(cellIndex)}
                                  onChange={() =>
                                    handleChoiceChange(cellIndex, rowIndex)
                                  }
                                  disabled={
                                    disabled ||
                                    (maxReached &&
                                      !selectedChoices.includes(cellIndex))
                                  }
                                  aria-labelledby={`${idKey}-row-${ri} ${idKey}-col-${ci}`}
                                />
                                <span className="cell-text" aria-hidden="true">
                                  {column?.text || ''}
                                </span>
                              </>
                            ) : (
                              <>
                                <RadioButton
                                  className="utrecht-form-field__input"
                                  id={`${idKey}_${cellIndex}`}
                                  name={`${fieldKey}_${rowIndex}`}
                                  value={cellIndex}
                                  required={fieldRequired}
                                  onChange={() =>
                                    handleChoiceChange(cellIndex, rowIndex)
                                  }
                                  disabled={disabled}
                                  checked={selectedChoices.includes(cellIndex)}
                                  aria-labelledby={`${idKey}-row-${ri} ${idKey}-col-${ci}`}
                                />
                                <span className="cell-text" aria-hidden="true">
                                  {column?.text || ''}
                                </span>
                              </>
                            )}
                          </FormLabel>
                        </FormFieldLabel>
                      </FormField>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Fieldset>
    </div>
  );
};

export default MatrixField;
