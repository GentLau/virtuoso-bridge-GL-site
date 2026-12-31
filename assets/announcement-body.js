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

  // CommonMark §2.4: any ASCII punctuation character can be backslash-escaped.
  const ESCAPABLE = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
  function isEscapable(char) {
    return typeof char === 'string' && char.length === 1 && ESCAPABLE.includes(char);
  }
  function unescapeMarkdown(value) {
    const source = String(value || '');
    let output = '';
    for (let index = 0; index < source.length; index++) {
      if (source[index] === '\\' && isEscapable(source[index + 1])) {
        output += source[index + 1];
        index += 1;
        continue;
      }
      output += source[index];
    }
    return output;
  }

  function findClosingDelimiter(source, from, delimiter) {
    for (let index = from; index < source.length; index++) {
      const char = source[index];
      if (char === '\n') return -1;
      if (char === '\\' && isEscapable(source[index + 1])) {
        index += 1;
        continue;
      }
      if (source.startsWith(delimiter, index)) return index;
    }
    return -1;
  }

  function linkAt(source, start) {
    let depth = 0;
    let labelEnd = -1;
    for (let index = start + 1; index < source.length; index++) {
      const char = source[index];
      if (char === '\n') return null;
      if (char === '\\' && isEscapable(source[index + 1])) {
        index += 1;
        continue;
      }
      if (char === '[') {
        depth += 1;
      } else if (char === ']') {
        if (depth === 0) {
          labelEnd = index;
          break;
        }
        depth -= 1;
      }
    }
    if (labelEnd < 0 || source[labelEnd + 1] !== '(') return null;
    let parenDepth = 0;
    for (let index = labelEnd + 2; index < source.length; index++) {
      const char = source[index];
      if (char === '\n') return null;
      if (char === '\\' && isEscapable(source[index + 1])) {
        index += 1;
        continue;
      }
      if (char === '(') {
        parenDepth += 1;
      } else if (char === ')') {
        if (parenDepth === 0) {
          return {
            label: source.slice(start + 1, labelEnd),
            target: source.slice(labelEnd + 2, index),
            end: index + 1,
          };
        }
        parenDepth -= 1;
      }
    }
    return null;
  }

  function attachmentId(target) {
    const match = /^attachment:([A-Za-z0-9_-]+)$/.exec(target);
    return match ? match[1] : '';
  }

  function appendInline(parent, text, imageForAttachment, fileForAttachment) {
    const source = String(text || '');
    let plain = '';
    const flushPlain = () => {
      if (!plain) return;
      parent.appendChild(document.createTextNode(unescapeMarkdown(plain)));
      plain = '';
    };
    for (let index = 0; index < source.length;) {
      const char = source[index];
      if (char === '\\' && isEscapable(source[index + 1])) {
        plain += char + source[index + 1];
        index += 2;
        continue;
      }
      if (char === '`') {
        const close = source.indexOf('`', index + 1);
        if (close > index + 1 && !source.slice(index + 1, close).includes('\n')) {
          flushPlain();
          parent.appendChild(make('code', '', source.slice(index + 1, close)));
          index = close + 1;
          continue;
        }
      }
      if (char === '*' && source[index + 1] === '*') {
        const close = findClosingDelimiter(source, index + 2, '**');
        if (close > index + 2) {
          flushPlain();
          parent.appendChild(make('strong', '', unescapeMarkdown(source.slice(index + 2, close))));
          index = close + 2;
          continue;
        }
      }
      if (char === '*') {
        const close = findClosingDelimiter(source, index + 1, '*');
        if (close > index + 1) {
          flushPlain();
          parent.appendChild(make('em', '', unescapeMarkdown(source.slice(index + 1, close))));
          index = close + 1;
          continue;
        }
      }
      if (char === '!' && source[index + 1] === '[') {
        const image = linkAt(source, index + 1);
        const target = image ? unescapeMarkdown(image.target.trim()) : '';
        const id = attachmentId(target);
        if (id) {
          flushPlain();
          const node = imageForAttachment
            ? imageForAttachment(id, unescapeMarkdown(image.label))
            : null;
          parent.appendChild(node || document.createTextNode(unescapeMarkdown(source.slice(index, image.end))));
          index = image.end;
          continue;
        }
      }
      if (char === '[') {
        const link = linkAt(source, index);
        if (link && link.label) {
          const target = unescapeMarkdown(link.target.trim());
          const id = attachmentId(target);
          const label = unescapeMarkdown(link.label);
          if (id) {
            flushPlain();
            const node = fileForAttachment ? fileForAttachment(id, label) : null;
            parent.appendChild(node || document.createTextNode(label));
            index = link.end;
            continue;
          }
          const href = safeHref(target);
          if (href) {
            flushPlain();
            const anchor = make('a', '', label);
            anchor.href = href;
            anchor.rel = 'noreferrer';
            parent.appendChild(anchor);
          } else {
            flushPlain();
            parent.appendChild(document.createTextNode(unescapeMarkdown(source.slice(index, link.end))));
          }
          index = link.end;
          continue;
        }
      }
      plain += char;
      index += 1;
    }
    flushPlain();
  }

  function splitTableRow(line) {
    let source = line.trim();
    if (source.startsWith('|')) source = source.slice(1);
    if (source.endsWith('|')) {
      let slashes = 0;
      for (let index = source.length - 2; index >= 0 && source[index] === '\\'; index--) slashes += 1;
      if (slashes % 2 === 0) source = source.slice(0, -1);
    }
    const cells = [];
    let cell = '';
    for (let index = 0; index < source.length; index++) {
      const char = source[index];
      if (char === '\\' && index + 1 < source.length) {
        const next = source[index + 1];
        cell += next === '|' ? '|' : char + next;
        index += 1;
        continue;
      }
      if (char === '|') {
        cells.push(cell);
        cell = '';
        continue;
      }
      cell += char;
    }
    cells.push(cell);
    return cells.map(function (value) { return value.trim(); });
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
        const wrap = make('div', 'markdown-table-wrap');
        wrap.appendChild(table);
        target.appendChild(wrap);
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
