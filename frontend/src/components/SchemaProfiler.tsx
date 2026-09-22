import React, { useMemo } from 'react';
import { Database } from 'lucide-react';
import type { StreamRecord, FieldProfile } from '../types';

interface SchemaProfilerProps {
  records: StreamRecord[];
  mode: string;
}

export const SchemaProfiler: React.FC<SchemaProfilerProps> = ({ records, mode }) => {
  const profiles = useMemo((): FieldProfile[] => {
    if (!records || records.length === 0) return [];

    const fieldMap: Record<string, {
      values: any[];
      nulls: number;
    }> = {};

    records.forEach(r => {
      Object.keys(r).forEach(k => {
        if (!k.startsWith('_')) {
          if (!fieldMap[k]) fieldMap[k] = { values: [], nulls: 0 };
          const val = r[k];
          if (val === null || val === undefined) {
            fieldMap[k].nulls++;
          } else {
            fieldMap[k].values.push(val);
          }
        }
      });
    });

    return Object.entries(fieldMap).map(([fieldName, data]) => {
      const nonNulls = data.values;
      const total = nonNulls.length + data.nulls;
      const sampleVal = nonNulls.length > 0 ? nonNulls[nonNulls.length - 1] : null;
      
      let inferredType: 'number' | 'string' | 'boolean' | 'object' | 'null' = 'null';
      if (nonNulls.length > 0) {
        const t = typeof sampleVal;
        if (t === 'number') inferredType = 'number';
        else if (t === 'boolean') inferredType = 'boolean';
        else if (t === 'object') inferredType = 'object';
        else inferredType = 'string';
      }

      let min: number | undefined;
      let max: number | undefined;
      let avg: number | undefined;

      if (inferredType === 'number' && nonNulls.length > 0) {
        const nums = nonNulls.map(Number).filter(n => !isNaN(n));
        if (nums.length > 0) {
          min = Math.min(...nums);
          max = Math.max(...nums);
          avg = nums.reduce((a, b) => a + b, 0) / nums.length;
        }
      }

      return {
        name: fieldName,
        type: inferredType,
        count: total,
        nullCount: data.nulls,
        nullPct: total > 0 ? (data.nulls / total) * 100 : 0,
        min,
        max,
        avg,
        lastValue: sampleVal,
        sparkline: inferredType === 'number' ? nonNulls.slice(-20).map(Number) : [],
      };
    });
  }, [records]);

  return (
    <div className="bw-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div className="bw-card-header">
        <div className="bw-card-title">
          <Database size={15} />
          <span>INFERRED SCHEMA & DATA PROFILING</span>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            [MODE: {mode.toUpperCase()} // {profiles.length} FIELDS INFERRED]
          </span>
        </div>
      </div>

      <div style={{ overflowX: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 6 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.75rem' }}>
          <thead>
            <tr style={{ backgroundColor: 'var(--bg-surface)', borderBottom: '1px solid var(--border-muted)' }}>
              <th style={{ padding: '0.55rem 0.75rem' }}>FIELD NAME</th>
              <th style={{ padding: '0.55rem 0.75rem' }}>DATA TYPE</th>
              <th style={{ padding: '0.55rem 0.75rem' }}>NULL COUNT (%)</th>
              <th style={{ padding: '0.55rem 0.75rem' }}>MIN</th>
              <th style={{ padding: '0.55rem 0.75rem' }}>MAX</th>
              <th style={{ padding: '0.55rem 0.75rem' }}>MEAN (AVG)</th>
              <th style={{ padding: '0.55rem 0.75rem' }}>LAST SAMPLE</th>
            </tr>
          </thead>
          <tbody>
            {profiles.map(p => (
              <tr key={p.name} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td className="mono" style={{ padding: '0.5rem 0.75rem', fontWeight: 700 }}>
                  {p.name}
                </td>
                <td style={{ padding: '0.5rem 0.75rem' }}>
                  <span className="bw-badge bw-badge-outline mono" style={{ fontSize: '0.65rem' }}>
                    {p.type.toUpperCase()}
                  </span>
                </td>
                <td className="mono" style={{ padding: '0.5rem 0.75rem' }}>
                  {p.nullCount} ({p.nullPct.toFixed(1)}%)
                </td>
                <td className="mono" style={{ padding: '0.5rem 0.75rem' }}>
                  {p.min !== undefined ? p.min.toFixed(2) : '--'}
                </td>
                <td className="mono" style={{ padding: '0.5rem 0.75rem' }}>
                  {p.max !== undefined ? p.max.toFixed(2) : '--'}
                </td>
                <td className="mono" style={{ padding: '0.5rem 0.75rem' }}>
                  {p.avg !== undefined ? p.avg.toFixed(2) : '--'}
                </td>
                <td className="mono" style={{ padding: '0.5rem 0.75rem', color: 'var(--text-secondary)' }}>
                  {p.lastValue !== null && p.lastValue !== undefined ? String(p.lastValue) : 'null'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
