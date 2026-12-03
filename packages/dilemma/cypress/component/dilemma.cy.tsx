import '../../../enquete/src/enquete.scss';
import DilemmaField from '../../src/dilemma';

const option = { title: 'Option', description: 'Description', image: '' };

const mountWithInfo = (infoField: string) =>
  cy.mount(
    <DilemmaField
      {...({
        fieldKey: 'dilemma',
        title: 'Dilemma',
        dilemmas: [
          {
            id: '1',
            title: 'First dilemma',
            infoField,
            a: option,
            b: option,
          },
        ],
      } as any)}
    />
  );

describe('<DilemmaField />', () => {
  it('renders without crashing', () => {
    cy.mount(<DilemmaField {...({} as any)} />);
  });

  describe('with image-only extra info', () => {
    it('still shows the Info button', () => {
      mountWithInfo('<p><img src="x.png" alt="Plan"></p>');
      cy.get('.dilemma-info-button').should('exist');
    });
  });

  describe('with extra info', () => {
    beforeEach(() => mountWithInfo('<p>Extra explanation</p>'));

    it('shows the panel after clicking Info', () => {
      cy.get('.dilemma-info-field').should('have.attr', 'aria-hidden', 'true');
      cy.get('.dilemma-info-button').click();
      cy.get('.dilemma-info-field')
        .should('have.attr', 'aria-hidden', 'false')
        .and('have.css', 'opacity', '1')
        .and('contain.text', 'Extra explanation');
    });

    it('closes the panel with "Snap ik"', () => {
      cy.get('.dilemma-info-button').click();
      cy.contains('.dilemma-info-field button', 'Snap ik').click();
      cy.get('.dilemma-info-field').should('have.attr', 'aria-hidden', 'true');
    });

    it('closes the panel on overlay click but not on card click', () => {
      cy.get('.dilemma-info-button').click();
      cy.get('.dilemma-info-field .info-card-container p').first().click();
      cy.get('.dilemma-info-field').should('have.attr', 'aria-hidden', 'false');
      cy.get('.dilemma-info-field').click('topLeft', { force: true });
      cy.get('.dilemma-info-field').should('have.attr', 'aria-hidden', 'true');
    });
  });

  describe('skipChoicesSummary', () => {
    const dilemmas = [
      {
        id: '1',
        a: { title: 'Parkeren', description: '', image: '' },
        b: { title: 'Groen', description: '', image: '' },
      },
      {
        id: '2',
        a: { title: 'Bus', description: '', image: '' },
        b: { title: 'Fiets', description: '', image: '' },
      },
    ];

    const answeredValue = [
      { dilemmaId: '1', answer: 'a' },
      { dilemmaId: '2', answer: 'b' },
    ];

    const mountDilemmas = (props: Record<string, unknown>) => {
      const onAnswersComplete = cy.stub().as('onAnswersComplete');
      const onChange = cy.stub().as('onChange');
      cy.mount(
        <DilemmaField
          {...({
            fieldKey: 'dilemma',
            title: 'Dilemma',
            dilemmas,
            onChange,
            ...(props.skipChoicesSummary ? { onAnswersComplete } : {}),
            ...props,
          } as any)}
        />
      );
    };

    const choose = (dilemmaId: string, option: 'a' | 'b') => {
      cy.get(`label[for="option-${dilemmaId}-${option}"]`).click();
      cy.get('.dilemma-next-button').click();
    };

    it('reports completion once after the last dilemma', () => {
      mountDilemmas({ skipChoicesSummary: true });
      choose('1', 'a');
      cy.get('@onAnswersComplete').should('not.have.been.called');
      choose('2', 'b');
      cy.get('@onAnswersComplete').should('have.been.calledOnce');
      cy.contains('h2', 'Gemaakte keuzes').should('not.exist');
      cy.get('.dilemma-finished').should('exist').and('not.be.visible');
    });

    it('shows the summary after the last dilemma when the setting is off', () => {
      mountDilemmas({ skipChoicesSummary: false });
      choose('1', 'a');
      choose('2', 'b');
      cy.contains('h2', 'Gemaakte keuzes').should('be.visible');
    });

    it('reopens the last dilemma with its answer and keeps every answer in the value', () => {
      mountDilemmas({
        skipChoicesSummary: true,
        overrideDefaultValue: answeredValue,
      });
      cy.get('#option-2-b').should('be.checked');
      cy.contains('h2', 'Gemaakte keuzes').should('not.exist');
      cy.get('@onAnswersComplete').should('not.have.been.called');
      cy.get('@onChange')
        .its('lastCall.args.0.value')
        .should('deep.equal', [
          { dilemmaId: '1', answer: 'a', title: 'Parkeren', explanation: '' },
          { dilemmaId: '2', answer: 'b', title: 'Fiets', explanation: '' },
        ]);

      cy.get('.dilemma-next-button').click();
      cy.get('@onAnswersComplete').should('have.been.calledOnce');
    });

    it('shows the summary for an answered field when the setting is off', () => {
      mountDilemmas({
        skipChoicesSummary: false,
        overrideDefaultValue: answeredValue,
      });
      cy.contains('h2', 'Gemaakte keuzes').should('be.visible');
    });
  });

  [
    ['empty string', ''],
    ['spaces', '   '],
    ['empty paragraph', '<p></p>'],
    ['paragraph with &nbsp;', '<p>&nbsp;</p>'],
    ['numeric nbsp entity', '&#160;'],
  ].forEach(([label, value]) => {
    it(`renders no Info button or panel for ${label}`, () => {
      mountWithInfo(value);
      cy.get('.dilemma-skip-button').should('exist');
      cy.get('.dilemma-info-button').should('not.exist');
      cy.get('.dilemma-info-field').should('not.exist');
    });
  });
});
