import { decodeBase64Text } from "./base64";
import { PAGE_CSS, PAGE_HTML, PAGE_SCRIPT } from "./page";
import {
  generateSubscription,
  MAX_SOURCE_BYTES,
  SubscriptionError,
} from "./subscription";

const PRIVACY_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

function response(
  body: BodyInit | null,
  contentType: string,
  init: ResponseInit = {},
): Response {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", contentType);
  for (const [name, value] of Object.entries(PRIVACY_HEADERS)) {
    headers.set(name, value);
  }
  return new Response(body, { ...init, headers });
}

function textError(message: string, status: number): Response {
  return response(message, "text/plain; charset=utf-8", { status });
}

function handleSubscription(url: URL): Response {
  const encoded = url.searchParams.get("data");
  if (!encoded) {
    return textError("缺少 data 参数", 400);
  }
  if (encoded.length > Math.ceil((MAX_SOURCE_BYTES * 4) / 3) + 8) {
    return textError("节点原文不能超过 10 KB", 400);
  }

  try {
    const source = decodeBase64Text(encoded);
    const yaml = generateSubscription(source);
    return response(yaml, "text/yaml; charset=utf-8", {
      headers: {
        "Content-Disposition":
          "inline; filename=\"node-subscription.yaml\"; filename*=UTF-8''%E8%8A%82%E7%82%B9%E8%AE%A2%E9%98%85.yaml",
        "Profile-Title": "base64:6IqC54K56K6i6ZiF",
      },
    });
  } catch (error) {
    if (
      error instanceof SubscriptionError ||
      (error instanceof Error && error.message.startsWith("Base64"))
    ) {
      return textError(error.message, 400);
    }
    throw error;
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return textError("Method Not Allowed", 405);
    }

    try {
      let result: Response;
      switch (url.pathname) {
        case "/":
          result = response(PAGE_HTML, "text/html; charset=utf-8", {
            headers: {
              "Content-Security-Policy":
                "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
            },
          });
          break;
        case "/app.css":
          result = response(PAGE_CSS, "text/css; charset=utf-8");
          break;
        case "/app.js":
          result = response(PAGE_SCRIPT, "text/javascript; charset=utf-8");
          break;
        case "/sub":
          result = handleSubscription(url);
          break;
        default:
          result = textError("Not Found", 404);
      }
      return request.method === "HEAD"
        ? new Response(null, result)
        : result;
    } catch {
      console.error(
        JSON.stringify({
          message: "request failed",
          method: request.method,
          path: url.pathname,
        }),
      );
      return textError("服务器无法生成订阅", 500);
    }
  },
} satisfies ExportedHandler<Env>;
