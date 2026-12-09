# =============================================================================
# AYTU+ self-hosted TTS API — Docker image
#   - Node engine (MMS kk/uz, NO Python) + Python piper (ALL voices)
#   - voices are downloaded at BUILD time for instant cold starts
#
# Build:  docker build -t aytu-tts https://github.com/emixor/aytu.git#main:selfhost
# Run:    docker run -p 3031:3031 aytu-tts
# =============================================================================
FROM node:22-bookworm-slim

# python for the piper engine
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# node engine
COPY package.json server.mjs worker.py voices.json ./
RUN npm install --no-audit --no-fund --loglevel=error

# python engine (piper-tts)
RUN python3 -m venv pyvenv \
  && ./pyvenv/bin/pip install --no-cache-dir --quiet --upgrade pip \
  && ./pyvenv/bin/pip install --no-cache-dir --quiet piper-tts onnxruntime numpy

# preload voices at build time (fast cold starts)
# override with: --build-arg PRELOAD_VOICES=all
ARG PRELOAD_VOICES=kk-issai,kk-mms,uz-mms,ru-irina
ENV PRELOAD_VOICES=${PRELOAD_VOICES}
RUN mkdir -p voices/kk voices/uz voices/ru \
  && python3 - <<'EOF'
import json, urllib.request, os
m = json.load(open('voices.json'))
want = set(os.environ.get('PRELOAD_VOICES', '').split(','))
for v in m['voices']:
    if want and 'all' not in want and v['id'] not in want:
        continue
    for f in v['files']:
        dest = os.path.join('voices', f['path'])
        if os.path.exists(dest) and os.path.getsize(dest) == f['size']:
            continue
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        for src in f['sources']:
            try:
                print('downloading', f['path'], '…', flush=True)
                urllib.request.urlretrieve(src['url'], dest)
                break
            except Exception as e:
                print('  failed:', e, flush=True)
EOF

ENV PORT=3031
EXPOSE 3031
CMD ["node", "server.mjs"]
