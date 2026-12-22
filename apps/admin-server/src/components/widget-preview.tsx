import { Separator } from '@/components/ui/separator';
import { Heading } from '@/components/ui/typography';
import React, { useCallback, useContext, useEffect } from 'react';

import { SessionContext } from '../auth-context';

// Can we type config better? Or should we define types for all widgetConfigs and use them as seperate props. A.k.a. likeConifg?:LikeConfig, argConfig?: ArgConfig
type Props = {
  type: string;
  config?: any;
  projectId: string;
};

export default function WidgetPreview({ type, config, projectId }: Props) {
  const sessionData = useContext(SessionContext);

  // Widgets read the logged in user from this global. Set it directly instead of
  // through an inline script, which a Content Security Policy would block.
  useEffect(() => {
    if (!sessionData.id) return;
    (window as any).globalOpenStadUser = {
      id: sessionData.id,
      role: sessionData.role,
      jwt: sessionData.jwt,
    };
    return () => {
      delete (window as any).globalOpenStadUser;
    };
  }, [sessionData]);

  const idRef = React.useRef(Math.floor(Math.random() * 1000000));
  const randomId = idRef.current;

  const fetchWidget = useCallback(() => {
    const previewContainer = document.querySelector(
      `#widget-preview-script-holder-${randomId}`
    );

    if (previewContainer && projectId && config) {
      fetch(`/api/openstad/widget/preview?projectId=${projectId}`, {
        method: 'POST',
        headers: {
          'cache-control': 'no-cache',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          widgetType: type,
          ...config,
          showHiddenPolygonsForAdmin: true,
        }),
      })
        .then((v) => {
          if (v.ok) {
            v.text().then((script) => {
              while (previewContainer.firstChild) {
                previewContainer.removeChild(previewContainer.firstChild);
              }

              if (React) {
                // Load the widget code from a blob url instead of an inline script, so
                // the admin's Content Security Policy does not need 'unsafe-inline'.
                const sc = document.createElement('script');
                const src = URL.createObjectURL(
                  new Blob([script], { type: 'text/javascript' })
                );
                sc.setAttribute('id', `openstad-widget-script-${randomId}`);
                sc.src = src;
                sc.onload = sc.onerror = () => URL.revokeObjectURL(src);

                previewContainer?.appendChild(sc);
              }
            });
          }
        })
        .catch((e) => console.error(e));
    }
  }, [config, projectId, type, randomId]);

  useEffect(() => {
    fetchWidget();
  }, [fetchWidget]);

  return (
    <div id="widget-preview-container" className="p-6 bg-white rounded-md">
      <Heading size="xl" className="mb-4">
        Preview
      </Heading>
      <Separator className="mb-4" />
      <div id={`widget-preview-script-holder-${randomId}`}></div>
    </div>
  );
}
