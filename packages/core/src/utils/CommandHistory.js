export class CommandHistory {
    items = [];
    cursor = -1;
    add(command) {
        const trimmed = command.trim();
        if (!trimmed)
            return;
        if (this.items[this.items.length - 1] !== trimmed)
            this.items.push(trimmed);
        this.cursor = -1;
    }
    getPrevious() {
        if (this.items.length === 0)
            return null;
        if (this.cursor === -1)
            this.cursor = this.items.length - 1;
        else
            this.cursor = Math.max(0, this.cursor - 1);
        return this.items[this.cursor] ?? null;
    }
    getNext() {
        if (this.items.length === 0)
            return null;
        if (this.cursor === -1)
            return null;
        this.cursor++;
        if (this.cursor >= this.items.length) {
            this.cursor = -1;
            return "";
        }
        return this.items[this.cursor] ?? null;
    }
    clear() {
        this.items = [];
        this.cursor = -1;
    }
}
