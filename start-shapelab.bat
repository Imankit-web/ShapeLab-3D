@echo off
cd /d "%~dp0"
start "" "http://localhost:5183"
node -e "const http=require('http'),fs=require('fs'),p=require('path'),m={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};http.createServer((q,r)=>{const u=q.url.split('?')[0],f=p.resolve('.'+(u==='/'?'/index.html':u)),s=p.relative(process.cwd(),f).split(p.sep);if(s.some(x=>x.startsWith('.'))||p.isAbsolute(s.join(p.sep))||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':m[p.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(5183,'127.0.0.1',()=>console.log('ShapeLab 3D running at http://localhost:5183'))"
