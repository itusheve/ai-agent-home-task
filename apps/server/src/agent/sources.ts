import type { Source } from '@app/shared';

/**
 * Numbers search results across all searches in one run, so the model's [n] citations match
 * the numbered source list stored with the answer. Repeated URLs keep their first number.
 */
export class SourceCollector {
  private readonly byUrl = new Map<string, number>();
  private readonly list: Source[] = [];

  add(source: Source): number {
    const existing = this.byUrl.get(source.url);
    if (existing !== undefined) return existing;
    this.list.push(source);
    this.byUrl.set(source.url, this.list.length);
    return this.list.length;
  }

  all(): Source[] {
    return [...this.list];
  }
}
