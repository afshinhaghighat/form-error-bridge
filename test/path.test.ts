import { describe, expect, it } from 'vitest';
import { ancestorPaths, humanizePath, normalizePath, pathSegments, toJsonPointer } from '../src/core/path';

describe('normalizePath', () => {
  it.each([
    ['items.0.name', 'items.0.name'],
    ['items[0].name', 'items.0.name'],
    ['items[0][name]', 'items.0.name'],
    ['/items/0/name', 'items.0.name'],
    ['#/items/0/name', 'items.0.name'],
    ['$.items[0].name', 'items.0.name'],
    ["items['0']['name']", 'items.0.name'],
    ['  email  ', 'email'],
    ['a..b', 'a.b'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizePath(input)).toBe(expected);
  });

  it('accepts segment arrays', () => {
    expect(normalizePath(['items', 0, 'name'])).toBe('items.0.name');
  });

  it('unescapes JSON Pointer tokens', () => {
    expect(pathSegments('/a~1b/c~0d')).toEqual(['a/b', 'c~d']);
    expect(pathSegments('#/caf%C3%A9')).toEqual(['café']);
  });

  it('keeps dotted keys in quoted brackets as one segment', () => {
    expect(pathSegments('meta["x.y"].z')).toEqual(['meta', 'x.y', 'z']);
  });

  it.each([[''], ['/'], ['#'], ['$'], [null], [undefined], [[]]])('treats %j as the whole form', (input) => {
    expect(normalizePath(input as never)).toBeNull();
  });

  it('round-trips to a JSON Pointer', () => {
    expect(toJsonPointer('items.0.name')).toBe('/items/0/name');
    expect(toJsonPointer(null)).toBe('');
  });
});

describe('helpers', () => {
  it('lists ancestors nearest first', () => {
    expect(ancestorPaths('a.0.b')).toEqual(['a.0', 'a']);
    expect(ancestorPaths('a')).toEqual([]);
  });

  it('humanizes paths for labels', () => {
    expect(humanizePath('shipping.postal_code')).toBe('Postal code');
    expect(humanizePath('firstName')).toBe('First name');
    expect(humanizePath('items.2.qty')).toBe('Qty (item 3)');
    expect(humanizePath('tags.1')).toBe('Tags (item 2)');
  });
});
