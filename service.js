// Servicio de AZ Home: corre dentro del servicio de TizenBrew (que sí tiene acceso a la API de Tizen)
// y le da a la página una forma de listar y abrir las apps de la TV.
var http = require('http');
var fs = require('fs');
var url = require('url');

var PORT = 8085;
var iconPaths = {};

function send(res, code, body, type) {
  res.writeHead(code, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function listApps(cb) {
  try {
    tizen.application.getAppsInfo(function (infos) {
      var out = [];
      for (var i = 0; i < infos.length; i++) {
        var a = infos[i];
        if (a.iconPath) iconPaths[a.id] = a.iconPath;
        out.push({ id: a.id, name: a.name, show: a.show, icon: !!a.iconPath });
      }
      cb(null, out);
    }, function (e) { cb(e && e.message ? e.message : 'error'); });
  } catch (e) { cb(e.message || String(e)); }
}

var server = http.createServer(function (req, res) {
  var u = url.parse(req.url, true);
  if (u.pathname === '/ping') return send(res, 200, '{"ok":true}');

  if (u.pathname === '/apps') {
    return listApps(function (err, apps) {
      if (err) return send(res, 500, JSON.stringify({ error: err }));
      send(res, 200, JSON.stringify(apps));
    });
  }

  if (u.pathname === '/launch' && u.query.id) {
    try {
      tizen.application.launch(u.query.id, function () {
        send(res, 200, '{"ok":true}');
      }, function (e) {
        send(res, 500, JSON.stringify({ error: e && e.message ? e.message : 'error' }));
      });
    } catch (e) { send(res, 500, JSON.stringify({ error: e.message || String(e) })); }
    return;
  }

  if (u.pathname === '/icon' && u.query.id) {
    var p = iconPaths[u.query.id];
    if (!p) return send(res, 404, '{}');
    p = p.replace(/^file:\/\//, '');
    fs.readFile(p, function (err, data) {
      if (err) return send(res, 404, '{}');
      var type = /\.jpe?g$/i.test(p) ? 'image/jpeg' : 'image/png';
      res.writeHead(200, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'max-age=86400' });
      res.end(data);
    });
    return;
  }

  send(res, 404, '{}');
});

server.on('error', function () { /* el puerto ya está en uso: otra copia del servicio sigue corriendo */ });
server.listen(PORT, '127.0.0.1');
