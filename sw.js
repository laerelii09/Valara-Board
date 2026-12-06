var CACHE="valara-board-v4";
var ASSETS=[
  "./",
  "./index.html",
  "./style.css?v=4",
  "./app.js?v=4",
  "./manifest.json",
  "./logo.png",
  "./fonts/fonts.css?v=3",
  "./fonts/baloo-2-600-latin.woff2",
  "./fonts/baloo-2-600-latin-ext.woff2",
  "./fonts/dm-sans-400-latin.woff2",
  "./fonts/dm-sans-400-latin-ext.woff2",
  "./vendor/react.production.min.js",
  "./vendor/react-dom.production.min.js",
  "./vendor/htm.umd.js",
  "./icons/favicon-32.png",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install",function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      return c.addAll(ASSETS.map(function(url){
        return new Request(url,{cache:"reload"});
      }));
    }).then(function(){return self.skipWaiting()})
  );
});

self.addEventListener("activate",function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){return k!==CACHE}).map(function(k){return caches.delete(k)}));
    }).then(function(){return self.clients.claim()})
  );
});

self.addEventListener("fetch",function(e){
  if(e.request.method!=="GET")return;
  var url=new URL(e.request.url);
  if(url.origin!==self.location.origin)return;
  if(url.pathname.endsWith("/sw.js"))return;

  if(e.request.mode==="navigate"){
    e.respondWith(
      fetch(e.request).then(function(res){
        if(res&&res.status===200&&res.type==="basic"){
          var copy=res.clone();
          caches.open(CACHE).then(function(c){return c.put("./index.html",copy)}).catch(function(){});
        }
        return res;
      }).catch(function(){
        return caches.match("./index.html").then(function(hit){
          return hit||caches.match("./")||new Response("Offline",{status:503,statusText:"Offline",headers:{"Content-Type":"text/plain;charset=utf-8"}});
        });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then(function(hit){
      if(hit)return hit;
      return fetch(e.request).then(function(res){
        if(res&&res.status===200&&res.type==="basic"){
          var copy=res.clone();
          caches.open(CACHE).then(function(c){return c.put(e.request,copy)}).catch(function(){});
        }
        return res;
      }).catch(function(){
        return new Response("",{status:503,statusText:"Offline"});
      });
    })
  );
});
