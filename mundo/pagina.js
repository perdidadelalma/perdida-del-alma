/* Puertas (ciudad / índice), filtros del índice y lo que se sube directamente a GitHub:
   - descargas nuevas: los archivos de las Releases del repositorio */
(function () {
  var $ = function (s) { return document.querySelector(s); }, $$ = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  var raiz = document.documentElement, hud = $("#hud"), b = $("#bmundo"), falla = false;
  function modo() {
    var h = location.hash.slice(1), ind = h === "indice", mun = h === "mundo" || h.indexOf("ir-") === 0;
    if (mun && falla) { location.href = "pelicula/"; return; }
    raiz.className = ind ? "m-indice" : mun && window.MUNDO ? "m-mundo" : "";
    hud.hidden = !(mun && window.MUNDO); $("#indice").inert = !ind; $("#entrada").inert = ind || mun;
    if (window.MUNDO) {
      if (mun) { window.MUNDO.entra(); if (h.indexOf("ir-") === 0) { var id = h.slice(3); window.MUNDO.aPieza(id) || window.MUNDO.viajar(id); } }
      else if (ind) window.MUNDO.para();
      else { window.MUNDO.entra(); window.MUNDO.reposo(); }
    }
    if (ind) $("#indice").focus({ preventScroll: true });
  }
  addEventListener("hashchange", modo);
  addEventListener("mundo-listo", function () { b.disabled = false; b.textContent = "Entrar en la ciudad"; modo(); });
  b.onclick = $("#amundo").onclick = function () { location.hash = "mundo"; };
  function sinMundo() { falla = true; b.hidden = true; $("#amundo").hidden = true; $$(".carpeta button").forEach(function (x) { x.hidden = true; }); if (location.hash !== "#indice") location.replace("pelicula/"); }
  var gl = null; try { gl = document.createElement("canvas").getContext("webgl2"); } catch (e) { /* sin 3D */ }
  if (!gl) sinMundo();
  else {
    var fs = document.fonts ? Promise.all(["48px PerdidaSenal", "48px PerdidaBloque", "48px Anton", "20px 'Special Elite'", "500 20px 'IBM Plex Mono'"].map(function (f) { return document.fonts.load(f, "PÉRDIDA").catch(function () {}); })) : Promise.resolve();
    Promise.race([fs, new Promise(function (r) { setTimeout(r, 3500); })]).then(function () { return import("./mundo.js?v=" + window.PDA.sello); }).catch(function (e) { console.error(e); sinMundo(); });
  }
  modo();

  /* índice */
  var filtro = "", q = "", vi = $(".vista img"), vt = $(".vista span");
  function limpia(s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function filtra() {
    var algo = false;
    $$(".grupo").forEach(function (g) {
      var n = 0;
      [].forEach.call(g.querySelectorAll(".fila"), function (f) { var ok = (!filtro || g.dataset.g === filtro) && (!q || limpia(f.textContent + " " + (f.dataset.t || "")).indexOf(limpia(q)) >= 0); f.hidden = !ok; if (ok) n++; });
      g.hidden = !n; if (n) algo = true;
    });
    $(".nada").hidden = algo;
  }
  $$(".filtros button").forEach(function (x) { x.onclick = function () { filtro = x.dataset.f; $$(".filtros button").forEach(function (y) { y.setAttribute("aria-pressed", y === x); }); filtra(); }; });
  $("#busca").oninput = function (e) { q = e.target.value.trim(); filtra(); };
  function ver(f) { if (!f) return; vi.hidden = !f.dataset.img; if (f.dataset.img) vi.src = f.dataset.img; vt.textContent = f.dataset.t || ""; }
  $(".lista").addEventListener("pointerover", function (e) { ver(e.target.closest(".fila")); });
  $(".lista").addEventListener("focusin", function (e) { ver(e.target.closest(".fila")); });
  ver($(".fila"));
  $$(".carpeta button").forEach(function (x) { x.onclick = function () { location.hash = "ir-" + x.dataset.ir; }; });

  /* lo que se publica desde GitHub */
  function fila(o) {
    var a = document.createElement("a"); a.className = "fila"; a.href = o.url; a.dataset.t = o.texto || ""; if (o.img) a.dataset.img = o.img;
    [["b", "", o.n], ["span", "t", o.t], ["span", "v", o.v], ["span", "f", o.f], ["span", "d", o.d]].forEach(function (p) { var e = document.createElement(p[0]); if (p[1]) e.className = p[1]; e.textContent = p[2] || ""; a.append(e); });
    return a;
  }
  var api = "https://api.github.com/repos/" + window.PDA.repo, json = function (r) { return r.ok ? r.json() : []; };
  fetch(api + "/releases?per_page=20").then(json).then(function (rs) {
    rs.forEach(function (r) { (r.assets || []).forEach(function (a) {
      var z = /vst/i.test(r.tag_name + r.name + a.name) ? "sonido" : "addons", g = $('.grupo[data-g="' + z + '"]');
      if (g) g.append(fila({ url: a.browser_download_url, n: a.name, t: r.name || "Descarga", v: r.tag_name, f: (r.published_at || "").slice(0, 10), d: (a.size / 1e6).toFixed(1).replace(".", ",") + " MB", texto: (r.body || "").slice(0, 300) }));
    }); }); filtra();
  }).catch(function () {});
})();
