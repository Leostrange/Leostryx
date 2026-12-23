#!/data/user/0/com.agyru.t2/files/runtime/bin/node
/**
 * Leostryx built-in visible WebView browser MCP server (stdio JSON-RPC 2.0).
 * Reads loopback port & token from ~/.gemini/agent-browser.json (cached by mtimeMs).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');

const CFG_PATH = path.join(process.env.HOME || os.homedir(), '.gemini', 'agent-browser.json');

let cachedCfg = null;
let cachedMtimeMs = -1;

function loadConfig() {
  let st;
  try {
    st = fs.statSync(CFG_PATH);
  } catch {
    cachedCfg = null;
    cachedMtimeMs = -1;
    throw new Error('agent-browser.json not found. Install and open the Leostryx test build with AgentBrowserActivity.');
  }
  if (!cachedCfg || st.mtimeMs !== cachedMtimeMs) {
    cachedCfg = JSON.parse(fs.readFileSync(CFG_PATH, 'utf8'));
    cachedMtimeMs = st.mtimeMs;
  }
  return cachedCfg;
}

function callApi(method, apiPath, body) {
  return new Promise((resolve, reject) => {
    let cfg;
    try { cfg = loadConfig(); } catch (e) { return reject(e); }
    const data = body ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const reqTimeout = Math.max(35000, ((body && body.timeoutMs) || 15000) + 10000);
    const req = http.request({
      host: cfg.host || '127.0.0.1',
      port: cfg.port || 48185,
      path: apiPath,
      method,
      headers: {
        'X-Agy-Browser-Token': cfg.token,
        ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}),
      },
      timeout: reqTimeout,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const txt = Buffer.concat(chunks).toString('utf8');
        try { resolve(JSON.parse(txt)); }
        catch { resolve({ ok: false, status: res.statusCode, raw: txt }); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('Agent browser request timeout')));
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

const TOOLS = [
  { name: 'browser_status', description: 'Check visible WebView agent browser status (open, url, title, loading).', inputSchema: { type: 'object', properties: {} } },
  { name: 'browser_open', description: 'Open a public http/https URL in the visible in-app WebView browser.', inputSchema: { type: 'object', properties: { url: { type: 'string' }, timeoutMs: { type: 'number' } }, required: ['url'] } },
  { name: 'browser_read', description: 'Read visible text from the current page (or last cached snapshot).', inputSchema: { type: 'object', properties: { maxChars: { type: 'number' } } } },
  { name: 'browser_click', description: 'Click an element matching a CSS selector.', inputSchema: { type: 'object', properties: { selector: { type: 'string' } }, required: ['selector'] } },
  { name: 'browser_type', description: 'Type text into an input/textarea matching a CSS selector.', inputSchema: { type: 'object', properties: { selector: { type: 'string' }, text: { type: 'string' }, submit: { type: 'boolean' } }, required: ['selector', 'text'] } },
  { name: 'browser_eval_js', description: 'Evaluate JavaScript in the current page and return its result.', inputSchema: { type: 'object', properties: { script: { type: 'string' } }, required: ['script'] } },
  { name: 'browser_screenshot', description: 'Capture a PNG screenshot of the visible WebView page.', inputSchema: { type: 'object', properties: {} } },
  { name: 'browser_back', description: 'Navigate back in browser history.', inputSchema: { type: 'object', properties: {} } },
  { name: 'browser_reload', description: 'Reload the current page.', inputSchema: { type: 'object', properties: {} } },
  { name: 'browser_close', description: 'Close the visible browser window.', inputSchema: { type: 'object', properties: {} } },
];

async function handleTool(name, args) {
  args = args || {};
  switch (name) {
    case 'browser_status': return callApi('GET', '/status');
    case 'browser_open': return callApi('POST', '/open', { url: args.url, timeoutMs: args.timeoutMs || 15000 });
    case 'browser_read': return callApi('POST', '/read', { maxChars: args.maxChars || 20000 });
    case 'browser_click': return callApi('POST', '/click', { selector: args.selector });
    case 'browser_type': return callApi('POST', '/type', { selector: args.selector, text: args.text, submit: !!args.submit });
    case 'browser_eval_js': return callApi('POST', '/eval', { script: args.script });
    case 'browser_screenshot': return callApi('POST', '/screenshot', {});
    case 'browser_back': return callApi('POST', '/back', {});
    case 'browser_reload': return callApi('POST', '/reload', {});
    case 'browser_close': return callApi('POST', '/close', {});
    default: throw new Error('Unknown tool: ' + name);
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', async (chunk) => {
  buf += chunk;
  let nl;
  while ((nl = buf.indexOf('\n')) !== -1) {
    const line = buf.slice(0, nl).trim();
    buf = buf.slice(nl + 1);
    if (!line) continue;
    let req;
    try { req = JSON.parse(line); } catch { continue; }
    if (!req || !req.method) continue;
    if (req.method === 'initialize') {
      send({ jsonrpc: '2.0', id: req.id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'agy-browser', version: '0.2.0' } } });
    } else if (req.method === 'notifications/initialized') {
      // noop
    } else if (req.method === 'tools/list') {
      send({ jsonrpc: '2.0', id: req.id, result: { tools: TOOLS } });
    } else if (req.method === 'tools/call') {
      try {
        const res = await handleTool(req.params.name, req.params.arguments);
        if (req.params.name === 'browser_screenshot' && res && res.ok && res.dataBase64) {
          send({ jsonrpc: '2.0', id: req.id, result: { content: [
            { type: 'text', text: JSON.stringify({ ok: true, url: res.url, width: res.width, height: res.height }) },
            { type: 'image', data: res.dataBase64, mimeType: 'image/png' },
          ] } });
        } else {
          send({ jsonrpc: '2.0', id: req.id, result: { content: [{ type: 'text', text: JSON.stringify(res) }], isError: !!(res && res.ok === false) } });
        }
      } catch (e) {
        send({ jsonrpc: '2.0', id: req.id, result: { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: e.message }) }], isError: true } });
      }
    } else if (req.id !== undefined) {
      send({ jsonrpc: '2.0', id: req.id, error: { code: -32601, message: 'Method not found: ' + req.method } });
    }
  }
});
