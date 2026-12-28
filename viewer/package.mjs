import {readFileSync,writeFileSync} from 'node:fs'
const file=name=>new URL(name,import.meta.url)
const read=name=>readFileSync(file(name),'utf8')
writeFileSync(file('../Navidrome-Chords.html'),read('index.html')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
 .replace('<script src="engine.js"></script>',()=>'<script>'+read('engine.js')+'</script>')
 .replace('<script src="app.js"></script>',()=>'<script>'+read('app.js')+'</script>')
 .replace('<script src="connect.js"></script>',()=>'<script>'+read('connect.js')+'</script>'))
