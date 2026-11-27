// Service worker do Sistema: deixa o app abrir sem internet.
// Página: rede primeiro (pega versão nova), cache quando offline.
// Demais arquivos do próprio site: cache primeiro, atualizando por trás.
const CACHE = "sistema-dieta-v1";

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add("./"))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((nome) => nome !== CACHE).map((nome) => caches.delete(nome))))
      .then(() => self.clients.claim()),
  );
});

async function guardar(pedido, resposta) {
  if (resposta.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(pedido, resposta.clone());
  }
  return resposta;
}

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET" || new URL(pedido.url).origin !== self.location.origin) return;

  if (pedido.mode === "navigate") {
    evento.respondWith(
      fetch(pedido)
        .then((resposta) => guardar("./", resposta))
        .catch(() => caches.match("./")),
    );
    return;
  }

  evento.respondWith(
    caches.match(pedido).then((salvo) => {
      const daRede = fetch(pedido).then((resposta) => guardar(pedido, resposta));
      if (salvo) {
        daRede.catch(() => {});
        return salvo;
      }
      return daRede;
    }),
  );
});
