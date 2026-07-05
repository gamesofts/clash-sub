import { describe, expect, it } from "vitest";
import { encodeBase64Url } from "../src/base64";
import { parseNode } from "../src/parsers";

const UUID = "11111111-2222-3333-4444-555555555555";

describe("parseNode", () => {
  it("parses SIP002 Shadowsocks with v2ray-plugin", () => {
    const userInfo = encodeBase64Url("aes-128-gcm:p@ssword");
    const result = parseNode(
      `ss://${userInfo}@ss.example.com:8388?plugin=v2ray-plugin%3Btls%3Bhost%3Dcdn.example.com%3Bpath%3D%2Fws#东京`,
    );

    expect(result).toMatchObject({
      name: "东京",
      config: {
        type: "ss",
        server: "ss.example.com",
        port: 8388,
        cipher: "aes-128-gcm",
        password: "p@ssword",
        plugin: "v2ray-plugin",
        "plugin-opts": {
          mode: "websocket",
          tls: true,
          host: "cdn.example.com",
          path: "/ws",
        },
      },
    });
  });

  it("parses legacy Shadowsocks links", () => {
    const payload = encodeBase64Url(
      "chacha20-ietf-poly1305:secret@legacy.example.com:443",
    );
    expect(parseNode(`ss://${payload}#Legacy`).config).toMatchObject({
      type: "ss",
      server: "legacy.example.com",
      port: 443,
      password: "secret",
    });
  });

  it("parses ShadowsocksR links", () => {
    const password = encodeBase64Url("secret");
    const remarks = encodeBase64Url("SSR 节点");
    const obfsParam = encodeBase64Url("cdn.example.com");
    const payload = encodeBase64Url(
      `ssr.example.com:443:auth_sha1_v4:chacha20-ietf:tls1.2_ticket_auth:${password}/?remarks=${remarks}&obfsparam=${obfsParam}`,
    );
    const result = parseNode(`ssr://${payload}`);

    expect(result).toMatchObject({
      name: "SSR 节点",
      config: {
        type: "ssr",
        server: "ssr.example.com",
        port: 443,
        password: "secret",
        protocol: "auth_sha1_v4",
        obfs: "tls1.2_ticket_auth",
        "obfs-param": "cdn.example.com",
      },
    });
  });

  it("parses VMess JSON with WebSocket and TLS", () => {
    const payload = encodeBase64Url(
      JSON.stringify({
        v: "2",
        ps: "VMess 节点",
        add: "vmess.example.com",
        port: "443",
        id: UUID,
        aid: "0",
        scy: "auto",
        net: "ws",
        host: "cdn.example.com",
        path: "/socket",
        tls: "tls",
        sni: "origin.example.com",
        fp: "chrome",
      }),
    );
    const result = parseNode(`vmess://${payload}`);

    expect(result).toMatchObject({
      name: "VMess 节点",
      config: {
        type: "vmess",
        server: "vmess.example.com",
        port: 443,
        uuid: UUID,
        alterId: 0,
        cipher: "auto",
        tls: true,
        servername: "origin.example.com",
        "client-fingerprint": "chrome",
        network: "ws",
        "ws-opts": {
          path: "/socket",
          headers: { Host: "cdn.example.com" },
        },
      },
    });
  });

  it("parses VLESS Reality and ignores unknown parameters", () => {
    const result = parseNode(
      `vless://${UUID}@vless.example.com:443?security=reality&type=grpc&sni=www.example.com&fp=firefox&pbk=public-key&sid=abcd&flow=xtls-rprx-vision&serviceName=tunnel&unknown=value#Reality`,
    );

    expect(result).toMatchObject({
      name: "Reality",
      config: {
        type: "vless",
        uuid: UUID,
        flow: "xtls-rprx-vision",
        tls: true,
        servername: "www.example.com",
        "client-fingerprint": "firefox",
        "reality-opts": {
          "public-key": "public-key",
          "short-id": "abcd",
        },
        network: "grpc",
        "grpc-opts": { "grpc-service-name": "tunnel" },
      },
    });
  });

  it("parses Trojan WebSocket links", () => {
    const result = parseNode(
      "trojan://secret@trojan.example.com:443?type=ws&path=%2Fws&host=cdn.example.com&sni=origin.example.com&allowInsecure=1#Trojan",
    );

    expect(result.config).toMatchObject({
      type: "trojan",
      password: "secret",
      sni: "origin.example.com",
      "skip-cert-verify": true,
      network: "ws",
      "ws-opts": {
        path: "/ws",
        headers: { Host: "cdn.example.com" },
      },
    });
  });

  it("parses Hysteria v1 links", () => {
    const result = parseNode(
      "hysteria://hy.example.com:443?auth=secret&protocol=udp&upmbps=30&downmbps=100&peer=sni.example.com&insecure=1&obfs=mask#HY",
    );

    expect(result.config).toMatchObject({
      type: "hysteria",
      "auth-str": "secret",
      protocol: "udp",
      up: "30 Mbps",
      down: "100 Mbps",
      sni: "sni.example.com",
      "skip-cert-verify": true,
      obfs: "mask",
    });
  });

  it("parses Hysteria 2 aliases", () => {
    const result = parseNode(
      "hy2://secret@hy2.example.com:8443?obfs=salamander&obfs-password=mask&sni=sni.example.com&insecure=0&mport=8443-9443&pinSHA256=AA:BB#HY2",
    );

    expect(result.config).toMatchObject({
      type: "hysteria2",
      password: "secret",
      ports: "8443-9443",
      obfs: "salamander",
      "obfs-password": "mask",
      sni: "sni.example.com",
      "skip-cert-verify": false,
      fingerprint: "AA:BB",
    });
  });

  it("parses TUIC v5 links", () => {
    const result = parseNode(
      `tuic://${UUID}:secret@tuic.example.com:443?congestion_control=bbr&udp_relay_mode=native&sni=sni.example.com&alpn=h3&allowInsecure=1#TUIC`,
    );

    expect(result.config).toMatchObject({
      type: "tuic",
      uuid: UUID,
      password: "secret",
      "congestion-controller": "bbr",
      "udp-relay-mode": "native",
      sni: "sni.example.com",
      alpn: ["h3"],
      "skip-cert-verify": true,
    });
  });

  it("rejects known invalid fields", () => {
    expect(() =>
      parseNode(
        `vless://${UUID}@example.com:443?security=reality&pbk=key&type=made-up`,
      ),
    ).toThrow("不支持的传输类型");
    expect(() => parseNode("hysteria2://secret@example.com:70000")).toThrow(
      "链接格式无效",
    );
  });
});
