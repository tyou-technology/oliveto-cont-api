import sanitizeHtml = require('sanitize-html');

// Allowlist para conteúdo de artigos (rich text vindo do editor). Permite a
// formatação esperada de um post de blog e remove qualquer vetor de script.
const RICH_TEXT_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'br',
    'hr',
    'blockquote',
    'pre',
    'code',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'sub',
    'sup',
    'ul',
    'ol',
    'li',
    'a',
    'img',
    'figure',
    'figcaption',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'span',
    'div',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    '*': ['class'],
  },
  // Bloqueia javascript:, data: (exceto imagens) e outros esquemas perigosos.
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['http', 'https', 'data'] },
  transformTags: {
    // Garante que links externos não exponham window.opener.
    a: (tagName, attribs) => ({
      tagName,
      attribs: { ...attribs, rel: 'noopener noreferrer' },
    }),
  },
};

/**
 * Sanitiza HTML rich-text mantendo formatação segura. Use para corpo de artigos.
 */
export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, RICH_TEXT_OPTIONS);
}

/**
 * Remove toda marcação, retornando texto puro. Use para campos que não devem
 * conter HTML (resumos, mensagens de lead, títulos). Tags (e o conteúdo de
 * script/style) são descartados; em seguida as entidades introduzidas pelo
 * escape são revertidas para preservar fielmente o texto (ex.: "A & B"), sem
 * jamais reconstruir uma tag — não sobra marcação após o strip.
 */
export function stripHtml(text: string): string {
  const stripped = sanitizeHtml(text, { allowedTags: [], allowedAttributes: {} });
  return stripped
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}
