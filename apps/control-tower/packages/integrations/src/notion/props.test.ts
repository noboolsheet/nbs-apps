import { describe, it, expect } from 'vitest';
import { writeRichText, writeTitle, textChunks } from './props';

describe('textos hacia Notion (F-49 #4)', () => {
  it('un texto de más de 2.000 caracteres va en trozos de 2.000 como mucho', () => {
    const long = 'a'.repeat(4500);
    const rt = writeRichText(long) as { rich_text: { text: { content: string } }[] };
    expect(rt.rich_text.map((c) => c.text.content.length)).toEqual([2000, 2000, 500]);
    expect(rt.rich_text.map((c) => c.text.content).join('')).toBe(long);
  });

  it('no parte un emoji por la mitad, y corta en 100 trozos', () => {
    const emoji = '😀'.repeat(2001);
    const chunks = textChunks(emoji);
    expect(chunks).toHaveLength(2);
    expect(Array.from(chunks[1]!.text.content)).toEqual(['😀']);
    expect(textChunks('x'.repeat(2000 * 101))).toHaveLength(100);
  });

  it('vacío sigue siendo vacío, y un título corto es un solo trozo', () => {
    expect(writeRichText('')).toEqual({ rich_text: [] });
    expect(writeTitle('Hola')).toEqual({ title: [{ text: { content: 'Hola' } }] });
  });
});
