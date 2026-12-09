var sanitize = require('sanitize-html');
const _ = require('lodash');

// Normalize unicode text by Compatibility Decomposition
// this will remove the unicode characters that are not in the ASCII range
// We also use the deburr method from lodash to remove diacritics
const normalizeUnicodeText = (text) => {
  if (!text || typeof text !== 'string') {
    return '';
  }

  // Remove 4-byte characters (emoji, supplementary Unicode planes) that MySQL utf8 cannot store
  const stripped = text.replace(
    /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g,
    ''
  );
  return _.deburr(stripped.normalize('NFKD'));
};

// Decorator for the sanitize function
// This prevents the bug where sanitize returns the string 'null' when null is passed
const sanitizeIfNotNull = (text, tags) => {
  if (text === null) {
    return null;
  }
  text = normalizeUnicodeText(text);
  return sanitize(text, tags);
};

var remoteURL = /^(?:\/\/)|(?:\w+?:\/{0,2})/;
var noTags = {
  allowedTags: [],
  allowedAttributes: [],
};
var allSafeTags = {
  allowedTags: [
    // Content sectioning
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'nav',
    'section',
    // Text content
    'article',
    'center',
    'dd',
    'div',
    'dl',
    'dt',
    'figcaption',
    'figure',
    'hr',
    'li',
    'ol',
    'p',
    'pre',
    'ul',
    // Inline text semantics
    'a',
    'b',
    'big',
    'blockquote',
    'br',
    'cite',
    'code',
    'em',
    'i',
    'mark',
    'q',
    's',
    'strike',
    'small',
    'span',
    'strong',
    'sub',
    'u',
    'var',
    // Demarcating edits
    'del',
    'ins',
    // Image and multimedia
    'audio',
    'img',
    'video',
    // Table content
    'caption',
    'col',
    'colgroup',
    'table',
    'tbody',
    'td',
    'tfoot',
    'th',
    'thead',
    'tr',
  ],
  allowedAttributes: {
    '*': [
      'align',
      'alt',
      'bgcolor',
      'center',
      'class',
      'data-*',
      'name',
      'title',
    ],
    a: ['href', 'name', 'rel', 'target'],
    img: ['height', 'src', 'width'],
  },
  // allowedClasses: {
  // 	'p': [ 'fancy', 'simple' ]
  // },
  allowedSchemes: ['http', 'https', 'ftp', 'mailto', 'tel'],
  transformTags: {
    a: function (tagName, attrs) {
      if (attrs.href && remoteURL.test(attrs.href)) {
        attrs.target = '_blank';
        attrs.rel = 'noreferrer noopener';
      }
      return { tagName: tagName, attribs: attrs };
    },
  },
};
var rawInputTags = {
  ...allSafeTags,
  allowedTags: [...allSafeTags.allowedTags, 'iframe'],
  allowedAttributes: {
    ...allSafeTags.allowedAttributes,
    '*': [...allSafeTags.allowedAttributes['*'], 'id', 'style'],
    iframe: [
      'allow',
      'allowfullscreen',
      'frameborder',
      'height',
      'loading',
      'referrerpolicy',
      'src',
      'title',
      'width',
    ],
  },
  allowedIframeDomains: ['youtube.com', 'youtube-nocookie.com', 'vimeo.com'],
  exclusiveFilter: function (frame) {
    return frame.tag === 'iframe' && !frame.attribs.src;
  },
};

module.exports = {
  title: function (text) {
    // TODO: de replace is natuurlijk belachelijk, maar ik heb nergens een combi kunnen vinden waarin sanatize en nunjucks dit fatsoenlijk oplossen. Ik denk dat de weergaven van title naar |safe moeten, want ze zijn toch gesanatized, maar daar heb ik nu geen tijd voor
    return sanitizeIfNotNull(text, noTags).replace('&amp;', '&');
  },
  summary: function (text) {
    return sanitizeIfNotNull(text, noTags);
  },
  content: function (text) {
    return sanitizeIfNotNull(text, allSafeTags);
  },

  argument: function (text) {
    return sanitizeIfNotNull(text, noTags);
  },

  // TODO: Transform all call to these two options, instead
  //       of the content-type-named versions above.
  safeTags: function (text) {
    return sanitizeIfNotNull(text, allSafeTags);
  },
  noTags: function (text) {
    return sanitizeIfNotNull(text, noTags);
  },
  rawInput: function (text) {
    return sanitizeIfNotNull(text, rawInputTags);
  },
  // Sanitise rawInput at the root and under config.general (hoisted to the root when a widget is served).
  widgetConfigRawInput: function (config) {
    if (!config || typeof config !== 'object') return config;
    const result = { ...config };
    if (typeof result.rawInput === 'string') {
      result.rawInput = module.exports.rawInput(result.rawInput);
    }
    if (
      result.general &&
      typeof result.general === 'object' &&
      typeof result.general.rawInput === 'string'
    ) {
      result.general = {
        ...result.general,
        rawInput: module.exports.rawInput(result.general.rawInput),
      };
    }
    return result;
  },
};
