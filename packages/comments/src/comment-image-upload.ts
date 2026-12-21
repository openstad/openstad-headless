import type { BaseProps } from '@openstad-headless/types';
import type { ImageUploadProps } from '@openstad-headless/ui/src/form-elements/image-upload';

export const COMMENT_IMAGE_ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
];
export const COMMENT_IMAGE_MAX_UPLOAD_SIZE_MB = 10;

type CommentImageWidgetProps = Pick<BaseProps, 'api' | 'projectId'> & {
  imageUrl?: string;
};

export type CommentImageUploadField = ImageUploadProps &
  CommentImageWidgetProps & {
    type: 'imageUpload';
  };

export function commentImageUploadField(
  widgetProps: CommentImageWidgetProps
): CommentImageUploadField {
  return {
    type: 'imageUpload',
    fieldKey: 'images',
    title: 'Afbeelding toevoegen (niet verplicht)',
    multiple: false,
    allowedTypes: COMMENT_IMAGE_ALLOWED_TYPES,
    maxUploadSizeMB: COMMENT_IMAGE_MAX_UPLOAD_SIZE_MB,
    imageUrl: widgetProps.imageUrl,
    api: widgetProps.api,
    projectId: widgetProps.projectId,
  };
}
