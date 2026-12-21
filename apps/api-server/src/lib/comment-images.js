const { normalizeImages } = require('./resource-media-fields');

function hasCommentImages(value) {
  return normalizeImages(value).length > 0;
}

function widgetAllowsCommentImages(widgetConfig) {
  return [
    widgetConfig,
    widgetConfig?.commentsWidget,
    widgetConfig?.commentsWidget_multiple,
  ].some((config) => config?.allowCommentImages === true);
}

module.exports = { hasCommentImages, widgetAllowsCommentImages };
