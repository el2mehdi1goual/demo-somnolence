import { readFile } from "node:fs/promises";
import { createServer } from "node:http";

const frontend = new URL("../frontend/", import.meta.url);
const routes = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/app.mjs", ["app.mjs", "text/javascript; charset=utf-8"]],
  ["/detection.mjs", ["detection.mjs", "text/javascript; charset=utf-8"]],
]);

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";

const server = createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const path = req.url.split("?", 1)[0];
  const route = routes.get(path);
  if (!route) {
    res.writeHead(404).end();
    return;
  }
  const [filename, type] = route;
  try {
    const contents = await readFile(new URL(filename, frontend));
    res.writeHead(200, { "Content-Type": type, "Content-Length": contents.length });
    res.end(req.method === "HEAD" ? undefined : contents);
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
});

server.listen(port, host, () => {
  console.log(`Démo disponible sur http://${host}:${server.address().port}`);
});
