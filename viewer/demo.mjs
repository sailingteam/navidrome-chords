import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const library=[
 {id:'1',title:'Empty Pier',artist:'Harbor Lights',album:'The Crossing',duration:192},
 {id:'2',title:'Beacon',artist:'Signal',album:'Night Lines',duration:216},
 {id:'3',title:'Tiha luka',artist:'Žuti Sat',album:'Obala',duration:148}
].map(song=>({...song,coverArt:song.id}))
const charts=['D                G\nFootsteps on the empty pier\nBm                   A\nCounting clouds that disappear\nD           G\nCoffee in a paper cup\nBm                    A\nWatch the little boats wake up',readFileSync(new URL('../examples/Signal - Beacon.txt',import.meta.url),'utf8')]
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
export function simulator(){
 let current=0
 return createServer(async(req,res)=>{
 const send=(type,body,status=200)=>{
 res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
 res.end(body)
 }
 const origin='http://127.0.0.1:'+req.socket.localPort
 if(req.headers.host!==origin.slice(7)||req.headers.origin&&req.headers.origin!==origin)return send('text/plain','Forbidden',403)
 const file={'/':'index.html','/style.css':'style.css','/app.js':'app.js','/connect.js':'connect.js','/engine.js':'engine.js'}
 if(req.url==='/')return send('text/html; charset=utf-8',readFileSync(new URL('index.html',import.meta.url),'utf8').replace('<html lang="en">','<html lang="en" data-demo>'))
 if(Object.hasOwn(file,req.url))return send(req.url.endsWith('css')?'text/css':'text/javascript',readFileSync(new URL(file[req.url],import.meta.url)))
 if(req.method!=='POST')return send('text/plain','Not found',404)
 let body=''
 for await(const chunk of req){body+=chunk;if(body.length>8192)return send('text/plain','Too large',413)}
 const p=new URLSearchParams(body)
 const reply=data=>send('application/json',JSON.stringify({'subsonic-response':{status:'ok',version:'1.16.1',openSubsonic:true,type:'simulator',...data}}))
 if(p.get('apiKey')!=='demo')return reply({status:'failed',error:{code:40,message:'Invalid demo key'}})
 const id=Number(p.get('id'))
 switch(req.url){
 case '/rest/ping':return reply({})
 case '/demo/next':current=(current+1)%(library.length+1);return reply({})
 case '/rest/getNowPlaying':return reply({nowPlaying:{entry:library[current]?[{...library[current],username:'demo',playerName:'Studio',playerId:1,minutesAgo:0}]:[]}})
 case '/rest/search3':return reply({searchResult3:{song:library.filter(s=>fold(s.title+' '+s.artist+' '+s.album).includes(fold(p.get('query')||'')))}})
 case '/rest/getLyricsBySongId':{
 const chart=charts[id-1]
 return reply({lyricsList:{structuredLyrics:chart?[{lang:'und',synced:false,line:chart.trimEnd().split(/\r?\n/).map(value=>({value}))}]:[]}})
 }
 case '/rest/getCoverArt':{
 const color=['#eb896c','#4cb8bf','#b790ef'][id-1]||'#555'
 return send('image/svg+xml',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" fill="${color}"/><circle cx="90" cy="64" r="42" fill="#ffe4b1"/><path fill="#23344b" d="M0 70L90 123 160 65V160H0Z"/><path fill="#10192b" d="M0 124L75 90 160 130V160H0Z"/></svg>`)
 }
 default:return reply({status:'failed',error:{code:70,message:'Unknown endpoint'}})
 }
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
 simulator().listen(47831,'127.0.0.1',()=>console.log('Open http://127.0.0.1:47831/ · Ctrl+C stops the simulator'))
