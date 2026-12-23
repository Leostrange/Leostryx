/* InstaBox hosted MCP streamable HTTP to newline-delimited stdio. */
'use strict';
const https = require('https');
const readline = require('readline');
const device = require('./instabox_device_tools');
const apiKey = process.env.INSTABOX_API_KEY;
if (!apiKey || !/^ibk_[A-Za-z0-9_-]+$/.test(apiKey)) {
  process.stderr.write('InstaBox: set a valid API key in MCP settings.\n');
  process.exit(1);
}
const protocol = '2025-03-26';
function reply(response, request) {
  if (request.method === 'tools/list' && response.result && Array.isArray(response.result.tools)) {
    response.result.tools.push(...device.schemas);
  }
  console.log(JSON.stringify(response));
}
function send(message) {
  const data = JSON.stringify(message);
  const request = https.request('https://api.instabox.sh/mcp', {
    method: 'POST',
    headers: {'Content-Type':'application/json', 'Accept':'application/json, text/event-stream',
      'X-API-Key':apiKey, 'MCP-Protocol-Version':protocol, 'Content-Length':Buffer.byteLength(data)}
  }, response => {
    let body = '';
    response.setEncoding('utf8');
    response.on('data', chunk => { body += chunk; if (body.length > 8 * 1024 * 1024) request.destroy(); });
    response.on('end', () => {
      if (message.id === undefined) return;
      try {
        if (response.statusCode < 200 || response.statusCode >= 300) throw new Error('HTTP '+response.statusCode);
        const type = response.headers['content-type'] || '';
        if (type.includes('text/event-stream')) {
          const events = body.split(/\r?\n\r?\n/).flatMap(e => e.split(/\r?\n/).filter(x=>x.startsWith('data:')).map(x=>x.slice(5).trim()));
          for (const event of events) { try { const parsed = JSON.parse(event); if (parsed.id === message.id) { reply(parsed,message); return; } } catch (_) {} }
          throw new Error('No matching MCP response');
        }
        const parsed = JSON.parse(body);
        if (parsed.id !== message.id) throw new Error('MCP response ID mismatch');
        reply(parsed,message);
      } catch (e) { console.log(JSON.stringify({jsonrpc:'2.0', id:message.id, error:{code:-32000,message:'InstaBox MCP: '+e.message}})); }
    });
  });
  request.setTimeout(120000, () => request.destroy(new Error('timeout')));
  request.on('error', () => { if (message.id !== undefined) console.log(JSON.stringify({jsonrpc:'2.0', id:message.id,error:{code:-32000,message:'InstaBox MCP network error'}})); });
  request.end(data);
}
readline.createInterface({input:process.stdin,crlfDelay:Infinity}).on('line', line => {
  try {
    const message=JSON.parse(line);
    if (!message || message.jsonrpc !== '2.0') return;
    if (message.method === 'tools/call' && message.params && /^instabox_(android_|file_)/.test(message.params.name || '')) {
      device.execute(apiKey,message).then(out=>console.log(JSON.stringify(out))).catch(e=>console.log(JSON.stringify(device.resultText(message,e.message,true))));
    } else {
      if (message.method === 'tools/call' && message.params && typeof message.params.arguments === 'string') {
        try { message.params.arguments = JSON.parse(message.params.arguments); } catch (_) {}
      }
      send(message);
    }
  }
  catch (_) { process.stderr.write('InstaBox MCP: invalid JSON\n'); }
});
