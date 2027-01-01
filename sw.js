const version = "life-os-today-3";
const shell = ["./", "./index.html", "./theme.css", "./alpine.css", "./alpine.mjs", "./home.css", "./life.css", "./style.css", "./manifest.webmanifest",
  "./life.mjs", "./moments.mjs", "./garden.mjs", "./focus.mjs", "./model.mjs", "./desk-model.mjs", "./storage.mjs", "./ui.mjs", "./daily.mjs", "./toys.mjs", "./icons.mjs", "./library.mjs", "./app.js", "./prep.html",
  "./assets/space-grotesk-bold.woff2", "./assets/inter-latin.woff2", "./assets/grain.png", "./assets/objects/phone.svg", "./assets/icon-192.png", "./assets/icon-512.png", "./assets/apple-touch-icon.png"];
shell.push(...["book", "custom", "dsa", "exercise", "fire", "flag", "flower", "gem", "journal", "leaf", "ml", "paper", "plant", "project", "sleep", "task", "tent", "trophy", "water", "week"].map(id => "./assets/objects/" + id + ".webp"));
const urls = new Set(shell.map((path) => new URL(path, self.registration.scope).href));
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(shell)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith("life-os-") && key !== version).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  url.hash = "";
  const deferred = ["./garden-3d.mjs","./assets/three.mjs"];
  if (deferred.some(file=>new URL(file,self.registration.scope).href===url.href)) {
    event.respondWith(caches.open(version).then(async cache => {
      const stored=await cache.match(request);
      if(stored)return stored;
      const response=await fetch(request);
      if(response.ok)await cache.put(request,response.clone());
      return response;
    }));
    return;
  }
  if (request.mode === "navigate" && urls.has(url.href)) {
    event.respondWith(caches.open(version).then(async (cache) =>
      await cache.match(new URL("./index.html", self.registration.scope).href) || fetch(request)));
  } else if (urls.has(request.url)) {
    event.respondWith(caches.open(version).then(async (cache) => await cache.match(request) || fetch(request)));
  }
});
