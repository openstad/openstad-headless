import RangeSlider from '@openstad-headless/ui/src/form-elements/a-b-slider';
import '@utrecht/component-library-css';
import React from 'react';

import { Enquete, EnqueteWidgetProps } from '../../src/enquete';

const LONG_LABEL =
  'Nee, want ik woon niet in Stroe maar kom er wel regelmatig voor werk of familie';

const themeInputSize = (size: string) =>
  ({
    '--utrecht-checkbox-size': size,
    '--utrecht-radio-button-size': size,
  }) as React.CSSProperties;

const option = (trigger: string, key: string) => ({
  trigger,
  titles: [{ key, defaultValue: false, isOtherOption: false }],
});

const question = (
  trigger: string,
  questionType: string,
  extra: Record<string, unknown> = {}
) => ({
  key: '',
  trigger,
  fieldKey: `${questionType}Field`,
  title: `Vraag ${trigger}`,
  description: '',
  questionType,
  fieldRequired: false,
  options: [option('0', 'Ja'), option('1', LONG_LABEL)],
  matrix: { rows: [], columns: [] },
  ...extra,
});

const config = {
  api: { url: 'http://localhost:31410' },
  projectId: '1',
  widgetId: 300,
  title: 'Vragenlijst',
  displayTitle: false,
  formVisibility: 'always',
  items: [
    question('1', 'multiple'),
    question('2', 'multiplechoice'),
    question('3', 'matrix', {
      options: [],
      matrix: {
        rows: [{ trigger: '1', text: 'Speeltuin' }],
        columns: [
          { trigger: '1', text: 'Eens' },
          { trigger: '2', text: LONG_LABEL },
        ],
      },
    }),
  ],
} as unknown as EnqueteWidgetProps;

const expectOptionInputSizes = (expected: string[]) =>
  cy.get('.--label-grid > .utrecht-form-field__input').should(($inputs) => {
    const sizes = $inputs.toArray().map((input) => {
      const { width, height } = input.getBoundingClientRect();
      return `${Math.round(width)}x${Math.round(height)}`;
    });
    expect(sizes).to.deep.equal(expected);
  });

describe('option input shape next to a long label', () => {
  beforeEach(() => {
    cy.viewport(375, 900);
  });

  ['24px', '32px'].forEach((size) => {
    const square = `${parseInt(size, 10)}x${parseInt(size, 10)}`;

    it(`keeps enquete checkboxes, radio buttons and matrix cells square at ${size}`, () => {
      cy.mount(
        <div className="openstad" style={themeInputSize(size)}>
          <Enquete {...config} />
        </div>
      );
      expectOptionInputSizes(Array(6).fill(square));
    });

    it(`keeps the skip checkbox of an a-b slider square at ${size}`, () => {
      cy.mount(
        <div className="openstad" style={themeInputSize(size)}>
          <RangeSlider
            title="Wat vind je belangrijker?"
            fieldKey="ab"
            labelA="Groen"
            labelB="Parkeren"
            titleA=""
            titleB=""
            imageA=""
            imageB=""
            skipQuestion={true}
            skipQuestionLabel={LONG_LABEL}
            onChange={() => {}}
          />
        </div>
      );
      expectOptionInputSizes([square]);
    });
  });
});
