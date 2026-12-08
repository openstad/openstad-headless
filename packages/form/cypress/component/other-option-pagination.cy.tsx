import { useState } from 'react';

import Form from '../../src/form';

const fields = [
  {
    type: 'checkbox',
    title: 'Wat spreekt u aan?',
    fieldKey: 'meest',
    choices: [
      {
        value: 'Hofstee',
        label: 'Hofstee',
        isOtherOption: true,
        trigger: '0',
      },
      { value: 'School', label: 'School', trigger: '1' },
    ],
  },
  {
    type: 'radiobox',
    title: 'Leeftijd',
    fieldKey: 'leeftijd',
    choices: [
      { value: 'Jong', label: 'Jong', trigger: '0' },
      { value: 'Anders', label: 'Anders', isOtherOption: true, trigger: '1' },
    ],
  },
  {
    type: 'select',
    title: 'Wijk',
    fieldKey: 'wijk',
    choices: [
      { value: 'Noord', label: 'Noord', trigger: '0' },
      { value: 'Elders', label: 'Elders', isOtherOption: true, trigger: '1' },
    ],
  },
  { type: 'pagination', fieldKey: 'pag1' },
  {
    type: 'text',
    title: 'Vraag twee',
    fieldKey: 'vraag2',
    variant: 'text input',
  },
];

function PaginatedForm() {
  const [page, setPage] = useState(0);
  return (
    <div className="osc">
      <div className="osc-enquete-item-content">
        <Form
          {...({
            fields,
            submitHandler: () => {},
            submitText: 'Versturen',
            prevPageText: 'Vorige',
            nextPageText: 'Volgende',
            title: '',
            currentPage: page,
            setCurrentPage: setPage,
            totalPages: 2,
            pageFieldStartPositions: [0, 4],
            pageFieldEndPositions: [3, 5],
          } as any)}
        />
      </div>
    </div>
  );
}

describe('Form pagination: other-option text', () => {
  it('keeps the other-option text of checkbox, radio and select after going back', () => {
    cy.mount(<PaginatedForm />);
    cy.get('input[name="meest"][value="Hofstee"]').click({ force: true });
    cy.get('[name="meest_0_other"]').type('Toelichting checkbox');
    cy.get('input[name="leeftijd"][value="Anders"]').click({ force: true });
    cy.get('[name="leeftijd_1_other"]').type('Toelichting radio');
    cy.get('select[name="wijk"]').select('Elders');
    cy.get('[name="wijk_1_other"]').type('Toelichting select');

    cy.contains('button', 'Volgende').click();
    cy.get('[name="vraag2"]').should('exist');
    cy.contains('button', 'Vorige').click();

    cy.get('input[name="meest"][value="Hofstee"]').should('be.checked');
    cy.get('[name="meest_0_other"]').should(
      'have.value',
      'Toelichting checkbox'
    );
    cy.get('[name="leeftijd_1_other"]').should(
      'have.value',
      'Toelichting radio'
    );
    cy.get('[name="wijk_1_other"]').should('have.value', 'Toelichting select');
  });

  it('clears the other-option text when the option is unchecked', () => {
    cy.mount(<PaginatedForm />);
    cy.get('input[name="meest"][value="Hofstee"]').click({ force: true });
    cy.get('[name="meest_0_other"]').type('Weg ermee');
    cy.get('input[name="meest"][value="Hofstee"]').click({ force: true });
    cy.contains('button', 'Volgende').click();
    cy.contains('button', 'Vorige').click();
    cy.get('input[name="meest"][value="Hofstee"]').click({ force: true });
    cy.get('[name="meest_0_other"]').should('have.value', '');
  });
});
