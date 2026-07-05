export type ProxyConfig = Record<string, unknown>;

export interface ParsedProxy {
  name: string;
  config: ProxyConfig;
  generatedName?: boolean;
}

export class NodeParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NodeParseError";
  }
}
