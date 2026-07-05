import { parse, stringify } from "yaml";
import templateSource from "../template.yaml";
import { parseNode } from "./parsers";
import { NodeParseError, type ProxyConfig } from "./types";

export const MAX_NODE_COUNT = 50;
export const MAX_SOURCE_BYTES = 10 * 1024;

interface ClashTemplate {
  proxies?: unknown;
  "proxy-groups"?: unknown;
  [key: string]: unknown;
}

export class SubscriptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SubscriptionError";
  }
}

export function normalizeNodeSource(source: string): string[] {
  const byteLength = new TextEncoder().encode(source).byteLength;
  if (byteLength > MAX_SOURCE_BYTES) {
    throw new SubscriptionError("节点原文不能超过 10 KB");
  }
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    throw new SubscriptionError("请至少提供一个节点链接");
  }
  if (lines.length > MAX_NODE_COUNT) {
    throw new SubscriptionError("节点数量不能超过 50 个");
  }
  return lines;
}

function uniqueName(base: string, used: Set<string>): string {
  if (!used.has(base) && base !== "PROXY") {
    used.add(base);
    return base;
  }
  let suffix = 2;
  let candidate = `${base}-${suffix}`;
  while (used.has(candidate) || candidate === "PROXY") {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
  used.add(candidate);
  return candidate;
}

function readTemplate(): ClashTemplate {
  const value: unknown = parse(templateSource);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("template.yaml 顶层必须是对象");
  }
  return value as ClashTemplate;
}

export function generateSubscription(source: string): string {
  const lines = normalizeNodeSource(source);
  const parsed = lines.map((line, index) => {
    try {
      return parseNode(line);
    } catch (error) {
      if (error instanceof NodeParseError) {
        throw new SubscriptionError(`第 ${index + 1} 行：${error.message}`);
      }
      throw error;
    }
  });

  const template = readTemplate();
  if (parsed.length === 1) {
    template.proxies = [
      {
        name: "PROXY",
        ...parsed[0]?.config,
      },
    ];
    delete template["proxy-groups"];
  } else {
    const used = new Set<string>();
    const names: string[] = [];
    const proxies: ProxyConfig[] = parsed.map((proxy, index) => {
      const base = proxy.generatedName
        ? `${proxy.name}-${index + 1}`
        : proxy.name;
      const name = uniqueName(base, used);
      names.push(name);
      return {
        name,
        ...proxy.config,
      };
    });
    template.proxies = proxies;
    template["proxy-groups"] = [
      {
        name: "PROXY",
        type: "select",
        proxies: names,
      },
    ];
  }

  return stringify(template, {
    indent: 2,
    lineWidth: 0,
  });
}
