FROM node:24-alpine
WORKDIR /app
RUN apk add --no-cache ffmpeg && mkdir /cache && chown node:node /cache
COPY viewer/index.html viewer/style.css viewer/app.js viewer/connect.js viewer/serve.mjs viewer/engine.js viewer/cache.mjs viewer/analyze.mjs viewer/library.mjs ./
COPY viewer/align.mjs ./
COPY viewer/tv.mjs ./
USER node
ENV HOST=0.0.0.0
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["node","-e","fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","serve.mjs"]
