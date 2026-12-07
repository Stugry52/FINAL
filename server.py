# =====================================================================
#  server.py — сервер для игры по сети (одна Wi-Fi сеть / класс).
#  Запуск: START_ONLINE.bat  (или: python server.py)
#  Ничего устанавливать не нужно — только стандартный Python.
#
#  Что делает:
#   1) раздаёт файлы игры: друзья открывают http://<адрес>:8000
#   2) пересылает сообщения по WebSocket:
#        клиенты → хосту: нажатия клавиш, выбор героя и предметов
#        хост → клиентам: «снимок мира» 30 раз в секунду
#  Сам мир считает браузер хоста. Сервер только почтальон.
# =====================================================================
import base64, functools, hashlib, json, os, socket, struct, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = 8000
ROOT = os.path.dirname(os.path.abspath(__file__))
GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

lock = threading.Lock()
host = None          # соединение хоста
clients = {}         # id → соединение клиента
next_id = 1


class Conn:
    """Одно WebSocket-соединение: читать и писать текстовые сообщения."""

    def __init__(self, sock, rfile):
        self.sock, self.rfile = sock, rfile
        self.wlock = threading.Lock()
        self.alive = True

    def _read(self, n):
        data = self.rfile.read(n)
        if data is None or len(data) < n:
            raise ConnectionError
        return data

    def recv(self):
        """Следующее текстовое сообщение или None, если соединение закрыто."""
        parts = []
        try:
            while True:
                b1, b2 = self._read(2)
                fin, op = b1 & 0x80, b1 & 0x0F
                n = b2 & 0x7F
                if n == 126:
                    n = struct.unpack('>H', self._read(2))[0]
                elif n == 127:
                    n = struct.unpack('>Q', self._read(8))[0]
                mask = self._read(4) if b2 & 0x80 else None
                payload = self._read(n) if n else b''
                if mask and payload:                      # снимаем маску быстро, целым числом
                    m = (mask * (n // 4 + 1))[:n]
                    payload = (int.from_bytes(payload, 'big') ^ int.from_bytes(m, 'big')).to_bytes(n, 'big')
                if op == 0x8:                             # закрытие
                    return None
                if op == 0x9:                             # ping → pong
                    self._send_frame(0xA, payload)
                    continue
                if op in (0x1, 0x0):
                    parts.append(payload)
                    if fin:
                        return b''.join(parts).decode('utf-8', 'replace')
        except (ConnectionError, OSError, ValueError):
            return None

    def _send_frame(self, op, data):
        n = len(data)
        if n < 126:
            header = bytes([0x80 | op, n])
        elif n < 65536:
            header = bytes([0x80 | op, 126]) + struct.pack('>H', n)
        else:
            header = bytes([0x80 | op, 127]) + struct.pack('>Q', n)
        try:
            with self.wlock:
                self.sock.sendall(header + data)
        except OSError:
            self.alive = False

    def send(self, text):
        if self.alive:
            self._send_frame(0x1, text.encode('utf-8'))


def send_json(conn, obj):
    if conn:
        conn.send(json.dumps(obj, ensure_ascii=False))


def lan_ips():
    ips = set()
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('10.255.255.255', 1))
        ips.add(s.getsockname()[0])
        s.close()
    except Exception:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except Exception:
        pass
    return sorted(ip for ip in ips if not ip.startswith('127.'))


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')      # правки в js видны сразу после F5
        super().end_headers()

    def do_GET(self):
        if self.path == '/info':
            body = json.dumps({'ips': lan_ips(), 'port': PORT}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if self.path == '/ws' and self.headers.get('Upgrade', '').lower() == 'websocket':
            return self.websocket()
        return super().do_GET()

    def websocket(self):
        global host, next_id
        key = self.headers.get('Sec-WebSocket-Key', '')
        accept = base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()
        self.send_response(101)
        self.send_header('Upgrade', 'websocket')
        self.send_header('Connection', 'Upgrade')
        self.send_header('Sec-WebSocket-Accept', accept)
        self.end_headers()
        self.wfile.flush()
        self.close_connection = True
        try:
            self.connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except OSError:
            pass
        conn = Conn(self.connection, self.rfile)

        first = conn.recv()
        try:
            hello = json.loads(first or '{}')
        except ValueError:
            return
        role = hello.get('role')

        if role == 'host':
            with lock:
                if host and host.alive:
                    send_json(conn, {'t': 'hostbusy'})
                    return
                host = conn
                waiting = list(clients.items())
            print('  🎮 Хост подключился')
            send_json(conn, {'t': 'welcome', 'id': 0})
            for cid, c in waiting:                         # те, кто ждал раньше хоста
                send_json(conn, {'t': 'join', 'id': cid})
                send_json(c, {'t': 'hostready'})
            while True:
                msg = conn.recv()
                if msg is None:
                    break
                to, _, payload = msg.partition('\n')      # формат: «кому\nсообщение»
                with lock:
                    targets = list(clients.values()) if to == 'all' else [clients.get(int(to))] if to.isdigit() else []
                for c in targets:
                    if c:
                        c.send(payload)
            with lock:
                if host is conn:
                    host = None
                rest = list(clients.values())
            print('  ⚠ Хост отключился')
            for c in rest:
                send_json(c, {'t': 'hostgone'})
            return

        # ---------- клиент ----------
        with lock:
            cid = next_id
            next_id += 1
            clients[cid] = conn
            h = host
        print(f'  👤 Игрок #{cid} подключился ({self.client_address[0]})')
        send_json(conn, {'t': 'welcome', 'id': cid, 'host': bool(h)})
        send_json(h, {'t': 'join', 'id': cid})
        while True:
            msg = conn.recv()
            if msg is None:
                break
            try:
                data = json.loads(msg)
            except ValueError:
                continue
            data['id'] = cid
            with lock:
                h = host
            send_json(h, data)
        with lock:
            clients.pop(cid, None)
            h = host
        print(f'  👤 Игрок #{cid} отключился')
        send_json(h, {'t': 'leave', 'id': cid})


if __name__ == '__main__':
    try:
        sys.stdout.reconfigure(encoding='utf-8', line_buffering=True)
    except Exception:
        pass
    handler = functools.partial(Handler, directory=ROOT)
    ThreadingHTTPServer.daemon_threads = True
    server = ThreadingHTTPServer(('0.0.0.0', PORT), handler)
    print('=' * 64)
    print('🌐 Сервер «Неоновый рой: Подземелье» запущен!')
    print(f'   ХОСТ открывает у себя:     http://localhost:{PORT}')
    for ip in lan_ips():
        print(f'   ДРУЗЬЯ открывают:          http://{ip}:{PORT}')
    print('   Все должны быть в одной Wi-Fi сети. Закрыть окно — остановить.')
    print('=' * 64)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
