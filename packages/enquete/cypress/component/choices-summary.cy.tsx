import React from 'react';

import { Enquete, EnqueteWidgetProps } from '../../src/enquete';

const emptyMatrix = { rows: [], columns: [] };

const dilemmaItem = (overrides: Record<string, unknown> = {}) => ({
  key: '',
  trigger: '1',
  fieldKey: 'richting',
  title: 'Kies je richting',
  description: '',
  questionType: 'dilemma',
  skipChoicesSummary: true,
  fieldRequired: false,
  options: [
    { trigger: 'd1', titles: [{ key: 'Parkeren', key_b: 'Groen' }] },
    { trigger: 'd2', titles: [{ key: 'Bus', key_b: 'Fiets' }] },
  ],
  matrix: emptyMatrix,
  ...overrides,
});

const swipeItem = (overrides: Record<string, unknown> = {}) => ({
  key: '',
  trigger: '2',
  fieldKey: 'stellingen',
  title: 'Stellingen',
  description: '',
  questionType: 'swipe',
  skipChoicesSummary: true,
  fieldRequired: false,
  options: [
    { trigger: 's1', titles: [{ key: 'Meer groen in de wijk' }] },
    { trigger: 's2', titles: [{ key: 'Minder autos in de wijk' }] },
  ],
  matrix: emptyMatrix,
  ...overrides,
});

const paginationItem = {
  key: '',
  trigger: '3',
  title: '',
  questionType: 'pagination',
  options: [],
  matrix: emptyMatrix,
};

const infoItem = {
  key: '',
  trigger: '4',
  fieldKey: 'info',
  title: 'Over het park',
  description: 'Lees dit eerst.',
  questionType: 'none',
  options: [],
  matrix: emptyMatrix,
};

const textItem = {
  key: '',
  trigger: '5',
  fieldKey: 'toelichting',
  title: 'Toelichting',
  description: '',
  questionType: 'open',
  variant: 'textarea',
  fieldRequired: false,
  options: [],
  matrix: emptyMatrix,
};

const mountEnquete = (items: Array<Record<string, unknown>>) => {
  cy.viewport(900, 900);
  cy.mount(
    <div className="openstad">
      <Enquete
        {...({
          api: { url: 'http://localhost:31410' },
          projectId: '1',
          widgetId: 300,
          title: 'Jongerentool',
          displayTitle: false,
          formVisibility: 'always',
          formStyle: 'youth',
          items,
        } as unknown as EnqueteWidgetProps)}
      />
    </div>
  );
};

const chooseDilemma = (dilemmaId: string, option: 'a' | 'b') => {
  cy.get(`label[for="option-${dilemmaId}-${option}"]`).click();
  cy.get('.dilemma-next-button').click();
};

const answerSwipe = (button: '.swipe-btn-like' | '.swipe-btn-pass') => {
  cy.get('.swipe-card--animating').should('not.exist');
  cy.get(button).click();
};

const interceptSubmit = (statusCode: number) =>
  cy
    .intercept('POST', '**/api/project/1/submission*', {
      statusCode,
      body: statusCode === 200 ? { id: 1 } : { error: 'Request failed' },
    })
    .as('submit');

describe('Enquete skipChoicesSummary', () => {
  it('goes to the next page after the last dilemma and reopens the last dilemma on the way back', () => {
    mountEnquete([dilemmaItem(), paginationItem, infoItem]);

    chooseDilemma('d1', 'a');
    chooseDilemma('d2', 'b');

    cy.contains('Over het park').should('be.visible');
    cy.get('.question-type-dilemma').should('not.exist');

    cy.get('.osc-prev-button:visible').first().click();
    cy.get('#option-d2-b').should('be.checked');
    cy.contains('h2', 'Gemaakte keuzes').should('not.exist');

    cy.get('.dilemma-next-button').click();
    cy.contains('Over het park').should('be.visible');
  });

  it('submits the enquete after the last dilemma on the submit page', () => {
    interceptSubmit(200);
    mountEnquete([dilemmaItem()]);

    chooseDilemma('d1', 'a');
    chooseDilemma('d2', 'b');

    cy.wait('@submit').then(({ request }) => {
      const body = JSON.stringify(request.body);
      expect(body).to.include('"dilemmaId":"d1","answer":"a"');
      expect(body).to.include('"dilemmaId":"d2","answer":"b"');
    });
  });

  it('keeps the submit button when submitting fails', () => {
    interceptSubmit(500);
    mountEnquete([dilemmaItem()]);

    chooseDilemma('d1', 'a');
    chooseDilemma('d2', 'b');

    cy.wait('@submit');
    cy.contains('h2', 'Gemaakte keuzes').should('not.exist');
    cy.contains('button', 'Versturen').should('be.visible');
  });

  it('stays on the page when another question follows the dilemma', () => {
    mountEnquete([dilemmaItem(), textItem, paginationItem, infoItem]);

    chooseDilemma('d1', 'a');
    chooseDilemma('d2', 'b');

    cy.contains('h2', 'Gemaakte keuzes').should('be.visible');
    cy.contains('Toelichting').should('be.visible');
    cy.contains('Over het park').should('not.exist');
  });

  it('shows the summary when the setting is off', () => {
    mountEnquete([
      dilemmaItem({ skipChoicesSummary: false }),
      paginationItem,
      infoItem,
    ]);

    chooseDilemma('d1', 'a');
    chooseDilemma('d2', 'b');

    cy.contains('h2', 'Gemaakte keuzes').should('be.visible');
    cy.contains('Over het park').should('not.exist');
  });

  it('goes to the next page after the last statement', () => {
    mountEnquete([swipeItem(), paginationItem, infoItem]);

    answerSwipe('.swipe-btn-like');
    answerSwipe('.swipe-btn-pass');

    cy.contains('Over het park').should('be.visible');
    cy.get('.question-type-swipe').should('not.exist');
  });

  it('submits the enquete after the last statement on the submit page', () => {
    interceptSubmit(200);
    mountEnquete([swipeItem()]);

    answerSwipe('.swipe-btn-like');
    answerSwipe('.swipe-btn-pass');

    cy.wait('@submit').then(({ request }) => {
      const body = JSON.stringify(request.body);
      expect(body).to.include('"cardId":"s1","answer":"Eens"');
      expect(body).to.include('"cardId":"s2","answer":"Oneens"');
    });
  });
});
