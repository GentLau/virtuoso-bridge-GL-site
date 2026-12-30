/* Shared renderer for notices and the administrator's compose preview. */
(() => {
  'use strict';
  const {make, clear} = window.VBGLCommon;
  function safeHref(value) {
    const href = String(value || '').trim();
    if (!href) return '';
    if (href.startsWith('#')) return href;
    if (href.startsWith('/') && !href.startsWith('//')) return href;
    try {
      const parsed = new URL(href, window.location.href);
      if (['http:', 'https:', 'mailto:'].includes(parsed.protocol)) {
        return parsed.href;
      }
    } catch {
      return '';
    }
    return '';
  }

  function appendInline(parent, text, imageForAttachment, fileForAttachment) {
    const source = String(text || '');
    const token = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|!\[[^\]\n]*\]\(attachment:[A-Za-z0-9_-]+\)|\[[^\]\n]+\]\([^)]+\))/g;
    let last = 0;
    let match;
    while ((match = token.exec(source)) !== null) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(source.slice(last, match.index)));
      }
      const value = match[0];
      if (value.startsWith('![')) {
        const image = /^!\[([^\]]*)\]\(attachment:([A-Za-z0-9_-]+)\)$/.exec(value);
        parent.append(imageForAttachment && image ? imageForAttachment(image[2],image[1]) : document.createTextNode(value));
      } else if (value.startsWith('`')) {
        parent.appendChild(make('code', '', value.slice(1, -1)));
      } else if (value.startsWith('**')) {
        parent.appendChild(make('strong', '', value.slice(2, -2)));
      } else if (value.startsWith('*')) {
        parent.appendChild(make('em', '', value.slice(1, -1)));
      } else {
        const attachment = /^\[([^\]\n]+)\]\(attachment:([A-Za-z0-9_-]+)\)$/.exec(value);
        if (attachment) {
          const node = fileForAttachment && fileForAttachment(attachment[2], attachment[1]);
          parent.appendChild(node || document.createTextNode(attachment[1]));
        } else {
          const link = value.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
          const href = link ? safeHref(link[2]) : '';
          if (link && href) {
            const anchor = make('a', '', link[1]);
            anchor.href = href;
            anchor.rel = 'noreferrer';
            parent.appendChild(anchor);
          } else {
            parent.appendChild(document.createTextNode(value));
          }
        }
      }
      last = token.lastIndex;
    }
    if (last < source.length) {
      parent.appendChild(document.createTextNode(source.slice(last)));
    }
  }

  function splitTableRow(line) {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|')
      .map(function (cell) { return cell.trim(); });
  }

  function isTableStart(lines, index) {
    if (!lines[index] || !lines[index].includes('|')) return false;
    const next = lines[index + 1] || '';
    return /^\s*\|?\s*:?-{3,}/.test(next) && next.includes('|');
  }

  function isBlockStart(lines, index) {
    const line = lines[index] || '';
    return (
      /^\s*```/.test(line) ||
      /^\s{0,3}#{1,6}\s+/.test(line) ||
      /^\s*[-*+]\s+/.test(line) ||
      /^\s*\d+\.\s+/.test(line) ||
      /^\s*>\s?/.test(line) ||
      /^\s*(?:---+|\*\*\*+)\s*$/.test(line) ||
      isTableStart(lines, index)
    );
  }

  function addCodeTools(pre, code) {
    pre.classList.add('has-code-tools');
    const tools = make('div', 'markdown-code-tools');
    const copy = make('button', 'markdown-code-copy', '复制');
    copy.type = 'button';
    copy.setAttribute('aria-label', '复制代码');
    let resetTimer = 0;
    copy.addEventListener('click', () => {
      window.VBGLCommon.copyText(code.textContent || '', '代码');
      copy.textContent = '已复制';
      clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        if (copy.isConnected) copy.textContent = '复制';
      }, 1400);
    });
    tools.appendChild(copy);
    pre.appendChild(tools);
  }

  function renderMarkdown(target, source, imageForAttachment, fileForAttachment) {
    const inline = (parent,text) => appendInline(parent,text,imageForAttachment,fileForAttachment);
    clear(target);
    const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
    let index = 0;
    while (index < lines.length) {
      const line = lines[index];
      if (!line.trim()) {
        index += 1;
        continue;
      }

      const fence = line.match(/^\s*```\s*([A-Za-z0-9_-]*)\s*$/);
      if (fence) {
        const codeLines = [];
        index += 1;
        while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
          codeLines.push(lines[index]);
          index += 1;
        }
        if (index < lines.length) index += 1;
        const pre = make('pre');
        const code = make('code', '', codeLines.join('\n'));
        if (fence[1]) code.dataset.language = fence[1];
        pre.appendChild(code);
        addCodeTools(pre, code);
        target.appendChild(pre);
        continue;
      }

      const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*$/);
      if (heading) {
        const level = Math.max(2, heading[1].length);
        const node = make('h' + Math.min(6, level));
        inline(node, heading[2]);
        target.appendChild(node);
        index += 1;
        continue;
      }

      if (/^\s*(?:---+|\*\*\*+)\s*$/.test(line)) {
        target.appendChild(make('hr'));
        index += 1;
        continue;
      }

      if (isTableStart(lines, index)) {
        const table = make('table');
        const thead = make('thead');
        const headerRow = make('tr');
        splitTableRow(line).forEach(function (cell) {
          const th = make('th');
          inline(th, cell);
          headerRow.appendChild(th);
        });
        thead.appendChild(headerRow);
        table.appendChild(thead);
        index += 2;
        const tbody = make('tbody');
        while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
          const row = make('tr');
          splitTableRow(lines[index]).forEach(function (cell) {
            const td = make('td');
            inline(td, cell);
            row.appendChild(td);
          });
          tbody.appendChild(row);
          index += 1;
        }
        table.appendChild(tbody);
        target.appendChild(table);
        continue;
      }

      if (/^\s*[-*+]\s+/.test(line)) {
        const list = make('ul');
        while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
          const li = make('li');
          inline(li, lines[index].replace(/^\s*[-*+]\s+/, ''));
          list.appendChild(li);
          index += 1;
        }
        target.appendChild(list);
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        const list = make('ol');
        while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
          const li = make('li');
          inline(li, lines[index].replace(/^\s*\d+\.\s+/, ''));
          list.appendChild(li);
          index += 1;
        }
        target.appendChild(list);
        continue;
      }

      if (/^\s*>\s?/.test(line)) {
        const quote = make('blockquote');
        const quoteLines = [];
        while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
          quoteLines.push(lines[index].replace(/^\s*>\s?/, ''));
          index += 1;
        }
        renderMarkdown(quote, quoteLines.join('\n'), imageForAttachment, fileForAttachment);
        target.appendChild(quote);
        continue;
      }

      const paragraph = [];
      while (
        index < lines.length &&
        lines[index].trim() &&
        (paragraph.length === 0 || !isBlockStart(lines, index))
      ) {
        paragraph.push(lines[index].trim());
        index += 1;
      }
      if (!paragraph.length) {
        paragraph.push(lines[index].trim());
        index += 1;
      }
      const p = make('p');
      paragraph.forEach((line, index) => {
        if (index) p.appendChild(make('br'));
        inline(p, line);
      });
      target.appendChild(p);
    }
  }

  window.VBGLAnnouncementBody = renderMarkdown;
})();
