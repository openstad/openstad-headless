import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../db');

const tagSubquery = (ids) => `FROM resource_tags WHERE tagId IN (${ids})`;
const statusSubquery = (ids) =>
  `FROM resource_statuses WHERE statusId IN (${ids})`;

function whereSqlFor(...scopes) {
  const { where } = db.Resource.scope(...scopes)._scope;
  return db.sequelize
    .getQueryInterface()
    .queryGenerator.whereQuery(where)
    .replace(/\s+/g, ' ');
}

describe('Resource filter scopes', () => {
  it('keeps the tag filter when a status filter follows it', () => {
    const sql = whereSqlFor(
      { method: ['selectTags', ['96']] },
      { method: ['selectStatuses', ['199']] }
    );

    expect(sql).toContain(tagSubquery('96'));
    expect(sql).toContain(statusSubquery('199'));
  });

  it('keeps the status filter when a tag filter follows it', () => {
    const sql = whereSqlFor(
      { method: ['selectStatuses', ['199']] },
      { method: ['selectTags', ['96']] }
    );

    expect(sql).toContain(tagSubquery('96'));
    expect(sql).toContain(statusSubquery('199'));
  });

  it('applies include and exclude filters for tags and statuses together', () => {
    const sql = whereSqlFor(
      { method: ['selectTags', ['96']] },
      { method: ['excludeTags', ['87']] },
      { method: ['selectStatuses', ['199']] },
      { method: ['excludeStatuses', ['162']] }
    );

    expect(sql).toContain(`\`id\` IN (SELECT resourceId ${tagSubquery('96')})`);
    expect(sql).toContain(
      `\`id\` NOT IN (SELECT resourceId ${tagSubquery('87')})`
    );
    expect(sql).toContain(
      `\`id\` IN (SELECT resourceId ${statusSubquery('199')})`
    );
    expect(sql).toContain(
      `\`id\` NOT IN (SELECT resourceId ${statusSubquery('162')})`
    );
  });

  it('keeps every tag group when a status filter is added', () => {
    const sql = whereSqlFor(
      { method: ['selectTagGroups', [[96], [87, 93]]] },
      { method: ['selectStatuses', ['199']] }
    );

    expect(sql).toContain(tagSubquery('96'));
    expect(sql).toContain(tagSubquery('87, 93'));
    expect(sql).toContain(statusSubquery('199'));
  });

  it('keeps the id selection when a tag filter is added', () => {
    const sql = whereSqlFor(
      { method: ['selectIds', ['2780', '2781']] },
      { method: ['selectTags', ['96']] }
    );

    expect(sql).toContain('`id` IN (2780, 2781)');
    expect(sql).toContain(tagSubquery('96'));
  });
});
