import { describe, expect, test } from 'vitest';

const { loginTokenForProject } = require('./login-token');

const codeFor = (projectId) => `olc1_${projectId}_${'G'.repeat(43)}`;

describe('loginTokenForProject', () => {
  test('ignores a jwt for this project', () => {
    expect(
      loginTokenForProject(
        { openstadlogintoken: 'jwt', openstadprojectid: '4' },
        4
      )
    ).toEqual({ kind: 'ignored' });
  });

  test('ignores a jwt without a project id', () => {
    expect(loginTokenForProject({ openstadlogintoken: 'jwt' }, 4)).toEqual({
      kind: 'ignored',
    });
  });

  test('leaves a token for another project to its widget', () => {
    expect(
      loginTokenForProject(
        { openstadlogintoken: 'jwt', openstadprojectid: '5' },
        4
      )
    ).toBeNull();
  });

  test('ignores a request without a token', () => {
    expect(loginTokenForProject({}, 4)).toBeNull();
    expect(loginTokenForProject({ openstadlogintoken: '' }, 4)).toBeNull();
  });

  test('ignores a token that is not a single value', () => {
    expect(
      loginTokenForProject({ openstadlogintoken: ['jwt', 'jwt'] }, 4)
    ).toBeNull();
    expect(
      loginTokenForProject({ openstadlogintoken: { a: 'jwt' } }, 4)
    ).toBeNull();
  });

  test('takes a login code for this project', () => {
    expect(
      loginTokenForProject(
        { openstadlogintoken: codeFor(4), openstadprojectid: '4' },
        4
      )
    ).toEqual({ kind: 'code', value: codeFor(4) });
    expect(loginTokenForProject({ openstadlogintoken: codeFor(4) }, 4)).toEqual(
      { kind: 'code', value: codeFor(4) }
    );
  });

  test('leaves a login code of another project to its widget', () => {
    expect(
      loginTokenForProject(
        { openstadlogintoken: codeFor(5), openstadprojectid: '5' },
        4
      )
    ).toBeNull();
    expect(
      loginTokenForProject({ openstadlogintoken: codeFor(5) }, 4)
    ).toBeNull();
  });

  test('does not trust a project id that contradicts the code', () => {
    expect(
      loginTokenForProject(
        { openstadlogintoken: codeFor(5), openstadprojectid: '4' },
        4
      )
    ).toBeNull();
  });
});
