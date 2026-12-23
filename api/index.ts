import app from "../server/app.js";

const handler = (request: Request) => app.fetch(request);

export default {
  fetch: handler,
};

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;
export const HEAD = handler;
