// Requests and responses of the functions behind API Gateway
// (payload format 2.0).

// The body as text; API Gateway sends binary bodies in base64.
export function readBody(event) {
  const body = event.body ?? '';
  return event.isBase64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body;
}

// Returns undefined when the text is not valid JSON:
// JSON itself can never produce undefined.
export function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function reply(statusCode, body) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}
