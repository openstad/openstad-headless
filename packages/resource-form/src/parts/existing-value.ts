type ExistingValueField = {
  fieldKey: string;
  type?: string;
  multiple?: boolean;
};

export function getExistingValue(field: ExistingValueField, resource: any) {
  const { fieldKey } = field;
  const multiple = !!field.multiple || field.type === 'checkbox';

  if (!!resource) {
    const value = resource[fieldKey] || null;
    const returnField =
      !value && resource.extraData
        ? resource.extraData[fieldKey] || null
        : value;

    if (!!returnField) {
      return returnField;
    }

    if (fieldKey.startsWith('tags[') && resource.tags) {
      const tagType = fieldKey.substring(5, fieldKey.length - 1);

      const filteredTags = resource.tags
        ?.filter((tag) => tag.type === tagType)
        .map((tag) => String(tag.id));

      return multiple
        ? filteredTags
        : filteredTags.length > 0
          ? filteredTags[0]
          : undefined;
    }

    if (fieldKey === 'status' && resource.statuses) {
      const firstStatus = resource.statuses[0];
      return firstStatus ? String(firstStatus.id) : undefined;
    }
  }
  return undefined;
}
