import { parse } from "yaml";
import { describe, expect, it } from "vitest";
import { encodeBase64Url } from "../src/base64";
import worker from "../src/index";
import {
  generateSubscription,
  MAX_NODE_COUNT,
  SubscriptionError,
} from "../src/subscription";

const UUID = "11111111-2222-3333-4444-555555555555";
const VLESS = `vless://${UUID}@one.example.com:443?security=reality&pbk=key&type=tcp#主节点`;
const TROJAN =
  "trojan://secret@two.example.com:443?sni=two.example.com#备用节点";

describe("generateSubscription", () => {
  it("replaces the template proxy for a single node", () => {
    const result = parse(generateSubscription(VLESS));

    expect(result.proxies).toHaveLength(1);
    expect(result.proxies[0]).toMatchObject({
      name: "PROXY",
      type: "vless",
      server: "one.example.com",
    });
    expect(result["proxy-groups"]).toBeUndefined();
    expect(result.rules.at(-1)).toBe("MATCH,PROXY");
  });

  it("adds a select group for multiple nodes", () => {
    const result = parse(generateSubscription(`${VLESS}\n${TROJAN}`));

    expect(result.proxies.map((proxy: { name: string }) => proxy.name)).toEqual([
      "主节点",
      "备用节点",
    ]);
    expect(result["proxy-groups"]).toEqual([
      {
        name: "PROXY",
        type: "select",
        proxies: ["主节点", "备用节点"],
      },
    ]);
  });

  it("generates fallback names and resolves collisions", () => {
    const unnamed = `vless://${UUID}@one.example.com:443?security=tls`;
    const duplicate = `${VLESS}\n${VLESS}\n${unnamed}`;
    const result = parse(generateSubscription(duplicate));

    expect(result.proxies.map((proxy: { name: string }) => proxy.name)).toEqual([
      "主节点",
      "主节点-2",
      "VLESS-3",
    ]);
  });

  it("fails the entire subscription when one line is invalid", () => {
    expect(() => generateSubscription(`${VLESS}\nnot-a-node`)).toThrow(
      new SubscriptionError("第 2 行：不是有效的节点 URI"),
    );
  });

  it("enforces node count and source size limits", () => {
    expect(() =>
      generateSubscription(
        Array.from({ length: MAX_NODE_COUNT + 1 }, () => VLESS).join("\n"),
      ),
    ).toThrow("节点数量不能超过 50 个");
    expect(() => generateSubscription("x".repeat(10 * 1024 + 1))).toThrow(
      "节点原文不能超过 10 KB",
    );
  });
});

describe("Worker routes", () => {
  it("serves the generator with privacy headers", async () => {
    const response = await worker.fetch(new Request("https://example.com/"));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("content-security-policy")).toContain(
      "default-src 'none'",
    );
    expect(await response.text()).toContain("节点转 Clash 订阅");
  });

  it("returns YAML for a Base64URL payload", async () => {
    const data = encodeBase64Url(`${VLESS}\n${TROJAN}`);
    const response = await worker.fetch(
      new Request(`https://example.com/sub?data=${data}`),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/yaml");
    expect(response.headers.get("content-disposition")).toBe(
      "inline; filename=\"node-subscription.yaml\"; filename*=UTF-8''%E8%8A%82%E7%82%B9%E8%AE%A2%E9%98%85.yaml",
    );
    expect(response.headers.get("profile-title")).toBe(
      "base64:6IqC54K56K6i6ZiF",
    );
    expect(parse(await response.text())["proxy-groups"][0]).toMatchObject({
      name: "PROXY",
      type: "select",
    });
  });

  it("returns safe client errors", async () => {
    const data = encodeBase64Url(`${VLESS}\ninvalid`);
    const response = await worker.fetch(
      new Request(`https://example.com/sub?data=${data}`),
    );

    expect(response.status).toBe(400);
    expect(await response.text()).toBe("第 2 行：不是有效的节点 URI");
  });
});
