/**
 * Q&A processor service.
 * Extracts questions and answers from widget items + data source (resource or submission).
 * Sanitizes user values at the source to prevent XSS in email and PDF output,
 * while keeping safe rich text formatting intact.
 */

const sanitizeHtml = require('sanitize-html');

const { escapeHtml, escapeAttr, stripHtml } = require('./pdf-service');

const SKIPPED_ANSWER = 'skipped';
const SKIPPED_LABEL = 'Overgeslagen';

// Notification data ids come from the request; only use rows of the
// notification's own project.
function inProject(row, projectId) {
  return row && String(row.projectId) === String(projectId) ? row : null;
}

function choiceLabel(id, index) {
  const number = Number(id);
  return `Keuze ${Number.isFinite(number) ? number + 1 : index + 1}`;
}

/**
 * Sanitize a user-submitted answer that may contain rich text HTML.
 * Keeps safe formatting tags, strips everything else, and normalizes
 * non-breaking spaces so no literal entities end up in emails.
 */
function sanitizeAnswerHtml(str) {
  const cleaned = String(str).replace(/&nbsp;|\u00a0/gi, ' ');
  return sanitizeHtml(cleaned, {
    allowedTags: [
      'p',
      'br',
      'strong',
      'em',
      'b',
      'i',
      'u',
      's',
      'ul',
      'ol',
      'li',
      'a',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
    ],
    allowedAttributes: { a: ['href', 'target', 'rel'] },
    transformTags: {
      h1: 'h3',
      h2: 'h4',
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
    },
  }).trim();
}

/**
 * Transform a raw answer value into a safe, display-ready string.
 * Handles: strings, JSON-encoded arrays, object arrays with URLs,
 * plain arrays, and plain objects.
 *
 * All user-submitted values are sanitized or escaped at this level so
 * that the returned string is safe to embed in HTML templates.
 */
function transformAnswer(answer, fieldKey, tags, questionType) {
  // Handle tag fields like tags[type]
  if (fieldKey.includes('[') && fieldKey.includes(']') && tags) {
    const [mainKey, subKey] = fieldKey.split(/[\[\]]/).filter(Boolean);
    if (mainKey === 'tags') {
      const filtered = tags.filter((tag) => tag.type === subKey);
      return filtered.map((tag) => escapeHtml(tag.name)).join(', ');
    }
  }

  // JSON-encoded array string
  if (
    typeof answer === 'string' &&
    answer.startsWith('[') &&
    answer.endsWith(']')
  ) {
    try {
      const parsed = JSON.parse(answer);
      if (Array.isArray(parsed)) {
        return parsed.length
          ? parsed.map((v) => escapeHtml(String(v))).join(', ')
          : '';
      }
    } catch (e) {
      // If parsing fails, fall through to plain string escaping
    }
  }

  // Array of objects with URL (uploaded images/documents)
  if (Array.isArray(answer)) {
    if (
      answer.every(
        (item) => typeof item === 'object' && item !== null && 'url' in item
      )
    ) {
      return answer
        .map((item, index) => {
          const name =
            item.name ||
            (fieldKey === 'images'
              ? `Afbeelding ${index + 1}`
              : `Document ${index + 1}`);
          return `<a href="${escapeAttr(item.url)}" target="_blank">${escapeHtml(name)}</a>`;
        })
        .join(', ');
    }

    if (questionType === 'swipe' || questionType === 'dilemma') {
      const isSwipe = questionType === 'swipe';
      return answer
        .map((item, index) => {
          const fallback = choiceLabel(
            isSwipe ? item.cardId : item.dilemmaId,
            index
          );
          const label = isSwipe ? item.title || fallback : fallback;
          const value =
            item.answer === SKIPPED_ANSWER
              ? SKIPPED_LABEL
              : isSwipe
                ? item.answer
                : item.title;
          let line = `${escapeHtml(String(label))}: ${escapeHtml(String(value || ''))}`;
          if (item.explanation) {
            line += `: ${escapeHtml(String(item.explanation))}`;
          }
          return line;
        })
        .join('<br/>');
    }

    // Plain array
    return answer.map((v) => escapeHtml(String(v))).join(', ');
  }

  // Plain object
  if (typeof answer === 'object' && answer !== null) {
    return Object.entries(answer)
      .map(
        ([key, value]) =>
          `${escapeHtml(String(key))}: ${escapeHtml(String(value))}`
      )
      .join(', ');
  }

  // Plain string (or anything else)
  if (typeof answer === 'string') {
    return sanitizeAnswerHtml(answer);
  }

  return sanitizeAnswerHtml(String(answer || ''));
}

/**
 * Build the MJML HTML table from a questions-and-answers array.
 */
function buildQAHtmlTable(questionsAndAnswers) {
  return `
    <mj-table cellpadding="5" border="1px solid black" width="100%">
      <tbody>
        ${questionsAndAnswers
          .map((qa) => {
            if (qa.section !== undefined) {
              return `
          <tr style="background-color: #f0f0f0;">
            <td style="padding: 10px; font-weight: bold; color: #000; font-size: 13px;font-family: Roboto;">${escapeHtml(qa.section)}</td>
          </tr>`;
            }
            return `
          <tr style="background-color: #f0f0f0;">
            <td style="padding: 10px; font-weight: bold; color: #000; font-size: 13px;font-family: Roboto;">${escapeHtml(qa.question)}</td>
          </tr>
          <tr style="background-color: #ffffff;">
            <td style="padding: 10px; color: #000; font-size: 13px;font-family: Roboto;">
              ${qa.answer}
              <br/>
            </td>
          </tr>`;
          })
          .join('')}
      </tbody>
    </mj-table>
  `;
}

/**
 * Process resource data into questions, answers, and HTML content.
 *
 * @param {object} instance - Notification instance
 * @param {object} db - Sequelize models
 * @returns {{ htmlContent: string, questionsAndAnswers: Array, widgetItems: Array }}
 */
async function processResourceQA(instance, db) {
  const result = { htmlContent: '', questionsAndAnswers: [], widgetItems: [] };

  const resource = inProject(
    await db.Resource.findByPk(instance.data.resourceId, {
      include: [{ model: db.Tag, attributes: ['name', 'type'] }],
    }),
    instance.projectId
  );

  const widget = resource
    ? inProject(await db.Widget.findByPk(resource.widgetId), instance.projectId)
    : instance.widgetId || null;

  if (!widget || !widget.dataValues.config || !widget.dataValues.config.items) {
    return result;
  }

  const widgetItems = widget.dataValues.config.items;
  result.widgetItems = widgetItems;

  result.questionsAndAnswers = widgetItems.map((item) => {
    if (item.type === 'none') {
      return { section: stripHtml(item.title || '') };
    }

    const question = stripHtml(item.title || item.fieldKey);
    const fieldKey = item.fieldKey;
    const rawAnswer =
      resource[fieldKey] || resource.extraData?.[fieldKey] || '';

    const answer = transformAnswer(
      rawAnswer,
      fieldKey,
      resource.tags,
      item.questionType
    );

    return { question, answer };
  });

  result.htmlContent = buildQAHtmlTable(result.questionsAndAnswers);

  return result;
}

/**
 * Process submission data into questions, answers, and HTML content.
 *
 * @param {object} instance - Notification instance
 * @param {object} db - Sequelize models
 * @returns {{ htmlContent: string, questionsAndAnswers: Array }}
 */
async function processSubmissionQA(instance, db) {
  const result = { htmlContent: '', questionsAndAnswers: [] };

  const submission = inProject(
    await db.Submission.findByPk(instance.data.submissionId),
    instance.projectId
  );

  const widget = instance.data.widgetId
    ? inProject(
        await db.Widget.findByPk(instance.data.widgetId),
        instance.projectId
      )
    : null;

  if (
    !widget ||
    !widget.dataValues.config ||
    !widget.dataValues.config.items ||
    !submission ||
    !submission.dataValues ||
    !submission.dataValues.submittedData
  ) {
    return result;
  }

  const widgetItems = widget.dataValues.config.items;
  const submittedData = submission.dataValues.submittedData;

  result.questionsAndAnswers = widgetItems.map((item) => {
    if (item.type === 'none') {
      return { section: stripHtml(item.title || '') };
    }

    const question = stripHtml(item.title || item.fieldKey);
    const fieldKey = item.fieldKey;
    const rawAnswer = submittedData[fieldKey] || '';

    const answer = transformAnswer(
      rawAnswer,
      fieldKey,
      undefined,
      item.questionType
    );

    return { question, answer };
  });

  result.htmlContent = buildQAHtmlTable(result.questionsAndAnswers);

  return result;
}

module.exports = {
  processResourceQA,
  processSubmissionQA,
  inProject,
  transformAnswer,
  buildQAHtmlTable,
};
