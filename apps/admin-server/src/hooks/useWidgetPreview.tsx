import cloneDeep from 'lodash/cloneDeep';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useWidgetConfig } from './use-widget-config';

const resetListeners = new Set<(widgetId: string) => void>();

export function resetWidgetPreview(widgetId: string | number) {
  resetListeners.forEach((listener) => listener(String(widgetId)));
}

export function subscribeWidgetPreviewReset(
  widgetId: string | number | string[] | undefined,
  onReset: () => void
) {
  const listener = (resetId: string) => {
    if (String(widgetId) === resetId) onReset();
  };
  resetListeners.add(listener);
  return () => {
    resetListeners.delete(listener);
  };
}

// Only plain alphanumeric ids are forwarded; the raw URL segment is attacker-influenced.
export function toSafePreviewWidgetId(value: unknown): string | undefined {
  const id = Array.isArray(value) ? value[0] : value;
  return typeof id === 'string' && /^[a-zA-Z0-9]+$/.test(id) ? id : undefined;
}

export function useWidgetPreview<T extends { [key: string]: any }>(
  widgetSettings: Partial<{
    [key in keyof T]: T[key];
  }>,
  idOverride?: string
): {
  previewConfig: T | undefined;
  updatePreview: (arg: T | ((prev: T | undefined) => T)) => void;
} {
  const [previewConfig, setPreviewConfig] = useState<T>();
  const { data: widget, isLoading: isLoadingWidget } =
    useWidgetConfig<T>(idOverride);
  const router = useRouter();
  const widgetId = idOverride ?? router.query.id;
  const seededWidgetIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const currentId = Array.isArray(widgetId) ? widgetId[0] : widgetId;
    if (previewConfig && seededWidgetIdRef.current === currentId) return;

    const config = widget?.config;
    if (!config) return;

    seededWidgetIdRef.current = currentId;
    setPreviewConfig({
      ...cloneDeep(config),
      showAdminHiddenPolygonStyling: true,
      ...widgetSettings,
      widgetId: toSafePreviewWidgetId(widgetId),
    });
  }, [widget?.config, widgetId, previewConfig, widgetSettings]);

  useEffect(
    () =>
      subscribeWidgetPreviewReset(widgetId, () => setPreviewConfig(undefined)),
    [widgetId]
  );

  const updatePreview = useCallback(
    (config: T | ((prev: T | undefined) => T)) => {
      setPreviewConfig(config as any);
    },
    []
  );
  return { previewConfig, updatePreview };
}
