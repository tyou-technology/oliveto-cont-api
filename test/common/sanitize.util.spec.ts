import { sanitizeRichText, stripHtml } from '@common/utils/sanitize.util';

describe('sanitize.util', () => {
  describe('sanitizeRichText()', () => {
    it('should keep safe formatting tags', () => {
      const html = '<p>Olá <strong>mundo</strong></p><ul><li>um</li></ul>';
      expect(sanitizeRichText(html)).toBe(html);
    });

    it('should remove script tags and their content', () => {
      const out = sanitizeRichText('<p>ok</p><script>alert(1)</script>');
      expect(out).toBe('<p>ok</p>');
      expect(out).not.toContain('alert');
    });

    it('should strip event handler attributes', () => {
      const out = sanitizeRichText('<img src="https://x/y.png" onerror="alert(1)">');
      expect(out).not.toContain('onerror');
    });

    it('should drop javascript: links', () => {
      const out = sanitizeRichText('<a href="javascript:alert(1)">x</a>');
      expect(out).not.toContain('javascript:');
    });

    it('should add rel=noopener noreferrer to anchors', () => {
      const out = sanitizeRichText('<a href="https://x.com">x</a>');
      expect(out).toContain('rel="noopener noreferrer"');
    });
  });

  describe('stripHtml()', () => {
    it('should remove all tags but keep the text', () => {
      expect(stripHtml('<b>Olá</b> <i>mundo</i>')).toBe('Olá mundo');
    });

    it('should preserve literal ampersands and accents faithfully', () => {
      expect(stripHtml('Mendes & Filhos Ltda')).toBe('Mendes & Filhos Ltda');
      expect(stripHtml('Contribuição à previdência')).toBe('Contribuição à previdência');
    });

    it('should discard script tags and their content entirely', () => {
      expect(stripHtml('antes<script>alert(1)</script>depois')).toBe('antesdepois');
    });

    it('should neutralize an injected element', () => {
      const out = stripHtml('<img src=x onerror=alert(1)>texto');
      expect(out).toBe('texto');
      expect(out).not.toContain('onerror');
    });
  });
});
