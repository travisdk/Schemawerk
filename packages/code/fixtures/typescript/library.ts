export interface Identified {
  readonly id: number;
}

export interface Borrowable extends Identified {
  borrow(member: Member, due: Date): void;
  return(): Loan | null;
  readonly tags: Set<string>;
  note?: string;
}

export enum Genre {
  Fiction,
  Science = 10,
  Label = 'label',
}

export abstract class Item implements Borrowable {
  static count = 0;
  readonly id: number;
  title: string = '';
  subtitle?: string;
  genre: Genre = Genre.Fiction;
  author: Author | null = null;
  loans: Loan[] = [];
  protected cost = 0;
  #secret = 1;
  readonly tags = new Set<string>();

  constructor(id: number, public readonly kind: string) {
    this.id = id;
  }

  abstract loanDays(): number;
  borrow(member: Member, due: Date): void {}
  return(): Loan | null {
    return null;
  }
  get label(): string {
    return this.title;
  }
  static parse(text: string, strict?: boolean): Item {
    throw new Error(text);
  }
}

export class Book extends Item {
  isbn = '';
  pages!: number;
  loanDays(): number {
    return 21;
  }
}

export class Author {
  id = 0;
  name = '';
  books: Array<Book> = [];
}

export class Member {
  id!: string;
  name!: string;
  loans: Loan[] = [];
  addresses: [Address, ...Address[]] = [{ street: '', city: '' }];
}

export class Loan {
  item!: Item;
  member!: Member;
  due!: Date;
}

export interface Address {
  street: string;
  city: string;
}

export type Id = string | number;

namespace Geometry {
  export class Point {
    x = 0;
    y = 0;
  }
}

export class Repository<T extends Identified> {
  private items = new Map<number, T>();
  find(id: number): T | undefined {
    return this.items.get(id);
  }
}
