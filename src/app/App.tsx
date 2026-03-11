import React, { useState, useEffect } from 'react';
import {
  SignalParams,
  SpectrumData,
  SampleData,
  TimeSignalPoint,
} from './signal-types';
import { SpectrumChart } from './components/SpectrumChart';
import { SamplesChart } from './components/SamplesChart';
import { SamplesTable } from './components/SamplesTable';
import { TimeSignalChart } from './components/TimeSignalChart';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { RadioGroup, RadioGroupItem } from './components/ui/radio-group';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { Alert, AlertDescription } from './components/ui/alert';
import { Activity, TrendingUp, List, Zap, CheckCircle2 } from 'lucide-react';

export default function App() {
  // Input state
  const [expression, setExpression] = useState('sin(2*pi*1000*t)');
  const [timeUnit, setTimeUnit] = useState<'seconds' | 'milliseconds'>('seconds');
  const [fMin, setFMin] = useState('0');
  const [fMax, setFMax] = useState('5000');
  const [fs, setFs] = useState('8000');
  const [prefilter, setPrefilter] = useState<'none' | 'ideal' | 'practical'>('none');

  // Results state
  const [continuousSpectrum, setContinuousSpectrum] = useState<SpectrumData[] | null>(null);
  const [sampledSpectrum, setSampledSpectrum] = useState<SpectrumData[] | null>(null);
  const [samples, setSamples] = useState<SampleData[] | null>(null);
  const [alternateFsValues, setAlternateFsValues] = useState<number[] | null>(null);
  const [nyquistResult, setNyquistResult] = useState<{
    satisfied: boolean;
    currentFs: number;
    fMax: number;
    minimumFs: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timeSignal, setTimeSignal] = useState<TimeSignalPoint[] | null>(null);

  const API_BASE = '/api';

  // Auto-update spectra when fMin or fMax changes
  useEffect(() => {
    handlePlotSpectra();
  }, [fMin, fMax]);

  async function postJson<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      let message = `Request failed with status ${res.status}`;
      try {
        const data = await res.json();
        if (data && typeof data.detail === 'string') {
          message = data.detail;
        }
      } catch {
        // ignore
      }
      throw new Error(message);
    }

    return res.json() as Promise<T>;
  }

  const getParams = (): SignalParams => ({
    expression,
    timeUnit,
    fMin: parseFloat(fMin) || 0,
    fMax: parseFloat(fMax) || 5000,
    fs: parseFloat(fs) || 8000,
    prefilter,
  });

  const handlePlotSpectra = async () => {
    setError(null);
    const params = getParams();

    try {
      const data = await postJson<{ continuousSpectrum: SpectrumData[]; sampledSpectrum: SpectrumData[] }>('/spectra', params);
      setContinuousSpectrum(data.continuousSpectrum);
      setSampledSpectrum(data.sampledSpectrum);
      // Lấy thêm tín hiệu thời gian liên tục từ backend để vẽ x(t)
      const tsData = await postJson<{ timeSignal: TimeSignalPoint[] }>('/time-signal', params);
      setTimeSignal(tsData.timeSignal);
    } catch (err) {
      setError('Error computing spectra: ' + (err as Error).message);
    }
  };

  const handleShowSamples = async () => {
    setError(null);
    const params = getParams();

    try {
      const data = await postJson<{ samples: SampleData[] }>('/samples', params);
      setSamples(data.samples);
    } catch (err) {
      setError('Error computing samples: ' + (err as Error).message);
    }
  };

  const handleFindAlternateFs = async () => {
    setError(null);
    const params = getParams();

    try {
      const data = await postJson<{ alternateFsValues: number[] }>('/alternate-fs', params);
      setAlternateFsValues(data.alternateFsValues);
    } catch (err) {
      setError('Error finding alternate frequencies: ' + (err as Error).message);
    }
  };

  const handleCheckNyquistCondition = () => {
    setError(null);
    const params = getParams();

    try {
      const currentFs = params.fs;
      const fMax = params.fMax;
      const minimumFs = 2 * fMax; // Nyquist rate
      const satisfied = currentFs >= minimumFs;

      setNyquistResult({
        satisfied,
        currentFs,
        fMax,
        minimumFs,
      });
    } catch (err) {
      setError('Error checking Nyquist condition: ' + (err as Error).message);
    }
  };

  const handleReset = () => {
    setExpression('sin(2*pi*1000*t)');
    setTimeUnit('seconds');
    setFMin('0');
    setFMax('5000');
    setFs('8000');
    setPrefilter('none');
    setContinuousSpectrum(null);
    setSampledSpectrum(null);
    setSamples(null);
    setAlternateFsValues(null);
    setNyquistResult(null);
    setTimeSignal(null);
    setError(null);
  };
    
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl mb-2">Signal Sampling and Spectrum Analyzer</h1>
          <p className="text-gray-600">
            Analyze continuous and discrete-time signals, compute amplitude spectra, and explore aliasing effects.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Input Panel */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Input Parameters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Expression Input */}
              <div className="space-y-2">
                <Label htmlFor="expression">Signal Expression x(t)</Label>
                <Input
                  id="expression"
                  value={expression}
                  onChange={(e) => setExpression(e.target.value)}
                  placeholder="sin(2*pi*1000*t)"
                />
                <p className="text-xs text-gray-500">
                  Use: t, pi, e, sin, cos, tan, exp, sqrt, etc.
                </p>
              </div>

              {/* Time Unit */}
              <div className="space-y-2">
                <Label>Time Unit</Label>
                <RadioGroup value={timeUnit} onValueChange={(v) => setTimeUnit(v as any)}>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="seconds" id="seconds" />
                    <Label htmlFor="seconds" className="font-normal">seconds (s)</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="milliseconds" id="milliseconds" />
                    <Label htmlFor="milliseconds" className="font-normal">milliseconds (ms)</Label>
                  </div>
                </RadioGroup>
              </div>

              {/* Frequency Range */}
              <div className="space-y-2">
                <Label>Frequency Range (Hz)</Label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label htmlFor="fmin" className="text-xs text-gray-500">f_min</Label>
                    <Input
                      id="fmin"
                      type="number"
                      value={fMin}
                      onChange={(e) => setFMin(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="fmax" className="text-xs text-gray-500">f_max</Label>
                    <Input
                      id="fmax"
                      type="number"
                      value={fMax}
                      onChange={(e) => setFMax(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Sampling Frequency */}
              <div className="space-y-2">
                <Label htmlFor="fs">Sampling Frequency f_s (Hz)</Label>
                <Input
                  id="fs"
                  type="number"
                  value={fs}
                  onChange={(e) => setFs(e.target.value)}
                />
              </div>

              {/* Prefilter */}
              <div className="space-y-2">
                <Label>Prefilter Type</Label>
                <RadioGroup value={prefilter} onValueChange={(v) => setPrefilter(v as any)}>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="none" id="none" />
                    <Label htmlFor="none" className="font-normal">No prefilter</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="ideal" id="ideal" />
                    <Label htmlFor="ideal" className="font-normal">Ideal LPF fc = fs/2</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="practical" id="practical" />
                    <Label htmlFor="practical" className="font-normal">Practical LPF fc = fs/2</Label>
                  </div>
                </RadioGroup>
              </div>

              {/* Buttons */}
              <div className="space-y-2 pt-4">
                <Button onClick={handlePlotSpectra} className="w-full" variant="default">
                  <TrendingUp className="mr-2 h-4 w-4" />
                  Plot Spectra
                </Button>
                <Button onClick={handleShowSamples} className="w-full" variant="default">
                  <List className="mr-2 h-4 w-4" />
                  Show Samples x[n]
                </Button>
                <Button onClick={handleFindAlternateFs} className="w-full" variant="default">
                  <Zap className="mr-2 h-4 w-4" />
                  Find Other fs with Same x[n]
                </Button>
                <Button onClick={handleCheckNyquistCondition} className="w-full" variant="default">
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Check Nyquist Condition
                </Button>
                <Button onClick={handleReset} className="w-full" variant="outline">
                  Clear / Reset
                </Button>
              </div>

              {/* Error Display */}
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {/* Alternate fs Display */}
              {alternateFsValues && alternateFsValues.length > 0 && (
                <Alert>
                  <AlertDescription>
                    <div className="space-y-2">
                      <p className="font-semibold">Alternative Sampling Frequencies:</p>
                      <ul className="list-disc list-inside space-y-1">
                        {alternateFsValues.map((f, idx) => (
                          <li key={idx}>{f.toFixed(2)} Hz</li>
                        ))}
                      </ul>
                    </div>
                  </AlertDescription>
                </Alert>
              )}
              {alternateFsValues && alternateFsValues.length === 0 && (
                <Alert>
                  <AlertDescription>
                    No alternative sampling frequencies found for this signal.
                  </AlertDescription>
                </Alert>
              )}

              {/* Nyquist Condition Display */}
              {nyquistResult && (
                <Alert variant={nyquistResult.satisfied ? "default" : "destructive"}>
                  <AlertDescription>
                    <div className="space-y-2">
                      <p className="font-semibold">
                        {nyquistResult.satisfied ? '✓ Nyquist Condition Satisfied' : '✗ Nyquist Condition NOT Satisfied'}
                      </p>
                      <div className="text-sm space-y-1">
                        <p>Maximum Signal Frequency (f_max): <strong>{nyquistResult.fMax.toFixed(2)} Hz</strong></p>
                        <p>Current Sampling Frequency (f_s): <strong>{nyquistResult.currentFs.toFixed(2)} Hz</strong></p>
                        <p>Minimum Required f_s (Nyquist Rate): <strong>{nyquistResult.minimumFs.toFixed(2)} Hz</strong></p>
                        {!nyquistResult.satisfied && (
                          <p className="mt-2 text-red-600">
                            ⚠️ Increase sampling frequency to at least {nyquistResult.minimumFs.toFixed(2)} Hz to avoid aliasing and properly reconstruct the signal.
                          </p>
                        )}
                        {nyquistResult.satisfied && (
                          <p className="mt-2 text-green-600">
                            ✓ Signal can be perfectly reconstructed from samples.
                          </p>
                        )}
                      </div>
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          {/* Results Panel */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Analysis Results</CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="spectrum" className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="spectrum">
                    <Activity className="mr-2 h-4 w-4" />
                    Spectrum
                  </TabsTrigger>
                  <TabsTrigger value="time">
                    <Activity className="mr-2 h-4 w-4" />
                    Time Signal
                  </TabsTrigger>
                  <TabsTrigger value="samples">
                    <List className="mr-2 h-4 w-4" />
                    Samples
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="spectrum" className="mt-4">
                  <div className="h-[600px]">
                    {(continuousSpectrum || sampledSpectrum) ? (
                      <SpectrumChart
                        continuousSpectrum={continuousSpectrum || undefined}
                        sampledSpectrum={sampledSpectrum || undefined}
                        fMin={parseFloat(fMin)}
                        fMax={parseFloat(fMax)}
                        title="Amplitude Spectrum: Before and After Sampling"
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full text-gray-400">
                        <div className="text-center">
                          <Activity className="h-16 w-16 mx-auto mb-4 opacity-20" />
                          <p>Click "Plot Spectra" to view amplitude spectrum</p>
                        </div>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="time" className="mt-4">
                  <div className="h-[600px]">
                    {timeSignal ? (
                      <TimeSignalChart timeSignal={timeSignal} />
                    ) : (
                      <div className="flex items-center justify-center h-full text-gray-400">
                        <div className="text-center">
                          <Activity className="h-16 w-16 mx-auto mb-4 opacity-20" />
                          <p>Click "Plot Spectra" to view x(t) in time domain</p>
                        </div>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="samples" className="mt-4">
                  <div className="space-y-4">
                    {/* Samples Chart */}
                    <div className="h-[300px]">
                      {samples ? (
                        <SamplesChart samples={samples} />
                      ) : (
                        <div className="flex items-center justify-center h-full text-gray-400">
                          <div className="text-center">
                            <List className="h-12 w-12 mx-auto mb-2 opacity-20" />
                            <p>Click "Show Samples x[n]" to view samples</p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Samples Table */}
                    {samples && (
                      <div className="h-[280px]">
                        <h3 className="mb-2">Sample Values</h3>
                        <SamplesTable samples={samples} />
                      </div>
                    )}
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
