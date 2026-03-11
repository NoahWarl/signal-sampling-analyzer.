import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ScatterChart, Scatter } from 'recharts';
import type { SampleData } from '../signal-types';

interface SamplesChartProps {
  samples: SampleData[];
  title?: string;
}

export function SamplesChart({ samples, title = "Sampled Signal x[n]" }: SamplesChartProps) {
  const chartData = samples.map(s => ({
    n: s.n,
    value: s.value,
    time: s.time.toFixed(6),
  }));

  return (
    <div className="w-full h-full">
      <h3 className="text-center mb-2">{title}</h3>
      <ResponsiveContainer width="100%" height="90%">
        <ScatterChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis 
            dataKey="n" 
            label={{ value: 'Sample Index (n)', position: 'insideBottom', offset: -5 }}
          />
          <YAxis 
            label={{ value: 'x[n]', angle: -90, position: 'insideLeft' }}
          />
          <Tooltip 
            formatter={(value: any, name: string) => {
              if (name === 'value') return [Number(value).toFixed(4), 'x[n]'];
              return [value, name];
            }}
          />
          <Legend />
          <Scatter 
            name="Samples" 
            dataKey="value" 
            fill="#8884d8"
            line={{ stroke: '#8884d8', strokeWidth: 1 }}
            lineType="joint"
          />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
