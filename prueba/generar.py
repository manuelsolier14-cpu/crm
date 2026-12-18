# Genera la copia de prueba (prueba/index.html) a partir del CRM real, con la vista nueva de Boxy Chat encendida.
import pathlib
raiz = pathlib.Path(__file__).resolve().parent.parent
s = (raiz / 'index.html').read_text(encoding='utf8')
s = s.replace('<head>\n', '<head>\n<base href="../">\n<script>window.BOXY_V2 = true;</script>\n', 1)
s = s.replace('<title>BOXY CRM</title>', '<title>PRUEBA · BOXY CRM</title>', 1)
s = s.replace('<script src="ui-pro.js', '<link rel="stylesheet" href="boxy-v2.css?v=3">\n<script src="boxy-v2.js?v=3"></script>\n<script src="ui-pro.js', 1)
s = s.replace("location.pathname + '?nv='", "location.pathname + '?nv='", 1)
(raiz / 'prueba' / 'index.html').write_text(s, encoding='utf8')
print('prueba/index.html listo')
