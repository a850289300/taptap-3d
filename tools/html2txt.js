// tools/html2txt.js — 把抓到文档页的 HTML 压成纯文本，便于阅读
const fs = require('fs');
for (const n of process.argv.slice(2)) {
  let h = fs.readFileSync('.run/doc-' + n + '.html', 'utf8');
  h = h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  h = h.replace(/<\/(h[1-6]|p|div|li|tr|pre|section|article)>/g, '\n');
  h = h.replace(/<br\s*\/?>/g, '\n');
  h = h.replace(/<[^>]+>/g, '');
  h = h.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
       .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const lines = h.split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(s => s.length > 1);
  // 去重连续重复行
  const out = [];
  for (const l of lines) if (out[out.length - 1] !== l) out.push(l);
  fs.writeFileSync('.run/txt-' + n + '.txt', out.join('\n'));
  console.log(n, out.length, '行');
}
