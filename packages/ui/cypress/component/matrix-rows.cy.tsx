import React from 'react';

import MatrixField from '../../src/form-elements/matrix';

const matrix = {
  rows: Array.from({ length: 12 }, (_, index) => ({
    text: `Onderwerp ${index}`,
    trigger: `${index}`,
  })),
  columns: [
    { text: 'Eens', trigger: '0' },
    { text: 'Oneens', trigger: '1' },
  ],
};

const mountMatrix = () => {
  const onChange = cy.stub().as('onChange');
  cy.mount(
    <div className="osc">
      <MatrixField
        fieldKey="tevreden"
        title="Hoe tevreden bent u?"
        matrix={matrix}
        onChange={onChange}
      />
    </div>
  );
};

const lastValue = () => cy.get('@onChange').its('lastCall.args.0.value');

describe('matrix with one answer per row and more than ten rows', () => {
  it('keeps the answer in row 10 after answering row 1', () => {
    mountMatrix();

    cy.get('#tevreden_10_0').check({ force: true });
    cy.get('#tevreden_1_1').check({ force: true });

    lastValue().should('have.members', ['10_0', '1_1']);
    cy.get('#tevreden_10_0').should('be.checked');
  });

  it('replaces only the answer of the same row', () => {
    mountMatrix();

    cy.get('#tevreden_10_0').check({ force: true });
    cy.get('#tevreden_1_0').check({ force: true });
    cy.get('#tevreden_1_1').check({ force: true });

    lastValue().should('have.members', ['10_0', '1_1']);
  });
});
