import React from 'react';
import type { SampleData } from '../signal-types';
import { ScrollArea } from './ui/scroll-area';

interface SamplesTableProps {
  samples: SampleData[];
}

export function SamplesTable({ samples }: SamplesTableProps) {
  return (
    <div className="w-full h-full border rounded-lg">
      <ScrollArea className="h-full">
        <table className="w-full text-sm">
          <thead className="bg-gray-100 sticky top-0">
            <tr>
              <th className="p-2 text-left border-b">n</th>
              <th className="p-2 text-left border-b">t (s)</th>
              <th className="p-2 text-left border-b">x[n]</th>
            </tr>
          </thead>
          <tbody>
            {samples.map((sample, idx) => (
              <tr key={idx} className="border-b hover:bg-gray-50">
                <td className="p-2">{sample.n}</td>
                <td className="p-2">{sample.time.toFixed(6)}</td>
                <td className="p-2">{sample.value.toFixed(6)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
    </div>
  );
}
