FROM node:20 AS frontend

WORKDIR /workspace

COPY package*.json ./
COPY tsconfig*.json ./
COPY vite.config.ts ./
COPY index.html ./
COPY src ./src

RUN npm install
RUN npm run build

FROM python:3.11-slim

WORKDIR /workspace

COPY backend ./backend
COPY --from=frontend /workspace/dist ./dist
COPY server.py ./server.py

RUN pip install --no-cache-dir fastapi uvicorn numpy scipy

EXPOSE 7860

CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "7860"]

