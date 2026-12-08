export function pickOtherOptionValues(
  values: Record<string, unknown>,
  fieldKey: string
): Record<string, string> {
  const prefix = `${fieldKey}_`;
  const picked: Record<string, string> = {};
  Object.entries(values).forEach(([key, value]) => {
    if (
      key.startsWith(prefix) &&
      key.endsWith('_other') &&
      typeof value === 'string'
    ) {
      picked[key] = value;
    }
  });
  return picked;
}
