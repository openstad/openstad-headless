import '../../../enquete/src/enquete.scss';
import SwipeField from '../../src/swipe';

const mountWithInfo = (infoField?: string) =>
  cy.mount(
    <SwipeField
      {...({
        fieldKey: 'test',
        showButtons: true,
        cards: [{ id: '1', title: 'First card', infoField }],
      } as any)}
    />
  );

describe('<SwipeField />', () => {
  it('renders without crashing', () => {
    cy.mount(<SwipeField {...({ fieldKey: 'test' } as any)} />);
  });

  it('shows the Info button and opens the panel when the card has info', () => {
    mountWithInfo('Extra explanation');
    cy.get('.swipe-info-btn').click();
    cy.get('.info-card')
      .should('have.attr', 'aria-hidden', 'false')
      .and('contain.text', 'Extra explanation');
  });

  describe('skipChoicesSummary', () => {
    const cards = [
      { id: '1', title: 'Kaart 1' },
      { id: '2', title: 'Kaart 2' },
    ];

    const answeredValue = [
      { cardId: '1', answer: 'Eens' },
      { cardId: '2', answer: 'Oneens' },
    ];

    const mountCards = (props: Record<string, unknown>) => {
      const onAnswersComplete = cy.stub().as('onAnswersComplete');
      const onChange = cy.stub().as('onChange');
      cy.mount(
        <SwipeField
          {...({
            fieldKey: 'stellingen',
            showButtons: true,
            cards,
            onChange,
            ...(props.skipChoicesSummary ? { onAnswersComplete } : {}),
            ...props,
          } as any)}
        />
      );
    };

    const answer = (button: '.swipe-btn-like' | '.swipe-btn-pass') => {
      cy.get('.swipe-card--animating').should('not.exist');
      cy.get(button).click();
    };

    it('reports completion once after the last card', () => {
      mountCards({ skipChoicesSummary: true });
      answer('.swipe-btn-like');
      cy.get('.swipe-progress').should('contain.text', '2 van 2');
      cy.get('@onAnswersComplete').should('not.have.been.called');
      answer('.swipe-btn-pass');
      cy.get('@onAnswersComplete').should('have.been.calledOnce');
      cy.contains('h2', 'Gemaakte keuzes').should('not.exist');
      cy.get('.swipe-finished').should('exist').and('not.be.visible');
    });

    it('shows the summary after the last card when the setting is off', () => {
      mountCards({ skipChoicesSummary: false });
      answer('.swipe-btn-like');
      cy.get('.swipe-progress').should('contain.text', '2 van 2');
      answer('.swipe-btn-pass');
      cy.contains('h2', 'Gemaakte keuzes').should('be.visible');
    });

    it('reopens the last card with its answer and keeps every answer in the value', () => {
      mountCards({
        skipChoicesSummary: true,
        overrideDefaultValue: answeredValue,
      });
      cy.get('.swipe-progress').should('contain.text', '2 van 2');
      cy.get('.swipe-btn-pass').should('have.class', '--previous-awnser');
      cy.contains('h2', 'Gemaakte keuzes').should('not.exist');
      cy.get('@onAnswersComplete').should('not.have.been.called');
      cy.get('@onChange')
        .its('lastCall.args.0.value')
        .should('deep.equal', [
          { cardId: '1', answer: 'Eens', title: 'Kaart 1', explanation: '' },
          { cardId: '2', answer: 'Oneens', title: 'Kaart 2', explanation: '' },
        ]);

      answer('.swipe-btn-pass');
      cy.get('@onAnswersComplete').should('have.been.calledOnce');
    });

    it('shows the summary for an answered field when the setting is off', () => {
      mountCards({
        skipChoicesSummary: false,
        overrideDefaultValue: answeredValue,
      });
      cy.contains('h2', 'Gemaakte keuzes').should('be.visible');
    });

    it('reports completion only after the explanation dialog closes', () => {
      mountCards({
        skipChoicesSummary: true,
        cards: [{ id: '1', title: 'Kaart 1', explanationRequired: true }],
      });
      answer('.swipe-btn-like');
      cy.get('.explanation-dialog').should('be.visible');
      cy.get('@onAnswersComplete').should('not.have.been.called');
      cy.contains('.explanation-dialog button', 'Overslaan').click();
      cy.get('@onAnswersComplete').should('have.been.calledOnce');
    });
  });

  [undefined, '', '   ', ' '].forEach((value) => {
    it(`renders no Info button for infoField ${JSON.stringify(value)}`, () => {
      mountWithInfo(value);
      cy.get('.swipe-skip-btn').should('exist');
      cy.get('.swipe-info-btn').should('not.exist');
      cy.get('.info-card').should('not.exist');
    });
  });
});
