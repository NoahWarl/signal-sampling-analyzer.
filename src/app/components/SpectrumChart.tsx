import React from 'react';
import {
  ComposedChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, Bar, LabelList, Cell, Scatter,
} from 'recharts';
import type { SpectrumData } from '../signal-types';

interface SpectrumChartProps {
  continuousSpectrum?: SpectrumData[];
  sampledSpectrum?: SpectrumData[];
  title?: string;
  fMin?: number;
  fMax?: number;
}

export function SpectrumChart({
  continuousSpectrum = [],
  sampledSpectrum = [],
  title = 'Amplitude Spectrum',
  fMin,
  fMax,
}: SpectrumChartProps) {
  
  // 1. Tìm tần số cao nhất của tín hiệu gốc để làm ranh giới màu sắc
  // Ví dụ: Tín hiệu gốc có f=1000Hz, thì mọi vạch > 1000Hz hoặc < -1000Hz sẽ là màu xanh
  const originalFrequencies = continuousSpectrum.map(p => Math.abs(p.frequency));
  const maxOriginalFreq = originalFrequencies.length > 0 ? Math.max(...originalFrequencies) : 0;

  // 2. Gom nhóm dữ liệu bằng Dictionary với khóa đã làm tròn để tránh lệch float
  const freqMap: Record<string, any> = {};

  const processPoint = (p: SpectrumData, isOriginal: boolean) => {
    // Làm tròn tần số để map chính xác giữa 2 mảng (tránh lỗi 1000.00001 != 1000)
    const fKey = p.frequency.toFixed(2); 
    if (!freqMap[fKey]) {
      freqMap[fKey] = { 
        frequency: p.frequency, 
        continuous: 0, 
        sampled: 0, 
        isImag: p.isImag 
      };
    }
    if (isOriginal) freqMap[fKey].continuous = p.amplitude;
    else freqMap[fKey].sampled = p.amplitude;
  };

  continuousSpectrum.forEach(p => processPoint(p, true));
  sampledSpectrum.forEach(p => processPoint(p, false));

  // 3. Định nghĩa logic màu sắc trực quan
  const combinedData = Object.values(freqMap).map((d: any) => {
    const amplitude = Math.max(d.continuous, d.sampled);
    
    // ĐIỀU KIỆN MÀU XANH: 
    // Tần số này nằm ngoài phạm vi gốc HOẶC nó chỉ xuất hiện trong mảng sampled
    const isAliasing = Math.abs(d.frequency) > maxOriginalFreq + 0.1 || (d.continuous === 0 && d.sampled > 0);
    
    const fill = isAliasing ? '#82ca9d' : '#8884d8'; // Xanh lá cho Alias, Tím cho Gốc
    const label = d.isImag ? `j${amplitude.toFixed(2)}` : amplitude.toFixed(2);
    
    return { ...d, amplitude, fill, label };
  }).sort((a, b) => a.frequency - b.frequency);

  const frequencies = combinedData.map((d) => d.frequency);
  const domainMin = fMin ?? (frequencies.length ? Math.min(...frequencies) : 0);
  const domainMax = fMax ?? (frequencies.length ? Math.max(...frequencies) : 1);

  return (
    <div className="w-full h-full border rounded-lg p-2 bg-white">
      <h3 className="text-center font-bold mb-2 text-gray-700">{title}</h3>
      <ResponsiveContainer width="100%" height="90%">
        <ComposedChart data={combinedData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis 
            dataKey="frequency" 
            type="number" 
            allowDecimals 
            domain={[domainMin, domainMax]}
            tick={{fontSize: 12}}
          />
          <YAxis 
            tick={{fontSize: 12}}
            label={{ value: 'Amplitude', angle: -90, position: 'insideLeft', style: {textAnchor: 'middle'} }} 
          />
          <Tooltip 
            cursor={{ strokeDasharray: '3 3' }}
            contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}
          />
          <Legend 
            verticalAlign="top"
            align="right"
            payload={[
              { value: 'Phổ gốc (Baseband)', type: 'circle', color: '#8884d8' },
              { value: 'Phổ lặp lại (Aliasing/Copies)', type: 'circle', color: '#82ca9d' },
            ]} 
          />
          
          {/* Vẽ thân cây (Stem) */}
          <Bar dataKey="amplitude" barSize={2}>
            {combinedData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.fill} />
            ))}
            <LabelList 
              dataKey="label" 
              position="top" 
              style={{ fontSize: '10px', fill: '#666', fontWeight: 'bold' }} 
            />
          </Bar>

          {/* Vẽ điểm mút (Stem Head) giống plt.stem */}
          <Scatter dataKey="amplitude" fill="#374151">
             {combinedData.map((entry, index) => (
              <Cell key={`dot-${index}`} fill={entry.fill} stroke="#fff" strokeWidth={1} />
            ))}
          </Scatter>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}