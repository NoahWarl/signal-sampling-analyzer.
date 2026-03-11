from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List

try:
  # When running from repo root (e.g. uvicorn backend.main:app)
  from backend.signal_processor import SignalProcessor, SignalParams as SPParams  # type: ignore
except Exception:
  # When running from inside backend/ (e.g. uvicorn main:app)
  from signal_processor import SignalProcessor, SignalParams as SPParams


app = FastAPI(title="Signal Processor API")
processor = SignalProcessor()

# Allow Electron/Vite frontend to call the API without CORS issues.
app.add_middleware(
  CORSMiddleware,
  allow_origins=["*"],
  allow_credentials=False,
  allow_methods=["*"],
  allow_headers=["*"],
)


class SignalParams(BaseModel):
  expression: str
  timeUnit: str  # 'seconds' or 'milliseconds'
  fMin: float
  fMax: float
  fs: float
  prefilter: str  # 'none' | 'ideal' | 'practical'


class SpectrumPoint(BaseModel):
  frequency: float
  amplitude: float
  isImag: bool | None = None


class SamplePoint(BaseModel):
  n: int
  value: float
  time: float


class SpectraResponse(BaseModel):
  continuousSpectrum: List[SpectrumPoint]
  sampledSpectrum: List[SpectrumPoint]


class SamplesResponse(BaseModel):
  samples: List[SamplePoint]


class AlternateFsResponse(BaseModel):
  alternateFsValues: List[float]


class TimeSignalPoint(BaseModel):
  t: float
  x: float


class TimeSignalResponse(BaseModel):
  timeSignal: List[TimeSignalPoint]


@app.get("/health")
def health() -> dict:
  return {"status": "ok"}


@app.post("/spectra", response_model=SpectraResponse)
def compute_spectra(params: SignalParams) -> SpectraResponse:
  try:
    sp_params = SPParams(**params.dict())
    continuous = processor.compute_continuous_spectrum(sp_params, num_points=8192)
    sampled = processor.compute_sampled_spectrum(sp_params, num_samples=1024)
    return SpectraResponse(
      continuousSpectrum=[SpectrumPoint(**p) for p in continuous],
      sampledSpectrum=[SpectrumPoint(**p) for p in sampled],
    )
  except Exception as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/samples", response_model=SamplesResponse)
def compute_samples(params: SignalParams) -> SamplesResponse:
  try:
    sp_params = SPParams(**params.dict())
    samples = processor.sample_signal(sp_params, num_samples=100)
    return SamplesResponse(samples=[SamplePoint(**s) for s in samples])
  except Exception as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/alternate-fs", response_model=AlternateFsResponse)
def compute_alternate_fs(params: SignalParams) -> AlternateFsResponse:
  try:
    sp_params = SPParams(**params.dict())
    suggestions = processor.suggest_alternate_sampling_frequencies(sp_params)
    return AlternateFsResponse(alternateFsValues=suggestions)
  except Exception as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/time-signal", response_model=TimeSignalResponse)
def compute_time_signal(params: SignalParams) -> TimeSignalResponse:
  try:
    sp_params = SPParams(**params.dict())
    ts = processor.compute_time_signal(sp_params, num_points=1200)
    return TimeSignalResponse(timeSignal=[TimeSignalPoint(**p) for p in ts])
  except Exception as exc:
    raise HTTPException(status_code=400, detail=str(exc)) from exc

