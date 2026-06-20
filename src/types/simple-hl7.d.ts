declare module "simple-hl7" {
  export class Parser {
    parse(message: string): unknown;
    parseFile(filepath: string, callback: (error: Error | null, message?: unknown) => void): void;
    parseFileSync(filepath: string): unknown;
  }
}
