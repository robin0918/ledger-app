#!/usr/bin/env python3
"""
记账本本地服务器
同时提供网页服务和数据API

用法: python3 ledger-server.py
然后打开: http://localhost:8080
"""

import http.server
import socketserver
import json
import os
from pathlib import Path
import webbrowser
import threading
import time

PORT = 8080
DATA_FILE = Path.home() / '.openclaw' / 'data' / 'ledger.json'

class LedgerHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(Path(__file__).parent), **kwargs)
    
    def do_GET(self):
        if self.path == '/api/data':
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            
            if DATA_FILE.exists():
                with open(DATA_FILE, 'r') as f:
                    data = json.load(f)
            else:
                data = []
            
            self.wfile.write(json.dumps(data).encode())
            return
        
        super().do_GET()
    
    def do_POST(self):
        if self.path == '/api/add':
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            record = json.loads(post_data.decode())
            
            records = []
            if DATA_FILE.exists():
                with open(DATA_FILE, 'r') as f:
                    records = json.load(f)
            
            records.insert(0, record)
            
            DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
            with open(DATA_FILE, 'w') as f:
                json.dump(records, f, indent=2, ensure_ascii=False)
            
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({'status': 'ok', 'record': record}).encode())
            return
        
        if self.path == '/api/delete':
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            data = json.loads(post_data.decode())
            record_id = data.get('id')
            
            records = []
            if DATA_FILE.exists():
                with open(DATA_FILE, 'r') as f:
                    records = json.load(f)
            
            records = [r for r in records if r.get('id') != record_id]
            
            with open(DATA_FILE, 'w') as f:
                json.dump(records, f, indent=2, ensure_ascii=False)
            
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({'status': 'ok'}).encode())
            return
        
        super().do_POST()
    
    def log_message(self, format, *args):
        pass

def run_server():
    with socketserver.TCPServer(("", PORT), LedgerHandler) as httpd:
        print(f"✅ 记账本服务器已启动")
        print(f"🌐 打开: http://localhost:{PORT}")
        print(f"📁 数据文件: {DATA_FILE}")
        print(f"\n按 Ctrl+C 停止服务器")
        httpd.serve_forever()

def open_browser():
    time.sleep(1.5)
    webbrowser.open(f'http://localhost:{PORT}')

if __name__ == '__main__':
    # 直接启动服务器
    threading.Thread(target=open_browser, daemon=True).start()
    
    try:
        run_server()
    except KeyboardInterrupt:
        print("\n👋 服务器已停止")
