import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createCache} from './cache.mjs'

const assets=new Map([['/healthz',['text/plain','ok']]])
for(const name of ['index.html','app.js','connect.js','engine.js','style.css']){
 const type=name.endsWith('html')?'text/html':name.endsWith('js')?'text/javascript':'text/css'
 assets.set('/'+name,[type,readFileSync(new URL(name,import.meta.url))])
}
export function viewer(config=process.env){
 const publicURL=config.NAVIDROME_PUBLIC_URL?.replace(/\/+$/,'')
 const cache=publicURL?createCache(publicURL,config.NAVIDROME_INTERNAL_URL,config.CACHE_DIR,config.LIBRARY_KEY_FILE):null
 const server=createServer((req,res)=>{
  if(cache&&['/api/recognition','/api/library','/api/alignment','/api/tv'].includes(req.url))return cache.handle(req,res)
  const asset=assets.get(req.url==='/'?'/index.html':req.url)
  if(!asset||!['GET','HEAD'].includes(req.method)){
   res.writeHead(404);res.end();return
  }
  res.writeHead(200,{
   'Content-Type':asset[0]+'; charset=utf-8',
   'Cache-Control':'no-store',
   'Referrer-Policy':'no-referrer',
   'X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; media-src blob:; worker-src blob:; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  })
  res.end(cache&&asset[0].startsWith('text/html')?asset[1].toString().replace('<html lang="en">','<html lang="en" data-shared>'):asset[1])
 })
 server.once('close',()=>cache?.close())
 return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
 viewer().listen(8080,process.env.HOST||'127.0.0.1')
