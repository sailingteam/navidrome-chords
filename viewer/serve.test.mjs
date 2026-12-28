import {viewer} from './serve.mjs'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const server=viewer().listen(0,'127.0.0.1')
await once(server,'listening')
try{
 const get=path=>fetch('http://127.0.0.1:'+server.address().port+path)
 assert.equal(await (await get('/healthz')).text(),'ok')
 const home=await get('/')
 assert.ok(home.headers.has('content-security-policy'))
 assert.doesNotMatch(await home.text(),/data-demo/)
 for(const path of ['/app.js','/connect.js','/style.css'])assert.equal((await get(path)).status,200)
 for(const path of ['/demo.mjs','/.env','/.git/config','/rest/ping','/manifest.json'])assert.equal((await get(path)).status,404)
 console.log('Production HTTP checks passed')
}finally{server.close()}
