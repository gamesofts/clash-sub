# clash-sub

一个无状态的 Cloudflare Worker：把常见单节点 URI 转换为基于
[`template.yaml`](./template.yaml) 的 Mihomo（Clash.Meta）订阅。

支持：

- Shadowsocks (`ss://`)
- ShadowsocksR (`ssr://`)
- VMess (`vmess://`)
- VLESS (`vless://`)
- Trojan (`trojan://`)
- Hysteria v1 (`hysteria://`、`hy://`)
- Hysteria 2 (`hysteria2://`、`hy2://`)
- TUIC (`tuic://`)

## 工作方式

- `/`：粘贴一行或多行节点并生成订阅 URL。
- `/sub?data=<Base64URL>`：解析节点并返回 `text/yaml`。
- 单节点直接命名为 `PROXY`。
- 多节点保留节点名，并添加名为 `PROXY`、类型为 `select` 的策略组。
- 不请求远程订阅、不存储节点、不缓存响应。

`data` 只是 Base64URL 编码，不是加密。订阅 URL 包含可还原的节点凭据，
请像密码一样保管。最多支持 50 个节点，解码前的节点原文不超过 10 KB。

## 本地开发

```sh
npm install
npm run types
npm test
npm run dev
```

Cloudflare `workerd` 当前要求 macOS 13.5 或更新版本。在更旧的 macOS 上，
单元测试和打包仍可运行，但本地 `wrangler dev` 需要改用受支持的 Linux
DevContainer，或部署后进行运行时验证。

## 检查与部署

```sh
npm run check
npm run deploy
```

修改 DNS 或规则时直接编辑 `template.yaml`，重新部署即可。
