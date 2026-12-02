import type { APIRoute } from "astro";

import { buildFieldpaneProjectFileJsonSchema } from "@fieldpane/shared/fieldpaneProjectFile";

export const GET: APIRoute = () =>
  new Response(`${JSON.stringify(buildFieldpaneProjectFileJsonSchema(), null, 2)}\n`, {
    headers: { "Content-Type": "application/json" },
  });
