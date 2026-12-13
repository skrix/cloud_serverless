// Ingest: checks x-api-key, validates the measurement
// and puts it on the queue unchanged.
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { readBody, parseJson, reply } from '../lib/http.mjs';
import { hasValidKey } from '../lib/api-key.mjs';
import { validate } from './validate.mjs';

const { QUEUE_URL } = process.env;
// Created once per Lambda instance, reused across requests
const sqs = new SQSClient();

export async function handler(event) {
  if (!hasValidKey(event.headers)) return reject(401, 'invalid x-api-key');

  const body = readBody(event);
  const message = parseJson(body);
  if (message === undefined) return reject(400, 'body is not valid JSON');

  const problems = validate(message);
  if (problems.length > 0) return reject(400, 'validation failed', problems);

  const messageId = await sendToQueue(body);
  return reply(202, { message_id: messageId });
}

// The message goes to the queue as received:
// the ingest does not process it.
async function sendToQueue(body) {
  const { MessageId } = await sqs.send(new SendMessageCommand({ QueueUrl: QUEUE_URL, MessageBody: body }));
  return MessageId;
}

// Logs why the request was rejected
// and returns the error to the sender.
function reject(statusCode, error, details) {
  const body = details ? { error, details } : { error };
  console.log(`${statusCode} ${JSON.stringify(body)}`);
  return reply(statusCode, body);
}
