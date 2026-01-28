export class CommandHistory {
  private items: string[] = [];
  private cursor: number = -1;

  add(command: string): void {
    const trimmed = command.trim();
    if (!trimmed) return;
    if (this.items[this.items.length - 1] !== trimmed) this.items.push(trimmed);
    this.cursor = -1;
  }

  getPrevious(): string | null {
    if (this.items.length === 0) return null;
    if (this.cursor === -1) this.cursor = this.items.length - 1;
    else this.cursor = Math.max(0, this.cursor - 1);
    return this.items[this.cursor] ?? null;
  }

  getNext(): string | null {
    if (this.items.length === 0) return null;
    if (this.cursor === -1) return null;
    this.cursor++;
    if (this.cursor >= this.items.length) {
      this.cursor = -1;
      return "";
    }
    return this.items[this.cursor] ?? null;
  }

  clear(): void {
    this.items = [];
    this.cursor = -1;
  }
}
