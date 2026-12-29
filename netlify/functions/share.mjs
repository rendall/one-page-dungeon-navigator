// Keep CommonJS server dependencies visible to Netlify's ESM dependency tracer.
import "sharp"
import "opentype.js"
import "htmlparser2"
import "@netlify/blobs"
import sharing from "../lib/sharing.cjs"

export const config = {
  path: ["/share/v1/:seed/:token", "/card/v1/:seed/:image"],
  method: ["GET", "HEAD"],
}

export default async function share(request) {
  return sharing.respond(request)
}
