import React from 'react';
import ReactDOM from 'react-dom/client';

import { Follow, FollowWidgetProps } from './follow.js';

const config: FollowWidgetProps = {
  api: {
    url: import.meta.env.VITE_API_URL,
  },
  projectId: import.meta.env.VITE_PROJECT_ID || '2',
  resourceId: import.meta.env.VITE_RESOURCE_ID || '1',
  targetType: 'resource',
  login: {
    url: `${import.meta.env.VITE_API_URL}/auth/project/${
      import.meta.env.VITE_PROJECT_ID
    }/login?forceNewLogin=1&useAuth=default&redirectUri=${document.location}`,
  },
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Follow {...config} />
  </React.StrictMode>
);
