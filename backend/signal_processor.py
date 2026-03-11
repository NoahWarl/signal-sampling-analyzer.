from __future__ import annotations

from dataclasses import dataclass
from typing import List, Dict, Any

import math
import re

import numpy as np
from scipy.signal import find_peaks, butter, filtfilt
from scipy.fft import fft, fftfreq, fftshift, ifft


@dataclass
class SignalParams:
  expression: str
  timeUnit: str  # 'seconds' or 'milliseconds'
  fMin: float
  fMax: float
  fs: float
  prefilter: str  # 'none' | 'ideal' | 'practical'


class SignalProcessor:
  """
  Bản Python của SignalProcessor, nhưng sử dụng đúng cách tính mà bạn gửi:
  - Dùng FFT (numpy) để trích xuất thành phần (f, A, phase)
  - Tính alias, bộ lọc ideal/thực tế
  - Trả dữ liệu phổ/samples cho frontend React.
  """

  # ---------------------------------------------------------------------------
  # 1. Phân tích biểu thức x(t) -> các thành phần tần số
  # ---------------------------------------------------------------------------

  def parse_and_extract_frequencies(self, expr_str: str, unit: str) -> List[Dict[str, float]]:
    """
    Phân tích tín hiệu bằng FFT để trích xuất các thành phần tần số (f, A, phase).
    Gần giống hàm parse_and_extract_frequencies bạn gửi.
    """
    f_sim = 20000.0  # tần số mô phỏng cao
    t_arr = np.linspace(0.0, 1.0, int(f_sim), endpoint=False)

    if unit == "ms":
      t_eval = t_arr * 1000.0
    else:
      t_eval = t_arr

    safe_dict = {
      "sin": np.sin,
      "cos": np.cos,
      "tan": np.tan,
      "pi": np.pi,
      "t": t_eval,
      "exp": np.exp,
      "sqrt": np.sqrt,
    }

    try:
      signal = eval(expr_str, {"__builtins__": None}, safe_dict)
    except Exception as exc:
      raise ValueError(f"Expression error: {exc}") from exc

    # Tính FFT
    n = len(t_arr)
    fft_val = fft(signal)
    # Lấy biên độ (Normalization)
    amp_all = np.abs(fft_val) / n
    # Tần số tương ứng
    freqs_all = fftfreq(n, d=1.0 / f_sim)

    # Chỉ xét nửa dương của phổ để tìm đỉnh (vì thực tế đối xứng)
    half_n = n // 2
    amp = amp_all[:half_n]
    freqs = freqs_all[:half_n]

    components: List[Dict[str, float]] = []

    # --- Bước 1: Kiểm tra thành phần DC (Tần số 0) ---
    # Nếu giá trị trung bình khác 0, đó là thành phần DC (ví dụ +1)
    if amp[0] > 1e-3:
        components.append({
            "f": 0.0,
            "A": float(amp[0]),
            "phase": float(np.angle(fft_val[0]))
        })

    # --- Bước 2: Tìm các đỉnh tần số khác (AC) ---
    # Dùng prominence để lọc nhiễu tốt hơn cho đa thành phần
    peaks, props = find_peaks(amp[1:], height=1e-3, distance=5)
    
    for p in peaks:
        idx = p + 1 # Bù lại vì ta slice amp[1:]
        # Nhân 2 vì phổ thực tế chia đôi năng lượng cho f âm và dương
        actual_amp = amp[idx] * 2.0 
        
        # Quy đổi tần số: Nếu unit là ms, tần số FFT bắt được là kHz
        # Ta nhân 1000 để đưa về Hz chuẩn
        f_val = freqs[idx]
        if unit == "ms":
            f_val *= 1000.0

        components.append({
            "f": float(f_val),
            "A": float(actual_amp),
            "phase": float(np.angle(fft_val[idx]))
        })

    return components

  # ---------------------------------------------------------------------------
  # 2. Alias, bộ lọc, format phương trình
  # ---------------------------------------------------------------------------

  def calculate_alias(self, f: float, fs: float) -> float:
    if f == 0.0 or fs <= 0.0:
      return 0.0
    f_alias = (f + fs / 2.0) % fs - fs / 2.0
    return abs(f_alias)

  def get_filter_gain(self, f: float, fc: float, order: int = 4) -> float:
    if f == 0.0 or fc <= 0.0:
      return 1.0
    return 1.0 / math.sqrt(1.0 + (f / fc) ** (2 * order))

  def format_eq(self, components: List[Dict[str, float]]) -> str:
    if not components:
      return "0"

    terms: List[str] = []
    for c in components:
      if c["A"] < 1e-3:
        continue

      A_str = f"{c['A']:.3f}"
      if c["f"] == 0.0:
        terms.append(f"{A_str}")
      else:
        phase = c["phase"]
        if abs(phase) <= 0.01:
          phase_str = ""
        elif phase > 0:
          phase_str = f" + {phase:.2f}"
        else:
          phase_str = f" - {abs(phase):.2f}"
        terms.append(f"{A_str}*cos(2*pi*{c['f']:.1f}t{phase_str})")

    return " + ".join(terms) if terms else "0"

  def _is_imag_component(self, phase: float) -> bool:
    """
    Xác định thành phần phổ là "ảo" (liên quan đến sin) hay "thực" (liên quan đến cos)
    dựa trên pha gần ±π/2 hay gần 0, ±π.
    """
    # Đưa phase về [-pi, pi]
    phi = (phase + math.pi) % (2.0 * math.pi) - math.pi
    # Gần ±pi/2 thì coi là thành phần ảo (sin)
    return abs(abs(phi) - math.pi / 2.0) < 0.2

  # ---------------------------------------------------------------------------
  # 3. API cho backend: samples, spectra, alternate fs
  # ---------------------------------------------------------------------------

  def _get_unit_str(self, time_unit: str) -> str:
    if time_unit.lower().startswith("ms"):
      return "ms"
    return "s"

  def sample_signal(
    self, params: SignalParams, num_samples: int = 100
  ) -> List[Dict[str, float]]:
    if params.fs <= 0:
      raise ValueError("Sampling frequency fs must be positive.")

    unit = self._get_unit_str(params.timeUnit)
    components = self.parse_and_extract_frequencies(params.expression, unit)

    T = 1.0 / params.fs
    samples: List[Dict[str, float]] = []

    for n in range(num_samples):
      t_n = n * T

      x_n = 0.0
      for c in components:
        if c["f"] == 0.0:
          x_n += c["A"]
        else:
          x_n += c["A"] * math.cos(2.0 * math.pi * c["f"] * t_n + c["phase"])

      samples.append({"n": n, "value": x_n, "time": t_n})

    return samples

  def compute_continuous_spectrum(
    self, params: SignalParams, num_points: int = 8192
  ) -> List[Dict[str, float]]:
    """
    Tính phổ biên độ "liên tục" với cả tần số âm và dương,
    từ các thành phần (f, A, phase) đã được trích ra bằng FFT.
    """
    unit = self._get_unit_str(params.timeUnit)
    components = self.parse_and_extract_frequencies(params.expression, unit)

    f_min = params.fMin
    f_max = params.fMax if params.fMax > 0 else float("inf")

    spectrum: List[Dict[str, float]] = []
    for c in components:
      f = c["f"]
      A = c["A"]
      phase = c["phase"]
      is_imag = self._is_imag_component(phase)

      if f == 0.0:
        # Thành phần DC (0 Hz) luôn thực
        if f_min <= 0.0 <= f_max:
          spectrum.append(
            {"frequency": 0.0, "amplitude": float(A), "isImag": False}
          )
      else:
        amp_half = float(A / 2.0)
        # 1. Vạch phổ dương (A/2)
        if f_min <= f <= f_max:
          spectrum.append(
            {"frequency": float(f), "amplitude": amp_half, "isImag": is_imag}
          )

        # 2. Vạch phổ âm đối xứng (A/2)
        if f_min <= -f <= f_max:
          spectrum.append(
            {"frequency": float(-f), "amplitude": amp_half, "isImag": is_imag}
          )

    # Sắp xếp lại mảng từ âm sang dương để vẽ đẹp hơn
    spectrum.sort(key=lambda x: x["frequency"])
    return spectrum

  def compute_sampled_spectrum(
    self, params: SignalParams, num_samples: int = 1024
  ) -> List[Dict[str, float]]:
    """
    Tính phổ biên độ sau khi lấy mẫu dưới dạng các bản sao lặp lại
    của phổ ban đầu quanh các bội số của f_s:
      X_s(f) = (1/T) * Σ X(f - k f_s)
    Đồng thời vẫn xét tiền lọc (ideal/practical) trước khi nhân với comb.
    """
    unit = self._get_unit_str(params.timeUnit)
    components = self.parse_and_extract_frequencies(params.expression, unit)

    fs = params.fs
    if fs <= 0:
      raise ValueError("Sampling frequency fs must be positive.")

    f_min = params.fMin
    f_max = params.fMax if params.fMax > 0 else fs
    fc = fs / 2.0

    spectrum: List[Dict[str, float]] = []

    for c in components:
      f = c["f"]
      A = c["A"]
      phase = c["phase"]
      is_imag = self._is_imag_component(phase)

      # Áp dụng prefilter trước khi nhân comb
      if params.prefilter == "none":
        A_eff = A
      elif params.prefilter == "ideal":
        if abs(f) > fc:
          continue
        A_eff = A
      elif params.prefilter == "practical":
        gain = self.get_filter_gain(abs(f), fc, order=4)
        A_eff = A * gain
      else:
        A_eff = A

      if A_eff == 0.0:
        continue

      if f == 0.0:
        # Thành phần DC tạo ra các vạch tại k*f_s
        k_min = int(math.floor(f_min / fs)) - 1
        k_max = int(math.ceil(f_max / fs)) + 1
        for k in range(k_min, k_max + 1):
          freq = k * fs
          if f_min <= freq <= f_max:
            spectrum.append(
              {"frequency": float(freq), "amplitude": float(A_eff), "isImag": False}
            )
      else:
        # Thành phần ở tần số f tạo ra các vạch tại k*f_s ± f
        # Xét cả hai nhánh: k*f_s + f và k*f_s - f.
        # Tìm khoảng k sao cho các vạch nằm trong [f_min, f_max].
        def add_line(freq: float) -> None:
          if f_min <= freq <= f_max:
            spectrum.append(
              {
                "frequency": float(freq),
                "amplitude": float(A_eff / 2.0),
                "isImag": is_imag,
              }
            )

        # k*f_s + f
        k_min_plus = int(math.floor((f_min - f) / fs)) - 1
        k_max_plus = int(math.ceil((f_max - f) / fs)) + 1
        for k in range(k_min_plus, k_max_plus + 1):
          add_line(k * fs + f)

        # k*f_s - f
        k_min_minus = int(math.floor((f_min + f) / fs)) - 1
        k_max_minus = int(math.ceil((f_max + f) / fs)) + 1
        for k in range(k_min_minus, k_max_minus + 1):
          add_line(k * fs - f)

    spectrum.sort(key=lambda x: x["frequency"])
    return spectrum

  def compute_time_signal(
    self, params: SignalParams, num_points: int = 1200
  ) -> List[Dict[str, float]]:
    """
    Giữ lại hàm cũ cho backward-compat (chỉ x(t)), sử dụng compute_time_domain nội bộ.
    """
    td = self.compute_time_domain(params, num_points=num_points)
    t = td["t"]
    x_t = td["x_t"]
    return [{"t": float(ti), "x": float(xi)} for ti, xi in zip(t, x_t)]

  def compute_time_domain(
    self, params: SignalParams, num_points: int = 1600
  ) -> Dict[str, Any]:
    """
    Tính toàn bộ dữ liệu miền thời gian cho 1 lựa chọn prefilter:
      - x(t): tín hiệu gốc
      - y(t): sau bộ lọc chống alias (none / ideal / realistic)
      - x[n]: mẫu rời rạc
      - y_a(t): tín hiệu khôi phục bằng nội suy sinc

    Thời gian vật lý luôn tính bằng giây, nhưng nếu timeUnit = 'milliseconds'
    thì trong biểu thức, biến t được hiểu là mili-giây (t_ms = 1000 * t_s).
    """
    unit = self._get_unit_str(params.timeUnit)
    fs = params.fs
    if fs <= 0:
      raise ValueError("Sampling frequency fs must be positive.")

    f_max_plot = params.fMax if params.fMax > 0 else fs

    # Chọn khoảng thời gian quan sát dựa trên f_max và f_s
    span_period = 5.0 / abs(f_max_plot) if f_max_plot != 0 else 0.02
    span_fs = 5.0 / fs
    t_span = max(span_period, span_fs, 0.02)

    t_arr = np.linspace(-t_span, t_span, num_points)
    if unit == "ms":
      t_eval = t_arr * 1000.0
    else:
      t_eval = t_arr

    safe_dict = {
      "sin": np.sin,
      "cos": np.cos,
      "tan": np.tan,
      "pi": np.pi,
      "t": t_eval,
      "exp": np.exp,
      "sqrt": np.sqrt,
    }

    try:
      x_t = eval(params.expression, {"__builtins__": None}, safe_dict)
    except Exception as exc:
      raise ValueError(f"Expression error: {exc}") from exc

    x_t = np.asarray(x_t, dtype=float)

    # --- Lọc chống alias ---
    y_t = x_t.copy()
    dt = t_arr[1] - t_arr[0]
    f_sim = 1.0 / dt

    if params.prefilter == "ideal":
      X_f = fft(x_t)
      freqs = fftfreq(len(t_arr), d=dt)
      X_f[np.abs(freqs) > fs / 2.0] = 0
      y_t = np.real(ifft(X_f))
    elif params.prefilter == "practical":
      nyq = f_sim / 2.0
      fc_norm = (fs / 2.0) / nyq
      if 0 < fc_norm < 1:
        b, a = butter(4, fc_norm, btype="low")
        y_t = filtfilt(b, a, x_t)

    # --- Lấy mẫu ---
    Ts = 1.0 / fs
    t_min, t_max = t_arr[0], t_arr[-1]
    n_min = int(math.ceil(t_min / Ts))
    n_max = int(math.floor(t_max / Ts))
    n_idx = np.arange(n_min, n_max + 1, dtype=int)
    t_n = n_idx.astype(float) * Ts

    if params.prefilter == "none":
      # Đánh giá lại biểu thức tại thời điểm mẫu
      if unit == "ms":
        t_eval_n = t_n * 1000.0
      else:
        t_eval_n = t_n
      safe_dict_n = {
        "sin": np.sin,
        "cos": np.cos,
        "tan": np.tan,
        "pi": np.pi,
        "t": t_eval_n,
        "exp": np.exp,
        "sqrt": np.sqrt,
      }
      try:
        x_n = eval(params.expression, {"__builtins__": None}, safe_dict_n)
      except Exception as exc:
        raise ValueError(f"Expression error at sample times: {exc}") from exc
      x_n = np.asarray(x_n, dtype=float)
    else:
      # Lấy mẫu từ y_t bằng nội suy
      x_n = np.interp(t_n, t_arr, y_t)

    # --- Khôi phục bằng sinc ---
    ya_t = np.zeros_like(t_arr, dtype=float)
    for i, n_val in enumerate(n_idx):
      ya_t += x_n[i] * np.sinc((t_arr - n_val * Ts) * fs)

    return {
      "t": t_arr.tolist(),
      "x_t": x_t.tolist(),
      "y_t": y_t.tolist(),
      "ya_t": ya_t.tolist(),
      "t_n": t_n.tolist(),
      "x_n": x_n.tolist(),
    }

  def extract_dominant_frequency(self, expression: str, unit: str) -> float | None:
    # Tìm tất cả các số đứng trước * t hoặc trong 2*pi*f
    patterns = [
      r"(\d+\.?\d*)\s*\*\s*t",
      r"2\s*\*\s*pi\s*\*\s*(\d+\.?\d*)",
    ]
    
    all_freqs = []
    for pattern in patterns:
      matches = re.findall(pattern, expression)
      for m in matches:
        all_freqs.append(float(m))

    if not all_freqs:
      return None
      
    # Lấy tần số lớn nhất để tính Nyquist
    max_f = max(all_freqs)
    return max_f * 1000.0 if unit == "ms" else max_f


  def suggest_alternate_sampling_frequencies(
    self, params: SignalParams
  ) -> List[float]:
    unit = self._get_unit_str(params.timeUnit)
    freq = self.extract_dominant_frequency(params.expression, unit)
    if not freq:
      return []

    suggestions: List[float] = []
    current_fs = params.fs
    if current_fs <= 0:
      return suggestions

    sampled_freq = freq % current_fs

    multiplier = 0.5
    while multiplier <= 5.0:
      if abs(multiplier - 1.0) < 0.01:
        multiplier += 0.5
        continue

      new_fs = current_fs * multiplier
      if new_fs < 2 * freq:
        multiplier += 0.5
        continue

      new_sampled_freq = freq % new_fs
      if abs(new_sampled_freq - sampled_freq) < 0.1:
        suggestions.append(new_fs)

      multiplier += 0.5

    return suggestions[:5]

