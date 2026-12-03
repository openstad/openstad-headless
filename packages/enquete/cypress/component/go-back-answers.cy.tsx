import React from 'react';

import { Enquete, EnqueteWidgetProps } from '../../src/enquete';

const emptyMatrix = { rows: [], columns: [] };

const dilemmaItem = {
  key: '',
  trigger: '1',
  fieldKey: 'richting',
  title: 'Kies je richting',
  description: '',
  questionType: 'dilemma',
  fieldRequired: false,
  options: [
    { trigger: 'd1', titles: [{ key: 'Parkeren', key_b: 'Groen' }] },
    { trigger: 'd2', titles: [{ key: 'Bus', key_b: 'Fiets' }] },
  ],
  matrix: emptyMatrix,
};

const swipeItem = {
  key: '',
  trigger: '2',
  fieldKey: 'stellingen',
  title: 'Stellingen',
  description: '',
  questionType: 'swipe',
  fieldRequired: false,
  options: [
    { trigger: 's1', titles: [{ key: 'Meer groen in de wijk' }] },
    { trigger: 's2', titles: [{ key: 'Minder autos in de wijk' }] },
  ],
  matrix: emptyMatrix,
};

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

const mountEnquete = (items: Array<Record<string, unknown>>) => {
  cy.intercept('POST', '**/api/project/1/submission*', {
    statusCode: 200,
    body: { id: 1 },
  }).as('submit');
  cy.viewport(900, 900);
  cy.mount(
    <div className="openstad">
      <Enquete
        {...({
          api: { url: 'http://localhost:31410' },
          projectId: '1',
          widgetId: 301,
          title: 'Vragenlijst',
          displayTitle: false,
          formVisibility: 'always',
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

const formButton = (label: string) =>
  cy.contains('.osc-enquete-item-content button[type="submit"]', label);

const goToNextPageAndSubmit = () => {
  formButton('2').click();
  cy.contains('Over het park').should('be.visible');
  formButton('Versturen').click();
};

const submittedData = () =>
  cy.wait('@submit').then(({ request }) => {
    const body =
      typeof request.body === 'string'
        ? JSON.parse(request.body)
        : request.body;
    return body.submittedData;
  });

describe('Enquete answers after going back', () => {
  it('keeps the last dilemma answer after going back from the summary', () => {
    mountEnquete([dilemmaItem, paginationItem, infoItem]);
    chooseDilemma('d1', 'a');
    chooseDilemma('d2', 'b');
    cy.contains('h2', 'Gemaakte keuzes').should('be.visible');

    cy.get('.dilemma-finished .dilemma-back-button').click();
    cy.get('#option-d2-b').should('be.checked');
    goToNextPageAndSubmit();

    submittedData().then((data) => {
      expect(data.richting).to.deep.equal([
        { dilemmaId: 'd1', answer: 'a', title: 'Parkeren', explanation: '' },
        { dilemmaId: 'd2', answer: 'b', title: 'Fiets', explanation: '' },
      ]);
    });
  });

  it('keeps an earlier dilemma answer after going back to that card', () => {
    mountEnquete([dilemmaItem, paginationItem, infoItem]);
    chooseDilemma('d1', 'a');
    cy.get('#option-d2-a').should('exist');

    cy.get(
      '.dilemma-field .dilemma-navigation-buttons .dilemma-back-button'
    ).click();
    cy.get('#option-d1-a').should('be.checked');
    goToNextPageAndSubmit();

    submittedData().then((data) => {
      expect(data.richting).to.deep.include({
        dilemmaId: 'd1',
        answer: 'a',
        title: 'Parkeren',
        explanation: '',
      });
    });
  });

  it('keeps the last statement answer after going back from the summary', () => {
    mountEnquete([swipeItem, paginationItem, infoItem]);
    cy.get('.swipe-btn-like').click();
    cy.get('.swipe-card--animating').should('not.exist');
    cy.get('.swipe-btn-pass').click();
    cy.contains('h2', 'Gemaakte keuzes').should('be.visible');

    cy.get('.swipe-back-button').first().click();
    cy.get('.swipe-btn-pass').should('have.class', '--previous-awnser');
    goToNextPageAndSubmit();

    submittedData().then((data) => {
      expect(data.stellingen).to.deep.equal([
        {
          cardId: 's1',
          answer: 'Eens',
          title: 'Meer groen in de wijk',
          explanation: '',
        },
        {
          cardId: 's2',
          answer: 'Oneens',
          title: 'Minder autos in de wijk',
          explanation: '',
        },
      ]);
    });
  });
});
