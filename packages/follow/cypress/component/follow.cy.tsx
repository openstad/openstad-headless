import { Follow } from '../../src/follow';

describe('<Follow />', () => {
  it('renders without crashing', () => {
    cy.mount(<Follow {...({} as any)} />);
  });
});
