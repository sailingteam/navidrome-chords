FROM node:24-bookworm-slim
WORKDIR /app
RUN npm install --ignore-scripts --no-audit --no-fund onnxruntime-node@1.22.0
RUN node -e "fetch('https://huggingface.co/Xenova/wav2vec2-base-960h/resolve/a19f851b3d42865797e410752b4c570c871e4825/onnx/model_quantized.onnx').then(async r=>{if(!r.ok)throw Error(r.status);require('fs').writeFileSync('model.onnx',Buffer.from(await r.arrayBuffer()))})" && echo 'cd5040c147381580ed73258143dd8e0c28e800a09e74ee42ee2b3e8cb4d760a3  model.onnx' | sha256sum -c -
COPY server.mjs ./
USER node
CMD ["node","server.mjs"]
