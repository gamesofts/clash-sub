import { decodeBase64Text } from "./base64";
import { NodeParseError, type ParsedProxy, type ProxyConfig } from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/g;

function fail(message: string): never {
  throw new NodeParseError(message);
}

function decodeComponent(value: string, field: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return fail(`${field}包含无效的 URL 编码`);
  }
}

function cleanName(value: string | undefined, fallback: string): string {
  const cleaned = (value ?? "")
    .replace(CONTROL_CHARACTERS, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

function nameFromFragment(fragment: string, fallback: string): string {
  return cleanName(
    fragment ? decodeComponent(fragment, "节点名称") : undefined,
    fallback,
  );
}

function getParam(
  parameters: URLSearchParams,
  ...names: string[]
): string | undefined {
  for (const name of names) {
    const value = parameters.get(name);
    if (value !== null && value !== "") {
      return value;
    }
  }
  return undefined;
}

function booleanParam(value: string | undefined): boolean | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (/^(1|true|yes|on)$/i.test(value)) {
    return true;
  }
  if (/^(0|false|no|off)$/i.test(value)) {
    return false;
  }
  return fail(`布尔参数“${value}”无效`);
}

function integerParam(
  value: string | undefined,
  field: string,
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!/^\d+$/.test(value)) {
    return fail(`${field}必须是整数`);
  }
  return Number(value);
}

function listParam(value: string | undefined): string[] | undefined {
  const values = value
    ?.split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return values && values.length > 0 ? values : undefined;
}

function normalizedHost(hostname: string): string {
  const host =
    hostname.startsWith("[") && hostname.endsWith("]")
      ? hostname.slice(1, -1)
      : hostname;
  return host.trim() || fail("缺少服务器地址");
}

function parsePort(value: string): number {
  if (!/^\d+$/.test(value)) {
    return fail("端口必须是整数");
  }
  const port = Number(value);
  if (port < 1 || port > 65_535) {
    return fail("端口必须在 1 到 65535 之间");
  }
  return port;
}

function parseAuthority(authority: string): { server: string; port: number } {
  let parsed: URL;
  try {
    parsed = new URL(`http://${authority}`);
  } catch {
    return fail("服务器地址或端口无效");
  }
  if (!parsed.port) {
    return fail("缺少端口");
  }
  return {
    server: normalizedHost(parsed.hostname),
    port: parsePort(parsed.port),
  };
}

function parseUrl(uri: string, expectedSchemes: string[]): URL {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return fail("链接格式无效");
  }
  const scheme = url.protocol.slice(0, -1).toLowerCase();
  if (!expectedSchemes.includes(scheme)) {
    return fail("协议与链接格式不匹配");
  }
  if (!url.port) {
    return fail("缺少端口");
  }
  return url;
}

function baseProxy(url: URL, type: string): ProxyConfig {
  return {
    type,
    server: normalizedHost(url.hostname),
    port: parsePort(url.port),
  };
}

function requireUuid(value: string, field = "UUID"): string {
  const uuid = decodeComponent(value, field);
  if (!UUID_PATTERN.test(uuid)) {
    return fail(`${field}格式无效`);
  }
  return uuid;
}

function addTlsOptions(
  config: ProxyConfig,
  parameters: URLSearchParams,
  servernameField: "servername" | "sni",
  forceTls = false,
): void {
  const security = getParam(parameters, "security");
  const tls = forceTls || security === "tls" || security === "reality";
  if (security && !["none", "tls", "reality"].includes(security)) {
    fail(`不支持的安全类型“${security}”`);
  }
  if (tls && servernameField === "servername") {
    config.tls = true;
  }

  const servername = getParam(parameters, "sni", "peer");
  if (servername) {
    config[servernameField] = servername;
  }

  const fingerprint = getParam(parameters, "fp", "client-fingerprint");
  if (fingerprint) {
    config["client-fingerprint"] = fingerprint;
  }

  const alpn = listParam(getParam(parameters, "alpn"));
  if (alpn) {
    config.alpn = alpn;
  }

  const insecure = booleanParam(
    getParam(
      parameters,
      "allowInsecure",
      "insecure",
      "skip-cert-verify",
    ),
  );
  if (insecure !== undefined) {
    config["skip-cert-verify"] = insecure;
  }

  const publicKey = getParam(parameters, "pbk", "public-key");
  const shortId = getParam(parameters, "sid", "short-id");
  if (security === "reality" || publicKey || shortId) {
    if (!publicKey) {
      fail("Reality 节点缺少公钥");
    }
    config["reality-opts"] = {
      "public-key": publicKey,
      ...(shortId ? { "short-id": shortId } : {}),
    };
  }
}

function addTransportOptions(
  config: ProxyConfig,
  parameters: URLSearchParams,
  defaultNetwork = "tcp",
): void {
  const network = (
    getParam(parameters, "type", "net", "network") ?? defaultNetwork
  ).toLowerCase();
  const path = getParam(parameters, "path");
  const host = getParam(parameters, "host");

  if (["tcp", "none"].includes(network)) {
    config.network = "tcp";
    return;
  }

  if (network === "ws") {
    config.network = "ws";
    const maxEarlyData = integerParam(
      getParam(parameters, "ed", "maxEarlyData"),
      "Early Data",
    );
    config["ws-opts"] = {
      ...(path ? { path } : {}),
      ...(host ? { headers: { Host: host } } : {}),
      ...(maxEarlyData !== undefined
        ? { "max-early-data": maxEarlyData }
        : {}),
      ...(getParam(parameters, "eh", "earlyDataHeaderName")
        ? {
            "early-data-header-name": getParam(
              parameters,
              "eh",
              "earlyDataHeaderName",
            ),
          }
        : {}),
    };
    return;
  }

  if (network === "grpc") {
    config.network = "grpc";
    const serviceName = getParam(
      parameters,
      "serviceName",
      "service-name",
      "grpc-service-name",
    );
    config["grpc-opts"] = {
      ...(serviceName ? { "grpc-service-name": serviceName } : {}),
    };
    return;
  }

  if (network === "http" || network === "h2") {
    config.network = network;
    config["http-opts"] = {
      ...(path ? { path: [path] } : {}),
      ...(host ? { headers: { Host: [host] } } : {}),
      ...(getParam(parameters, "method")
        ? { method: getParam(parameters, "method") }
        : {}),
    };
    return;
  }

  if (network === "httpupgrade") {
    config.network = "httpupgrade";
    config["http-upgrade-opts"] = {
      ...(path ? { path } : {}),
      ...(host ? { headers: { Host: host } } : {}),
    };
    return;
  }

  if (network === "xhttp" || network === "splithttp") {
    config.network = "xhttp";
    config["xhttp-opts"] = {
      ...(path ? { path } : {}),
      ...(host ? { headers: { Host: host } } : {}),
      ...(getParam(parameters, "mode")
        ? { mode: getParam(parameters, "mode") }
        : {}),
    };
    return;
  }

  fail(`不支持的传输类型“${network}”`);
}

function parseSs(uri: string): ParsedProxy {
  const withoutScheme = uri.slice(uri.indexOf("://") + 3);
  const hashIndex = withoutScheme.indexOf("#");
  const fragment = hashIndex >= 0 ? withoutScheme.slice(hashIndex + 1) : "";
  const withoutFragment =
    hashIndex >= 0 ? withoutScheme.slice(0, hashIndex) : withoutScheme;
  const queryIndex = withoutFragment.indexOf("?");
  const main =
    queryIndex >= 0 ? withoutFragment.slice(0, queryIndex) : withoutFragment;
  const parameters = new URLSearchParams(
    queryIndex >= 0 ? withoutFragment.slice(queryIndex + 1) : "",
  );

  let userInfo: string;
  let authority: string;
  const atIndex = main.lastIndexOf("@");
  if (atIndex >= 0) {
    const encodedUserInfo = decodeComponent(
      main.slice(0, atIndex),
      "Shadowsocks 凭据",
    );
    userInfo = encodedUserInfo.includes(":")
      ? encodedUserInfo
      : decodeBase64Text(encodedUserInfo);
    authority = main.slice(atIndex + 1);
  } else {
    const decoded = decodeBase64Text(decodeComponent(main, "Shadowsocks 链接"));
    const decodedAtIndex = decoded.lastIndexOf("@");
    if (decodedAtIndex < 1) {
      return fail("Shadowsocks 链接缺少服务器地址");
    }
    userInfo = decoded.slice(0, decodedAtIndex);
    authority = decoded.slice(decodedAtIndex + 1);
  }

  const separator = userInfo.indexOf(":");
  if (separator < 1) {
    return fail("Shadowsocks 链接缺少加密方式或密码");
  }
  const cipher = userInfo.slice(0, separator);
  const password = userInfo.slice(separator + 1);
  if (!password) {
    return fail("Shadowsocks 密码不能为空");
  }

  const server = parseAuthority(authority);
  const config: ProxyConfig = {
    type: "ss",
    ...server,
    cipher,
    password,
    udp: true,
  };

  const pluginValue = getParam(parameters, "plugin");
  if (pluginValue) {
    const [pluginName, ...optionParts] = pluginValue.split(";");
    const options = new Map<string, string>();
    for (const part of optionParts) {
      const [key, ...rest] = part.split("=");
      if (key) {
        options.set(key, rest.length > 0 ? rest.join("=") : "true");
      }
    }

    if (pluginName === "v2ray-plugin") {
      config.plugin = "v2ray-plugin";
      config["plugin-opts"] = {
        mode: options.get("mode") ?? "websocket",
        ...(options.has("tls") ? { tls: true } : {}),
        ...(options.get("host") ? { host: options.get("host") } : {}),
        ...(options.get("path") ? { path: options.get("path") } : {}),
        ...(options.has("mux") ? { mux: true } : {}),
      };
    } else if (
      pluginName === "obfs-local" ||
      pluginName === "simple-obfs"
    ) {
      config.plugin = "obfs";
      config["plugin-opts"] = {
        mode: options.get("obfs") ?? "http",
        ...(options.get("obfs-host")
          ? { host: options.get("obfs-host") }
          : {}),
      };
    } else {
      fail(`不支持的 Shadowsocks 插件“${pluginName}”`);
    }
  }

  return {
    name: nameFromFragment(fragment, "SS"),
    config,
    generatedName: !fragment,
  };
}

function parseSsr(uri: string): ParsedProxy {
  const encoded = uri.slice(uri.indexOf("://") + 3).split("#", 1)[0];
  if (!encoded) {
    return fail("SSR 链接缺少内容");
  }
  const decoded = decodeBase64Text(decodeComponent(encoded, "SSR 链接"));
  const queryIndex = decoded.indexOf("/?");
  const main = queryIndex >= 0 ? decoded.slice(0, queryIndex) : decoded;
  const parameters = new URLSearchParams(
    queryIndex >= 0 ? decoded.slice(queryIndex + 2) : "",
  );
  const match = main.match(/^(.+):(\d+):([^:]+):([^:]+):([^:]+):(.+)$/);
  if (!match) {
    return fail("SSR 链接结构无效");
  }
  const [, server, port, protocol, cipher, obfs, encodedPassword] = match;
  if (
    !server ||
    !port ||
    !protocol ||
    !cipher ||
    !obfs ||
    !encodedPassword
  ) {
    return fail("SSR 链接缺少必填字段");
  }

  const decodeOptional = (name: string): string | undefined => {
    const value = getParam(parameters, name);
    return value ? decodeBase64Text(value) : undefined;
  };
  const remarks = decodeOptional("remarks");
  const config: ProxyConfig = {
    type: "ssr",
    server: normalizedHost(server),
    port: parsePort(port),
    cipher,
    password: decodeBase64Text(encodedPassword),
    protocol,
    obfs,
    udp: true,
  };
  const protocolParam = decodeOptional("protoparam");
  const obfsParam = decodeOptional("obfsparam");
  if (protocolParam) {
    config["protocol-param"] = protocolParam;
  }
  if (obfsParam) {
    config["obfs-param"] = obfsParam;
  }

  return {
    name: cleanName(remarks, "SSR"),
    config,
    generatedName: !remarks,
  };
}

interface VmessJson {
  add?: unknown;
  aid?: unknown;
  alpn?: unknown;
  allowInsecure?: unknown;
  fp?: unknown;
  host?: unknown;
  id?: unknown;
  net?: unknown;
  path?: unknown;
  port?: unknown;
  ps?: unknown;
  scy?: unknown;
  sni?: unknown;
  tls?: unknown;
  type?: unknown;
}

function stringValue(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number") {
    return String(value);
  }
  return undefined;
}

function parseVmessJson(uri: string): ParsedProxy {
  const content = uri.slice(uri.indexOf("://") + 3);
  const hashIndex = content.indexOf("#");
  const encoded = hashIndex >= 0 ? content.slice(0, hashIndex) : content;
  const fragment = hashIndex >= 0 ? content.slice(hashIndex + 1) : "";
  let value: unknown;
  try {
    value = JSON.parse(decodeBase64Text(decodeComponent(encoded, "VMess 链接")));
  } catch (error) {
    if (error instanceof NodeParseError) {
      throw error;
    }
    return fail("VMess JSON 无效");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return fail("VMess 内容必须是 JSON 对象");
  }
  const source = value as VmessJson;
  const server = stringValue(source.add);
  const port = stringValue(source.port);
  const uuid = stringValue(source.id);
  if (!server || !port || !uuid) {
    return fail("VMess 链接缺少服务器、端口或 UUID");
  }
  const parameters = new URLSearchParams();
  const copy = (name: string, field: keyof VmessJson): void => {
    const item = stringValue(source[field]);
    if (item) {
      parameters.set(name, item);
    }
  };
  copy("alpn", "alpn");
  copy("allowInsecure", "allowInsecure");
  copy("fp", "fp");
  copy("host", "host");
  copy("type", "net");
  copy("path", "path");
  copy("sni", "sni");
  if (source.tls === "tls" || source.tls === true) {
    parameters.set("security", "tls");
  }

  const config: ProxyConfig = {
    type: "vmess",
    server: normalizedHost(server),
    port: parsePort(port),
    uuid: requireUuid(uuid),
    alterId: integerParam(stringValue(source.aid) ?? "0", "alterId"),
    cipher: stringValue(source.scy) || "auto",
    udp: true,
  };
  addTlsOptions(config, parameters, "servername");
  addTransportOptions(config, parameters);
  return {
    name: nameFromFragment(
      fragment,
      cleanName(stringValue(source.ps), "VMess"),
    ),
    config,
    generatedName: !fragment && !stringValue(source.ps),
  };
}

function parseVmess(uri: string): ParsedProxy {
  const content = uri.slice(uri.indexOf("://") + 3);
  if (!content.includes("@")) {
    return parseVmessJson(uri);
  }

  const url = parseUrl(uri, ["vmess"]);
  const config: ProxyConfig = {
    ...baseProxy(url, "vmess"),
    uuid: requireUuid(url.username),
    alterId:
      integerParam(getParam(url.searchParams, "aid", "alterId"), "alterId") ??
      0,
    cipher: getParam(url.searchParams, "scy", "encryption") ?? "auto",
    udp: true,
  };
  addTlsOptions(config, url.searchParams, "servername");
  addTransportOptions(config, url.searchParams);
  return {
    name: nameFromFragment(url.hash.slice(1), "VMess"),
    config,
    generatedName: !url.hash,
  };
}

function parseVless(uri: string): ParsedProxy {
  const url = parseUrl(uri, ["vless"]);
  const config: ProxyConfig = {
    ...baseProxy(url, "vless"),
    uuid: requireUuid(url.username),
    udp: true,
  };
  const flow = getParam(url.searchParams, "flow");
  if (flow) {
    config.flow = flow;
  }
  const packetEncoding = getParam(
    url.searchParams,
    "packetEncoding",
    "packet-encoding",
  );
  if (packetEncoding) {
    config["packet-encoding"] = packetEncoding;
  }
  const encryption = getParam(url.searchParams, "encryption");
  if (encryption !== undefined) {
    config.encryption = encryption;
  }
  addTlsOptions(config, url.searchParams, "servername");
  addTransportOptions(config, url.searchParams);
  return {
    name: nameFromFragment(url.hash.slice(1), "VLESS"),
    config,
    generatedName: !url.hash,
  };
}

function decodedCredentials(url: URL): string {
  const username = decodeComponent(url.username, "凭据");
  const password = decodeComponent(url.password, "凭据");
  return password ? `${username}:${password}` : username;
}

function parseTrojan(uri: string): ParsedProxy {
  const url = parseUrl(uri, ["trojan"]);
  const password = decodedCredentials(url);
  if (!password) {
    return fail("Trojan 密码不能为空");
  }
  const config: ProxyConfig = {
    ...baseProxy(url, "trojan"),
    password,
    udp: true,
  };
  addTlsOptions(config, url.searchParams, "sni", true);
  addTransportOptions(config, url.searchParams);
  return {
    name: nameFromFragment(url.hash.slice(1), "Trojan"),
    config,
    generatedName: !url.hash,
  };
}

function addBandwidth(
  config: ProxyConfig,
  parameters: URLSearchParams,
): void {
  const up = getParam(parameters, "up", "upmbps");
  const down = getParam(parameters, "down", "downmbps");
  if (up) {
    config.up = /^\d+(\.\d+)?$/.test(up) ? `${up} Mbps` : up;
  }
  if (down) {
    config.down = /^\d+(\.\d+)?$/.test(down) ? `${down} Mbps` : down;
  }
}

function parseHysteria(uri: string): ParsedProxy {
  const url = parseUrl(uri, ["hysteria", "hy"]);
  const config: ProxyConfig = {
    ...baseProxy(url, "hysteria"),
  };
  const auth = getParam(url.searchParams, "auth", "auth-str", "auth_str") ||
    decodedCredentials(url);
  if (auth) {
    config["auth-str"] = auth;
  }
  const protocol = getParam(url.searchParams, "protocol");
  if (protocol) {
    if (!["udp", "wechat-video", "faketcp"].includes(protocol)) {
      fail(`不支持的 Hysteria 协议类型“${protocol}”`);
    }
    config.protocol = protocol;
  }
  const ports = getParam(url.searchParams, "mport", "ports");
  if (ports) {
    config.ports = ports;
  }
  const obfs = getParam(url.searchParams, "obfs", "obfsParam");
  if (obfs) {
    config.obfs = obfs;
  }
  addBandwidth(config, url.searchParams);
  addTlsOptions(config, url.searchParams, "sni");
  const fingerprint = getParam(
    url.searchParams,
    "pinSHA256",
    "pin-sha256",
    "fingerprint",
  );
  if (fingerprint) {
    config.fingerprint = fingerprint;
  }
  const recvWindowConn = integerParam(
    getParam(url.searchParams, "recv_window_conn", "recv-window-conn"),
    "recv-window-conn",
  );
  const recvWindow = integerParam(
    getParam(url.searchParams, "recv_window", "recv-window"),
    "recv-window",
  );
  if (recvWindowConn !== undefined) {
    config["recv-window-conn"] = recvWindowConn;
  }
  if (recvWindow !== undefined) {
    config["recv-window"] = recvWindow;
  }
  const disableMtu = booleanParam(
    getParam(
      url.searchParams,
      "disable_mtu_discovery",
      "disable-mtu-discovery",
    ),
  );
  if (disableMtu !== undefined) {
    config["disable-mtu-discovery"] = disableMtu;
  }
  return {
    name: nameFromFragment(url.hash.slice(1), "Hysteria"),
    config,
    generatedName: !url.hash,
  };
}

function parseHysteria2(uri: string): ParsedProxy {
  const url = parseUrl(uri, ["hysteria2", "hy2"]);
  const password =
    getParam(url.searchParams, "password", "auth") || decodedCredentials(url);
  if (!password) {
    return fail("Hysteria 2 密码不能为空");
  }
  const config: ProxyConfig = {
    ...baseProxy(url, "hysteria2"),
    password,
  };
  const ports = getParam(url.searchParams, "mport", "ports");
  if (ports) {
    config.ports = ports;
  }
  const hopInterval = integerParam(
    getParam(url.searchParams, "hop-interval", "hop_interval"),
    "hop-interval",
  );
  if (hopInterval !== undefined) {
    config["hop-interval"] = hopInterval;
  }
  const obfs = getParam(url.searchParams, "obfs");
  if (obfs) {
    if (obfs !== "salamander") {
      fail(`不支持的 Hysteria 2 混淆类型“${obfs}”`);
    }
    config.obfs = obfs;
  }
  const obfsPassword = getParam(
    url.searchParams,
    "obfs-password",
    "obfs_password",
  );
  if (obfsPassword) {
    config["obfs-password"] = obfsPassword;
  }
  addBandwidth(config, url.searchParams);
  addTlsOptions(config, url.searchParams, "sni");
  const fingerprint = getParam(
    url.searchParams,
    "pinSHA256",
    "pin-sha256",
    "fingerprint",
  );
  if (fingerprint) {
    config.fingerprint = fingerprint;
  }
  return {
    name: nameFromFragment(url.hash.slice(1), "Hysteria2"),
    config,
    generatedName: !url.hash,
  };
}

function parseTuic(uri: string): ParsedProxy {
  const url = parseUrl(uri, ["tuic"]);
  const username = decodeComponent(url.username, "TUIC 凭据");
  const password = decodeComponent(url.password, "TUIC 凭据");
  const token = getParam(url.searchParams, "token");
  const config: ProxyConfig = {
    ...baseProxy(url, "tuic"),
  };
  if (token) {
    config.token = token;
  } else if (password) {
    config.uuid = requireUuid(username);
    config.password = password;
  } else if (UUID_PATTERN.test(username)) {
    return fail("TUIC v5 链接缺少密码");
  } else if (username) {
    config.token = username;
  } else {
    return fail("TUIC 链接缺少凭据");
  }

  const stringMappings: Array<[string, string[]]> = [
    ["sni", ["sni"]],
    ["udp-relay-mode", ["udp_relay_mode", "udp-relay-mode"]],
    [
      "congestion-controller",
      ["congestion_control", "congestion-controller"],
    ],
  ];
  for (const [target, sources] of stringMappings) {
    const value = getParam(url.searchParams, ...sources);
    if (value) {
      config[target] = value;
    }
  }
  const alpn = listParam(getParam(url.searchParams, "alpn"));
  if (alpn) {
    config.alpn = alpn;
  }
  const booleanMappings: Array<[string, string[]]> = [
    ["disable-sni", ["disable_sni", "disable-sni"]],
    ["reduce-rtt", ["reduce_rtt", "reduce-rtt"]],
    [
      "skip-cert-verify",
      ["allowInsecure", "allow_insecure", "insecure", "skip-cert-verify"],
    ],
  ];
  for (const [target, sources] of booleanMappings) {
    const value = booleanParam(getParam(url.searchParams, ...sources));
    if (value !== undefined) {
      config[target] = value;
    }
  }
  const integerMappings: Array<[string, string[]]> = [
    ["heartbeat-interval", ["heartbeat_interval", "heartbeat-interval"]],
    ["request-timeout", ["request_timeout", "request-timeout"]],
  ];
  for (const [target, sources] of integerMappings) {
    const value = integerParam(
      getParam(url.searchParams, ...sources),
      target,
    );
    if (value !== undefined) {
      config[target] = value;
    }
  }
  return {
    name: nameFromFragment(url.hash.slice(1), "TUIC"),
    config,
    generatedName: !url.hash,
  };
}

export function parseNode(uri: string): ParsedProxy {
  const schemeMatch = uri.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (!schemeMatch?.[1]) {
    return fail("不是有效的节点 URI");
  }
  const scheme = schemeMatch[1].toLowerCase();
  switch (scheme) {
    case "ss":
      return parseSs(uri);
    case "ssr":
      return parseSsr(uri);
    case "vmess":
      return parseVmess(uri);
    case "vless":
      return parseVless(uri);
    case "trojan":
      return parseTrojan(uri);
    case "hysteria":
    case "hy":
      return parseHysteria(uri);
    case "hysteria2":
    case "hy2":
      return parseHysteria2(uri);
    case "tuic":
      return parseTuic(uri);
    default:
      return fail(`不支持的协议“${scheme}”`);
  }
}
