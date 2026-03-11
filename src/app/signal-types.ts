export interface SignalParams {
  expression: string;
  timeUnit: 'seconds' | 'milliseconds';
  fMin: number;
  fMax: number;
  fs: number;
  prefilter: 'none' | 'ideal' | 'practical';
}

export interface SpectrumData {
  frequency: number;
  amplitude: number;
  isImag?: boolean;
}

export interface SampleData {
  n: number;
  value: number;
  time: number;
}

export interface TimeSignalPoint {
  t: number;
  x: number;
}

