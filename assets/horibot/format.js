'use strict';

// Sous-ensemble de la mise en forme Discord. Les URL restent hors du DOM.
(() => {
  const tags = { '**': 'strong', '*': 'em', '__': 'u', '~~': 's' };
  const token = /\\([\\*_`~[\]>])|`([^`]+)`|\[([^\[\]]{1,256})\]\((https:\/\/[^\s()]{1,2048})\)|\*\*?|__|~~/iy;

  function render(element, text) {
    const doc = element.ownerDocument;
    const source = String(text ?? '').slice(0, 4096).replace(/[\uD800-\uDBFF]$/, '');
    function node(tag, value = '', cls = '') {
      const el = doc.createElement(tag);
      if (value) el.textContent = value;
      if (cls) el.className = cls;
      return el;
    }

    // Chaque délimiteur est traité une seule fois. La profondeur reste bornée,
    // y compris si le texte collé contient des milliers de balises incomplètes.
    function inline(target, line) {
      const stack = [];
      let out = target, plain = '';
      function flush() {
        if (plain) out.appendChild(node('span', plain));
        plain = '';
      }
      for (let i = 0; i < line.length;) {
        token.lastIndex = i;
        const match = token.exec(line);
        if (!match) { plain += line[i++]; continue; }
        let [mark, escaped, code, label] = match;
        const top = stack.at(-1);
        if (mark === '**' && top?.mark === '*' && line[i + 2] === '*') mark = '*';
        const end = i + mark.length;
        if (escaped) plain += escaped;
        else if (code || label) {
          flush();
          out.appendChild(code ? node('code', code) : node('span', label, 'hori-link'));
        } else if (top?.mark === mark && i > top.start && !/\s/.test(line[i - 1])) {
          flush();
          top.parent.appendChild(out);
          out = stack.pop().parent;
        } else if (stack.length < 8 && end < line.length && !/\s/.test(line[end])) {
          flush();
          stack.push({ mark, parent: out, start: end });
          out = node(tags[mark]);
        } else plain += mark;
        i = end;
      }
      flush();
      // Pendant la saisie, conserver les délimiteurs qui n'ont pas de fin.
      while (stack.length) {
        const { parent, mark } = stack.pop();
        parent.appendChild(node('span', mark));
        while (out.firstChild) parent.appendChild(out.firstChild);
        out = parent;
      }
    }

    element.replaceChildren();
    source.split(/\r\n?|\n/).forEach((line, index) => {
      if (index) element.appendChild(node('br'));
      if (/^>[ \t]/.test(line)) {
        const quote = node('span', '', 'hori-quote');
        inline(quote, line.slice(2));
        element.appendChild(quote);
      } else inline(element, line);
    });
  }

  const api = Object.freeze({ render });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.HoriFormat = api;
})();
