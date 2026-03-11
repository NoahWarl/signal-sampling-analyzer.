from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

try:
  # Khi chạy trong repo gốc
  from backend.main import app as api_app  # type: ignore
except Exception:
  # Dự phòng nếu cấu trúc import khác
  from backend.main import app as api_app  # type: ignore


app = FastAPI()

# Mount toàn bộ API hiện tại dưới /api
app.mount("/api", api_app)

# Serve frontend đã build (Vite) từ thư mục dist tại root "/"
app.mount("/", StaticFiles(directory="dist", html=True), name="static")

