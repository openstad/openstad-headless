const { extractComponentUrl, isAllowedComponentUrl } = require('./lib');

// const styleSchema = require('../../../config/styleSchema.js').default;

module.exports = {
  extend: 'base-widget',
  options: {
    label: 'Openstad Component',
  },
  fields: {
    add: {
      componentUrl: {
        type: 'string',
        label: 'Url uit de script tag',
        help: 'Deze URL is te vinden in het tabblad "Publiceren" bij de widget in het beheergedeelte van OpenStad.',
        required: true,
      },
    },
    group: {
      general: {
        label: 'General',
        fields: ['uploadedImage'],
      },
      styling: {
        label: 'Styling',
        fields: ['imageStyles'],
      },
    },
  },
  extendMethods(self) {
    return {
      // Accepts a bare url or a pasted script tag and only stores urls on
      // the API origin (see lib.js).
      async sanitize(_super, req, input, options, extra) {
        const output = await _super(
          req,
          {
            ...input,
            componentUrl: extractComponentUrl(input && input.componentUrl),
          },
          options,
          extra
        );
        if (
          output.componentUrl &&
          !isAllowedComponentUrl(output.componentUrl, process.env.API_URL)
        ) {
          throw self.apos.error('invalid', 'componentUrl');
        }
        return output;
      },

      // Also guard widgets stored before this check existed.
      async load(_super, req, widgets) {
        await _super(req, widgets);
        for (const widget of widgets) {
          if (
            !isAllowedComponentUrl(widget.componentUrl, process.env.API_URL)
          ) {
            widget.componentUrl = '';
          }
        }
      },
    };
  },
};
