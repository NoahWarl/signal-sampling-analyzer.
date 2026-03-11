import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import type { TimeSignalPoint } from '../signal-types';

interface TimeSignalChartProps {
  timeSignal: TimeSignalPoint[];
  title?: string;
}

export function TimeSignalChart({ timeSignal, title = 'Continuous-Time Signal x(t)' }: TimeSignalChartProps) {
  const data = timeSignal.map((p) => ({
    t: p.t,
    x: p.x,
  }));

  return (
    <div className="w-full h-full">
      <h3 className="text-center mb-2">{title}</h3>
      <ResponsiveContainer width="100%" height="90%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis
            dataKey="t"
            label={{ value: 'Time t (s)', position: 'insideBottom', offset: -5 }}
          />
          <YAxis
            label={{ value: 'x(t)', angle: -90, position: 'insideLeft' }}
          />
          <Tooltip />
          <Line
            type="monotone"
            dataKey="x"
            stroke="#2563eb"
            dot={false}
            strokeWidth={2}
            name="x(t)"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

