# Genera la copia de prueba (prueba/index.html y prueba/cobranza.html) a partir del CRM real,
# con la vista nueva de Boxy Chat y el ajuste de contraste encendidos.
import pathlib
raiz = pathlib.Path(__file__).resolve().parent.parent
V = '10'
s = (raiz / 'index.html').read_text(encoding='utf8')
s = s.replace('<head>\n', '<head>\n<base href="../">\n', 1)
s = s.replace('<title>BOXY CRM</title>', '<title>PRUEBA · BOXY CRM</title>', 1)
if 'boxy-v2.js' not in s: s = s.replace('<script src="ui-pro.js', f'<link rel="stylesheet" href="boxy-v2.css?v={V}">\n<script src="boxy-v2.js?v={V}"></script>\n<script src="boxy-ficha.js?v={V}"></script>\n<script src="contraste.js?v={V}"></script>\n<script src="ui-pro.js', 1)
s = s.replace("location.href = 'cobranza.html'", "location.href = 'prueba/cobranza.html'")
s = s.replace('<a href="cobranza.html" id="volver-cobranza"', '<a href="prueba/cobranza.html" id="volver-cobranza"')
if 'ui-v2.css' not in s: s = s.rstrip() + f'\n<link rel="stylesheet" href="ui-v2.css?v={V}">\n<script src="ui-v2.js?v={V}"></script>\n'
if 'ui-v3.css' not in s: s = s.rstrip() + f'\n<link rel="stylesheet" href="ui-v3.css?v={V}">\n<script src="ui-v3.js?v={V}"></script>\n'
if 'ui-v4.css' not in s: s = s.rstrip() + f'\n<link rel="stylesheet" href="ui-v4.css?v={V}">\n<script src="ui-v4.js?v={V}"></script>\n'
(raiz / 'prueba' / 'index.html').write_text(s, encoding='utf8')
c = (raiz / 'cobranza.html').read_text(encoding='utf8')
c = c.replace('<head>\n', '<head>\n<base href="../">\n', 1)
c = c.replace('href="./?', 'href="prueba/?').replace('href="./"', 'href="prueba/"').replace('`./?', '`prueba/?')
if 'contraste.js' not in c: c = c.replace('<script src="ui-pro.js', f'<link rel="stylesheet" href="boxy-v2-cobranza.css?v={V}">\n<script src="contraste.js?v={V}"></script>\n<script src="ui-pro.js', 1)
if 'ui-v2.css' not in c: c = c.rstrip() + f'\n<link rel="stylesheet" href="ui-v2.css?v={V}">\n'
if 'ui-v3.css' not in c: c = c.rstrip() + f'\n<link rel="stylesheet" href="ui-v3.css?v={V}">\n<script src="ui-v3.js?v={V}"></script>\n'
(raiz / 'prueba' / 'cobranza.html').write_text(c, encoding='utf8')
print('prueba/index.html y prueba/cobranza.html listos')
