@echo off
cd /d "%~dp0"
start "" "http://localhost:5183"
node -e "const http=require('http'),fs=require('fs'),p=require('path'),m={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};http.createServer((q,r)=>{let f=p.join(__dirname,(q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]));if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':m[p.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(5183,()=>console.log('ShapeLab 3D running at http://localhost:5183'))"
