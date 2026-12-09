import { Info } from 'lucide-react';
import React from 'react';

const ImportRowCount = (props: { values: any[] }) => {
  const { values } = props;

  if (!values || values.length < 1) return <></>;

  const tooltipContent = values
    .map((row) =>
      Object.keys(row)
        .map((key) => {
          const value = row[key];
          // nested columns (for example the user of a row) would show as [object Object]
          return `${key}: ${value && typeof value === 'object' ? JSON.stringify(value) : value}`;
        })
        .join(', ')
    )
    .join('\n');

  return (
    <div
      style={{
        marginBottom: '0px',
        color: 'blue',
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
      }}>
      <span>
        Import row count: <strong>{values.length}</strong>
      </span>

      <span
        title={tooltipContent}
        style={{
          verticalAlign: 'middle',
          padding: '4px',
          cursor: 'pointer',
        }}>
        <Info className="inline-block mr-2 h-5 w-5" />
      </span>
    </div>
  );
};

export default ImportRowCount;
